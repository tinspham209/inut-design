# Điều phối roadmap theo phase bằng Orca và OpenSpec

Mỗi phase là một OpenSpec change. Một session implement xử lý toàn bộ phase, gồm tất cả task và vòng `apply → verify → update → apply`. Sau đó một session độc lập review code và bằng chứng. Khi review yêu cầu sửa, mở một session fix cho cả vòng rồi review lại trong session mới.

**Luồng chính**

`Propose + Grill → Apply toàn phase + Verify → Review độc lập → (Fix + Verify → Review lại) → Archive + Publish + Retro → Phase kế tiếp`

## 1. Chuẩn bị roadmap

- Ghi rõ repo, branch đích, thứ tự phase và `change-id`, brief gốc, input tham chiếu, phạm vi từng phase, các contract cần giữ, lệnh verify, điều kiện kết thúc và quyền publish. Kiểm tra `git status` để nhận diện thay đổi có sẵn của người dùng.
- Đọc `AGENTS.md` và các skill OpenSpec trong `.agents/skills/`. Với UI, đọc [skill browser QA](../../agent-browser-automation/SKILL.md). Khi slash command chưa được client nhận diện, đưa đường dẫn `SKILL.md` tương ứng vào prompt.
- Dùng `test-results/keychain-loop/` làm thư mục handoff local cho Keychain. Khi áp dụng cho dự án khác, đổi sang thư mục local đã được ignore. Xác nhận bằng `git check-ignore <đường-dẫn-state>`.
- Tạo hoặc đọc tiếp `roadmap-state.json` và `lessons-learned.md`. Nếu phase đã có proposal đạt strict validation và đủ artifacts, bắt đầu tại Apply. Nếu có checkpoint sẵn, đọc bằng chứng ở mục 6 để tiếp tục từ bước đang dở.

## 2. Vai trò và cách mở session

| Vai trò | Lệnh trong terminal Orca | Model trong TUI |
| --- | --- | --- |
| Architect, Propose/Grill, Review, Archive/Retro | `agy2` | Gemini Helium Thinking High |
| Implement, Verify, Update, Fix | `agy` | Gemini Helium Thinking Medium |

1. Chọn đúng project/workspace trong Orca, mở **terminal tab mới** và kiểm tra thư mục repo. Gõ lệnh trần `agy2` hoặc `agy` để vào Antigravity TUI. Profile là cấu hình shell cục bộ, vì vậy kiểm tra alias và quota nếu dùng máy khác.
2. Sau khi TUI mở, kiểm tra profile và model, dùng `/model` nếu cần, rồi mới paste và gửi prompt. Dùng terminal để launch, không dùng dropdown quick command hay truyền prompt làm đối số khi chạy alias.
3. Giữ một tab apply cho cả phase, kể cả khi agent chuyển sang task tiếp theo hoặc tự sửa sau verify. Propose và trả lời Grill dùng chung một tab. Mỗi vòng review, fix và closeout dùng một tab mới. Chạy tuần tự để các vai không cùng ghi vào working tree.
4. Kiểm tra handoff trên đĩa rồi đóng tab hoàn tất. Giữ tab điều phối. Khi đổi profile vì quota, để session đang chạy hoàn thành nếu còn hoạt động rồi dùng profile mới cho bước kế tiếp.

## 3. Giao việc bằng file

Các đường dẫn dưới đây tính từ thư mục handoff. Mỗi prompt nêu đúng phase, các file đầu vào, vai trò, việc được phép làm, tiêu chí đạt và đường dẫn file đích. Các session nhận phần ngữ cảnh cần thiết qua brief, OpenSpec, lessons và handoff của bước trước.

| File | Nội dung cần có |
| --- | --- |
| `roadmap-state.json` | Phase, change, bước và vòng hiện tại, trạng thái, handoff gần nhất, commit đã publish gần nhất và blocker còn mở. |
| `lessons-learned.md` | Bài học có thể áp dụng ngay cho phase sau, ưu tiên cách kiểm tra và lỗi cần tránh. |
| `<change-id>/grill.md`, `grill-answers.md`, `proposal-ready.md` | Câu hỏi và đề xuất, quyết định của owner hoặc coordinator, danh sách artifacts và kết quả strict validate. |
| `<change-id>/apply-report-r<n>.md` | Task đã xong, thay đổi chính, lệnh và kết quả thực tế, bằng chứng browser, vấn đề còn mở và các finding đã sửa nếu là vòng fix. |
| `<change-id>/screenshots/` | Ảnh chụp browser thật, tên theo trạng thái và viewport. Report ghi rõ ảnh thuộc vòng nào. |
| `<change-id>/review-r<n>.md` | Kết quả verify độc lập, ảnh đã mở, finding theo mức độ và verdict có căn cứ. |
| `<change-id>/closeout.md`, `retro.md`, `next-prompt.md` | Bằng chứng archive/publish, bài học và đầu vào phase kế tiếp hoặc điều kiện bàn giao cuối roadmap. |

Luôn kết thúc prompt gửi agent bằng đoạn sau, thay placeholder bằng đường dẫn thực tế:

```text
QUY TẮC BẮT BUỘC: Không dùng interactive picker / ask_question. In toàn bộ nội dung dạng Markdown thuần, ghi kết quả đầy đủ vào file handoff đích, và chỉ in dòng cuối cùng [LOOP_DONE: <đường-dẫn-file>] sau khi đã ghi xong file.
```

Yêu cầu dòng cuối của file trên đĩa cũng là marker `[LOOP_DONE: <đường-dẫn-file>]` để có thể resume từ filesystem. Với review, đặt đúng một dòng `VERDICT: PASS` hoặc `VERDICT: FAIL` ngay trước marker. Trước khi chuyển bước, đọc file, kiểm tra đúng vòng, đúng marker và đối chiếu bằng chứng với `tasks.md`, ảnh hoặc Git. Nếu TUI in marker nhưng file thiếu marker hay thiếu nội dung, yêu cầu agent hoàn tất và đọc lại file. Marker báo handoff đã ghi xong, verdict và bằng chứng mới quyết định có được sang bước tiếp theo hay không.

## 4. Chạy một phase

### Propose và Grill · `agy2`

- Đọc brief, lessons và `next-prompt.md` của phase trước. Chạy `/openspec-propose <change-id>`, dừng ở Grill và ghi toàn bộ câu hỏi kèm lựa chọn được đề xuất vào `grill.md`.
- Coordinator điền `grill-answers.md` theo quyền quyết định đã được giao. Ưu tiên lựa chọn đề xuất khi phù hợp với brief và các quyết định trước đó. Ghi rõ giả định nếu có. Việc cần bằng chứng bên ngoài hoặc thẩm quyền chưa được giao vẫn để ở trạng thái chờ.
- Cùng tab đó, yêu cầu agent đọc câu trả lời và soạn `proposal.md`, `design.md`, `specs/`, `tasks.md`. Mỗi task có kiểm tra rõ ràng. Chạy `openspec validate "<change-id>" --strict`, ghi `proposal-ready.md`, xác minh handoff rồi đóng tab. Đây là bước lập đặc tả.

### Apply và Verify toàn phase · `agy`

- Đọc artifacts, lessons và các contract liên quan. Chạy `/openspec-apply-change <change-id>` cho toàn bộ task còn mở theo thứ tự phụ thuộc. Đánh dấu `[x]` khi task đã triển khai và kiểm tra tương ứng đạt.
- Cùng session đó, chạy `/openspec-verify-change <change-id>` và bộ kiểm tra của phase. Sửa lỗi trong scope, đồng bộ OpenSpec nếu cần, chạy lại verify và strict validation. Khi worktree ổn định, chụp ảnh QA trên browser thật cho desktop, mobile và các trạng thái mới. Với luồng tải file, thực hiện tải qua UI rồi kiểm tra chính file vừa tải.
- Ghi `apply-report-r1.md` với kết quả chạy, danh sách ảnh và vấn đề còn lại. Chuyển review khi toàn bộ task và kiểm tra bắt buộc đạt. Nếu thiếu bằng chứng do môi trường hoặc quyền truy cập, ghi rõ blocker và giữ checkpoint.

### Review độc lập · `agy2`

- Đọc brief, artifacts, report và diff thực tế. Đối chiếu từng yêu cầu với code và evidence, tự chạy lại các kiểm tra đã chỉ định và mở **từng file ảnh** bằng công cụ đọc ảnh. Kiểm tra regression trên luồng liên quan và đánh giá kết quả của phase so với input gốc.
- Giữ vai trò review ở chế độ đọc code. Với mỗi finding, ghi mức độ, yêu cầu bị ảnh hưởng, file/dòng, điều kiện quan sát và bằng chứng. Ghi các check, ảnh đã xem và verdict vào `review-r<n>.md`. Dùng vòng 2 trở đi để xử lý Critical/High/Medium hoặc lỗi visual rõ. Ghi Low dạng polish như lưu ý.

### Fix theo review · `agy`

- Khi `FAIL`, chuyển nguyên `review-r<n>.md` cho một session fix mới. Yêu cầu sửa toàn bộ finding chặn, cập nhật artifacts nếu cần, chạy lại bộ verify của phase và chụp lại bộ ảnh từ phiên bản vừa sửa. Ghi `apply-report-r<n+1>.md` với kết quả cho từng finding.
- Đóng tab sau khi kiểm chứng handoff, rồi mở reviewer mới. Giữ số vòng qua các lần resume. Roadmap Keychain dùng tối đa 3 vòng review. Nếu hết số vòng và verdict vẫn FAIL, ghi `ESCALATED` kèm finding, evidence và bước đang dở. Giữ phase ở trạng thái chưa đóng đến khi xử lý blocker hoặc được giao thêm vòng.

### Archive, Publish và Retro · `agy2`

1. Sau khi review PASS, chạy `/openspec-archive-change <change-id>`, sync delta specs, kiểm tra `openspec validate --specs --strict` và xác nhận thư mục archive. Chạy build cuối nếu phase yêu cầu.
2. Đối chiếu diff trước/sau build, khôi phục đúng các side effect do session tạo ra và giữ thay đổi có sẵn của người dùng. Với Keychain, rà `public/search-index.json`, `tsconfig.tsbuildinfo` và import `vinext/types/augmentations` trong `next-env.d.ts`.
3. Kiểm tra staged diff, chỉ stage từng path đúng scope. Giữ `test-results/` và `openspec/idea/` ở local. Keychain cấm `git add -A`, `git add .`, bỏ qua test fail để ép xanh và deploy Cloudflare trong roadmap.
4. Publish theo quyền được giao. Với roadmap Keychain, tạo Conventional Commit, `git pull --rebase origin main`, rồi `git push origin main`. Nếu rebase đổi phần code đã review, kiểm tra lại phần bị ảnh hưởng trước khi push. Xác nhận commit đã lên nhánh đích bằng Git remote và lưu SHA trong closeout.
5. Ghi retro, thêm 2–5 bài học cụ thể vào `lessons-learned.md` và viết `next-prompt.md` với brief, input, tiêu chí verify và phạm vi của phase tiếp theo. Kiểm tra `closeout.md` trước khi đóng tab. Coordinator cập nhật state, báo ngắn commit, ảnh, bài học và phase kế tiếp rồi tự chạy vòng mới.

## 5. Bằng chứng mẫu cho INUT Keychain Builder

- **Đầu vào gốc:** `openspec/idea/builder-keychain/INUT-Keychain-Builder-UX-to-Production-v2.md`, `daerong-assets-investigation.handoff.md` và `daerong-asset-research/` trong cùng thư mục.
- **Contract chính:** bảo toàn `/builder/keychain`, link `?design=<id>`, PNG cũ, upload sau xác nhận, `keychain-snapshot-cms`, 2D mặc định với 3D lazy và `frameloop="demand"` khi mở 3D, cùng GA4 + Umami theo allowlist non-PII. Giữ preview mobile `60vh`, Bottom Sheet `≤48vh` và touch target `≥44×44px`.
- **Checks:** `node --import ./scripts/register-typescript-loader.mjs --test scripts/tests/keychain-*.test.mjs`, `pnpm test:unit`, `pnpm exec tsc --noEmit`, `pnpm lint`, `node scripts/migration/check-asset-routing.mjs`, `pnpm build:vinext` và `KEYCHAIN_BASE_URL=<URL-local> node scripts/test-keychain-browser.mjs`. Reviewer chạy lại keychain suite, typecheck và lint. Bổ sung kiểm tra theo phase.
- **Ảnh:** desktop 1440 cho 2D và 3D góc trước, chéo, sau. Mobile 390 cho 2D và controls. Thêm viewport hẹp hoặc trạng thái cần chứng minh theo phase, ví dụ dialog tải ZIP và khả năng đọc nhãn.
- **Exit state:** `READY_FOR_PHYSICAL_FACTORY_SIGN_OFF` là mốc bàn giao bộ kiểm định và rollout gate. Ghi rõ B01–B13 và các kiểm tra thiết bị đang chờ khi chưa có bằng chứng. Giữ nhãn `unapproved-draft` / `INTERNAL_DRAFT_ONLY` ở các luồng tương ứng. Browser và test-pack xác minh phần mềm. Kết quả cắt thử và phê duyệt xưởng cần bằng chứng vật lý.

## 6. Resume và xử lý gián đoạn

1. Trước khi mở thêm tab, đọc state, `git status`, task checklist, handoff mới nhất và tình trạng tab đang chạy. Ghi checkpoint sau mỗi lần chuyển bước. Dùng cùng thư mục handoff để tránh chạy lại phase hoặc reset số vòng.
2. Nếu tab vẫn chạy build hoặc browser QA, theo dõi log và tiến trình. Khi khoảng 10 phút không có log mới, chẩn đoán job và tiến trình con. Chỉ đóng tab và retry khi xác nhận treo hoặc lỗi. Dùng lại cùng phase, bước và vòng, tiếp tục từ phần đã lưu.
3. Nếu hết quota hoặc mất phiên, giữ checkpoint và diff, dùng profile đã được phép cho đúng vai rồi mở session tiếp tục. Nếu bước closeout đã commit hoặc push một phần, đối chiếu local HEAD với remote trước khi lặp thao tác. Khi cần bằng chứng hoặc quyền mà coordinator không có, ghi blocker cụ thể để lần sau tiếp tục chính xác.
4. Tiếp tục qua mọi phase cho đến điều kiện kết thúc đã giao. Khi hoàn tất, ghi state cuối, tóm tắt SHA đã publish, review/test evidence, ảnh chính và những xác minh vẫn cần thực hiện ngoài repo. Nếu cần tổng duyệt, giao một reviewer độc lập đối chiếu brief và research gốc với code tại SHA đã chốt, archive từng phase và bằng chứng QA.

## Prompt khởi động cho roadmap mới

```text
Điều phối roadmap <tên> trong repo <đường-dẫn> bằng Orca theo runbook
.agents/skills/inut-design-workflow/references/phase-orchestration.md.
Brief và input gốc: <paths>. Phase theo thứ tự: <phase/change-id>.
Branch đích và quyền publish: <quyền đã giao>. Các contract phải giữ: <danh sách>.
Điều kiện kết thúc và bằng chứng cần có: <tiêu chí>.
Đọc checkpoint trong <thư-mục-handoff> nếu có, sau đó chạy từ bước đang dở.
Dùng agy2 Helium Thinking High cho Propose/Review/Archive và agy Helium
Thinking Medium cho Apply/Verify/Fix. Mỗi session apply xử lý cả phase.
Tiếp tục qua các phase sau khi handoff, review và closeout đã được xác minh.
```
