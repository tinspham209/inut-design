"""python3 inut_video.py story.csv OUT [voice.mp3 cues.tsv [master.mp4]]"""
from pathlib import Path
import csv,sys,re,subprocess,json,hashlib,math
from fractions import Fraction

def check(ok,msg):
    if not ok: raise SystemExit('STOP — '+msg)
def read(path,delimiter=','):
    with open(path,encoding='utf-8-sig',newline='') as f:
        return [list(map(str.strip,r)) for r in csv.reader(f,delimiter=delimiter) if any(x.strip() for x in r)]
def stamp(t):
    h,t=divmod(t,3600000)
    m,t=divmod(t,60000)
    return f'{h:02}:{m:02}:{t//1000:02},{t%1000:03}'
def run(*args):
    return subprocess.check_output(args)
def main():
    check(len(sys.argv) in (3,5,6),__doc__)
    src,out,*args=map(Path,sys.argv[1:])
    rows=read(src)
    if rows and len(rows[0])==1:rows.pop(0)
    check(rows and rows.pop(0)==["STT","Thời lượng","Hình ảnh & mô tả chuyển động (Visual)","Lời thoại (Voice-over)","Text on screen","Hiệu ứng & âm thanh (SFX)"],'Header theo INUT-Storyboard.csv')
    rows=[r+['']*(6-len(r)) for r in rows if any(r[1:])]
    check(rows,'Chưa có cảnh')
    lines=[]
    prev=0
    for n,r in enumerate(rows,1):
        check(len(r)==6 and r[0]==str(n) and all(r[1:4]),f'Cảnh {n} thiếu dữ liệu hoặc sai STT')
        m=re.fullmatch(r'(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)s?',r[1])
        check(m and float(m[1])==prev<float(m[2]),f'Cảnh {n} cần khoảng giây nối tiếp, ví dụ 03–09s')
        prev=float(m[2])
        line=re.sub(r'(?im)^\s*(khách hàng|khách|sale|tư vấn|vo|người dẫn|designer)\s*:\s*','',r[3])
        lines.append(' '.join(re.sub('[“”"]','',line).split()))
    out.mkdir(parents=True,exist_ok=True)
    def save(name,s): (out/name).write_text(s+'\n',encoding='utf8')
    save('voice-draft.txt','\n\n'.join(lines))
    print(len(rows),'cảnh, dự kiến',prev,'s')
    if not args:return
    voice,markers=args[:2]
    pcm=run('ffmpeg','-v','error','-i',voice,'-vn','-ac','1','-ar','48000','-f','s16le','-')
    length=len(pcm)/96
    dur=round(length)
    frames=math.ceil(len(pcm)/3200)
    starts={};last=0;sid=0;srt=[];spoken={};warn=[]
    for j,r in enumerate(read(markers,'\t'),1):
        check(len(r)==4 and all(x.isdigit() for x in r[:3]),f'TSV dòng {j}')
        i,a,b=map(int,r[:3])
        check(1<=i<=len(rows) and sid<=i<=sid+1 and last<=a<b<=dur and r[3],f'Cue {j} sai cảnh, chồng hoặc vượt voice')
        sid=i;last=b
        starts.setdefault(i,a)
        caption=r[3].replace('|','\n')
        if caption.count('\n')>1 or max(map(len,caption.splitlines()))>42 or len(caption)*1000/(b-a)>24:warn.append(f'Kiểm tra tốc độ đọc / xuống dòng cue {j}')
        spoken.setdefault(i,[]).append(caption.replace('\n',' '))
        srt.append(f'{j}\n{stamp(a)} --> {stamp(b)}\n{caption}\n')
    check(sid==len(rows) and dur-last<=1000 and starts[1]<=1000,'Thiếu cảnh hoặc khoảng trống đầu/cuối >1s. Kiểm tra voice và cue.')
    starts[1]=0;starts[sid+1]=dur
    save('voice.srt','\n'.join(srt))
    doc=[f'# Handoff • {dur} ms • {frames} frames @30 fps','Voice SHA256 '+hashlib.sha256(voice.read_bytes()).hexdigest(),'Giữ nguyên voice. Quay UI thật. Đối chiếu từng câu với thao tác và kết quả. Dùng hướng dẫn INUT-Video.md.']
    norm=lambda x:re.sub(r'\[.*?\]|[^\w]','',x.lower())
    for i,(_,_,v,_,title,fx) in enumerate(rows,1):
        text=' '.join(spoken[i])
        if norm(lines[i-1])!=norm(text):warn.append(f'Cảnh {i} khác lời nháp. Duyệt lại hình và chữ theo voice.')
        doc.extend([f'## {i} · {starts[i]}–{starts[i+1]} ms',text,'**Hình** '+v,'**Chữ** '+(title or '—'),'**Âm thanh và hiệu ứng** '+fx])
    save('handoff.md','\n\n'.join(doc+['## Cần xem thủ công']+warn))
    print(dur,'ms',frames,'frames',len(srt),'cues',*warn,sep=' ')
    if len(args)==3:
        info=json.loads(run('ffprobe','-v','error','-show_streams','-of','json',args[2]))['streams']
        v=next(x for x in info if x['codec_type']=='video')
        a=next(x for x in info if x['codec_type']=='audio')
        pts=[float(x) for x in run('ffprobe','-v','error','-select_streams','v:0','-show_entries','frame=best_effort_timestamp_time','-of','default=nw=1:nk=1',args[2]).splitlines() if x.strip()]
        tests={'1080x1920':(v['width'],v['height'])==(1080,1920),'H264':v['codec_name']=='h264' and v['pix_fmt']=='yuv420p','audio':a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2,'sync':all(abs(float(x['duration'])-length/1000)<=1/30+.00001 and abs(float(x['start_time']))<=1/30 for x in [a,v]),'CFR':Fraction(v['avg_frame_rate'])==30 and len(pts)==frames and all(abs(t-i/30)<.001 for i,t in enumerate(pts))}
        save('technical.json',json.dumps(tests,indent=2))
        check(all(tests.values()),str(tests))
        print('Đạt thông số. Vẫn phải duyệt hình, tiếng, nội dung.')
if __name__=='__main__':main()
