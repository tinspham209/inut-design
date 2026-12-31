# INUT Keychain V7.1 • Lật lại, chữ có ngược không?

## Prompt cho agy

Dựng video giới thiệu [INUT Keychain Builder](https://inutdesign.com/builder/keychain) bằng các file trong thư mục này. Đọc hết hướng dẫn, CSV và SRT. Quay UI thật, lấy Thao-V7.1.mp3 làm đồng hồ duy nhất. Ưu tiên bản dọc, sau đó bố cục lại bản ngang theo [Reel Hwee](https://www.facebook.com/reel/1483895063891041). Thử cú xoay và xuất ảnh trước, kiểm tra chiều chữ, rồi quay các cảnh còn lại. Dựng, kiểm tra MP4 sau encode, sửa lỗi, trả bản dựng cùng bằng chứng. Không tự đăng.

## Đầu vào chốt

- Thao-V7.1.mp3 • giọng gốc 24,720 giây sau giải mã, bắt đầu tại 0. Giữ cả tiếng lấy hơi sau “À!”. Không kéo về 31 giây. Thời lượng container MP3 có thể gồm phần đệm. SHA256 1218869385dd8af4a9377ab5c98c029b85dacdedaf6c6e821702dfa89e438f3f
- INUT-Keychain-V7.1-Locked.csv • lời đọc mới nhất, 10 cảnh, 6 cột. INUT-Keychain-V7.1.srt • 13 đoạn. Cách đọc “I nút” viết INUT. Cảnh 2 đọc “công cụ tự thiết kế móc khóa”, tên tiếng Anh chỉ là tiêu đề.
- anngonnguky1.webp • mặt trước, tô mì trái, chữ phải. anngonnguky2.webp • mặt sau, tô mì phải, chữ trái. Hai tệp RGBA 2048 × 2048. Chọn ảnh riêng cho mặt sau. Giữ khổ, nền trong và bố cục. Không flip thêm, không sửa chữ. Nếu cần PNG thì chuyển định dạng không đổi pixel.
- Hình mặt sau đã được dàn lại trước khi tải lên. Không gán cho Builder khả năng tự sửa chữ ngược. Kiểm tra ảnh xuất và 3D đều đọc xuôi “ăn ngon / ngủ kỹ / chạy đều”. Nếu ngược, kiểm tra tùy chọn ảnh riêng và cài đặt lật. Không chỉnh giả trong hậu kỳ.

## Timeline quay và dựng

Mốc giây tính từ đầu file. Frame đánh số từ 0, khoảng [đầu, cuối). Cảnh 7 và 8 dùng chung một take, mốc 17 là điểm đồng bộ bên trong take.

| Giây | Frame | Hành động |
|---|---|---|
| 0–2.89 | 0–87 | Mở với mặt trước hoàn chỉnh. Khi hỏi “chữ có bị ngược không”, nghiêng nhẹ rồi dừng trước khi lộ mặt sau. |
| 2.89–6.11 | 87–183 | Kéo tệp 1 vào Builder, giữ tâm tô mì khi chuyển từ ảnh sang mẫu. Để UI hiện đủ khoen, mica trước câu sau. |
| 6.11–8.68 | 183–260 | Cận ba dòng chữ in, giữ trọn tô mì. Không phủ chữ lên mẫu. |
| 8.68–10.66 | 260–320 | Chuẩn bị sẵn thanh viền. Kéo một lần rồi nhả và giữ. Viền ngoài thay đổi, nét cam là chi tiết in. |
| 10.66–12.20 | 320–366 | Vào đúng tab Khoen, chọn một kiểu khác rõ dáng. Không lướt thư viện. |
| 12.20–15.38 | 366–461 | Mở Mặt sau. Từ 13.07 nhập tệp 2, không để lộ dữ liệu máy. Nếu tự xoay, quay cận thao tác rồi chuẩn bị lại góc trước ngoài take. |
| 15.38–17.00 | 461–510 | Ẩn tiêu đề, mở rộng preview. Bắt đầu kéo một lượt. Qua cạnh mica khoảng 16.60, đến tiếng “À!” mặt sau bắt đầu đọc được. |
| 17.00–20.40 | 510–612 | Dừng chính diện khoảng 17.65, trước “tô mì”. Để yên tới 20.40. Không zoom, không dán nhãn lên chữ, không cắt giữa cú xoay. |
| 20.40–22.85 | 612–686 | Mở sẵn Xuất ảnh. Chọn Cả 2 mặt vào khoảng 20.80. Bấm Xuất PNG khoảng 21.60. Bỏ đoạn chờ. Từ frame 675 (22.50) hiện hai mặt và URL. |
| 22.85–24.72 | 686–742 | Giữ thẻ kết đến frame 741, không đổi bố cục. Logo INUT, nhãn Trước / Sau và inutdesign.com/builder/keychain. |

## Quay và trình bày

Ghi màn hình trình duyệt trực tiếp với con trỏ thật. Dùng Playwright điều khiển hoặc thao tác tay. Không vẽ lại UI hoặc mô hình. Không mô phỏng xoay bằng hai ảnh. Không tiêm CSS hoặc sửa source. Lưu URL, phiên bản, raw và ảnh xuất. Nếu xuất ra hai tệp, đặt cạnh nhau ở thẻ kết. Không giả một màn hình so sánh.

Dọc 1080 × 1920, thử 540 × 960 CSS px ở DPR 2. Đặt câu ngắn trên preview. Ngang 1920 × 1080, chữ trái 32%, cửa sổ phải. Tông xanh đậm từ đũa, kem và cam. Nền kết sáng. Không ép khung ngang vào dọc. Giữ phụ đề ngoài artwork, nút, URL và vùng tương tác Reels. Dùng chuyển động nhẹ, giữ tâm mẫu và tránh hai lớp chữ giống nhau. Cảnh 7–8 chỉ để phụ đề ngoài vùng preview.

Đợi font, WebGL và ảnh ổn định. Thu dư hai đầu. Kiểm tra scroll ngang, dọc, mép dưới, góc trắng khi hover, drop và mở modal. Chrome riêng có thể dùng --hide-scrollbars để quay, vẫn kiểm tra scrollTop/Left và nút không bị cắt. Soi từng frame khi đổi khoen và lật. Quay lại nếu chớp, mất mẫu hoặc dịch khung. Không nội suy biến dạng. Chỉ dùng âm thanh có quyền, giữ giọng rõ, tránh SFX đè tiếng “À!”.

## Nghiệm thu

MP4 H.264 yuv420p faststart, 30 fps CFR, 742 frame tức 24,733 giây, AAC stereo 48 kHz. Giữ audio ở tốc độ gốc. Chạy từ thư mục giải nén cho master dọc với Python 3 và FFmpeg có ffprobe.

    python3 inut_video.py INUT-Keychain-V7.1-Locked.csv qa Thao-V7.1.mp3 cues.tsv master.mp4

Chỉ đọc technical.json để kiểm tra kỹ thuật. Không lấy handoff nháp tự sinh thay thế tài liệu này. Bản ngang kiểm riêng kích thước 1920 × 1080. Duyệt có tiếng và tắt tiếng trên điện thoại. Soát frame 510, 535, 600, 675, 741. Đảm bảo xoay liên tục, mặt sau đọc xuôi, nút xuất đúng, URL rõ. Không báo đạt nếu chưa quay hoặc chưa mở lại file xuất.

Bàn giao master dọc và ngang, bản không phụ đề, bản sạch chỉ voice và footage, SRT, raw, ảnh xuất, lệnh dựng lại và QA ghi rõ phần đã thử.
