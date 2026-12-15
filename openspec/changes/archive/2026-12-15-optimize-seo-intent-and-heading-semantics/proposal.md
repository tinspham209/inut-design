# Proposal

## Why

Sau hai đợt tối ưu ngày 11/12/2026 (`align-service-claims-and-canonical` và `clean-blog-description-metadata`), các trang trong phạm vi đã bỏ được cam kết chưa xác minh và làm sạch Markdown khỏi description blog, nhưng vẫn còn ba khoảng trống rõ ràng được phát hiện từ báo cáo nghiên cứu từ khóa, audit SEO và kiểm tra source:
1. Ý định tìm kiếm cho các cụm từ khóa ưu tiên (`làm magnet theo yêu cầu`, `sticker sheet là gì`) chưa được phản ánh đầy đủ trên landing hoặc mở đầu bài viết tương ứng (riêng cụm `"bật lửa custom"` / `"bật lửa cricket"` trên `/san-pham/lighters` đã có hai card đầu trong lưới dẫn tới builder và dịch vụ in theo yêu cầu, nên giữ nguyên header gọn).
2. `Footer` dùng chung render nhãn trình bày thành heading `h5`/`h6`. Các danh mục dịch vụ còn dùng heading cho đoạn mô tả và một số lưới đặt tiêu đề card `h3` ngay dưới `h1`. Báo cáo ghi nhận nhảy cấp heading ở cả 50 URL được crawl trong mẫu.
3. `125/131` bài blog có `description` > 160 ký tự khiến đoạn mô tả trên kết quả tìm kiếm dễ bị cắt ở nhóm bài có hiển thị cao (hậu tố tiêu đề `" - Blog - INUT Design"` được giữ nguyên theo quyết định của chủ dự án).

## What Changes

- **Sửa ngữ nghĩa heading HTML dùng chung (không đổi giao diện):**
  - Cập nhật `components/common/footer.tsx` (gắn `component="p"` hoặc `"div"` cho các nhãn thương hiệu/cột hiện đang render `<h5>`/`<h6>` qua `variant="h5"` và `variant="subtitle2"`).
  - Cập nhật `pages/services/index.tsx` và `pages/services/[...slug].tsx` (gắn `component="p"` cho đoạn mô tả `variant="h6"` ngay dưới `<h1>`).
  - Đặt heading card dịch vụ theo cấp section thực tế. Lưới nằm ngay dưới `h1` dùng `h2`, lưới nằm dưới heading nhóm `h2` tiếp tục dùng `h3`.
- **Tối ưu đáp ứng search intent cho các cụm từ khóa ưu tiên (không tạo trang mới):**
  - **Magnet (`/services/sticker/sticker-magnet`):** Bổ sung nội dung hướng dẫn đặt làm theo yêu cầu (mục đích sử dụng, chuẩn bị file/cutline) trong `data/product-pages/sticker.tsx` (`STICKER_MAGNET_DATA`) và liên kết chọn vật liệu trực tiếp với `/services/an-pham-luu-niem/acrylic-magnet` (giữ nguyên sự khác biệt nam châm dẻo vs mica).
  - **Sticker Sheet (`blog/2025-06-11-sticker-sheet-in-tat-ca-tren-1-to.md`):** Viết lại đoạn dẫn của mục mở đầu hiện có để trả lời trực tiếp truy vấn “sticker sheet là gì”, giữ anchor mục và rà soát CTA về `/services/sticker/sticker-sheet`.
  - **Bật lửa (`/san-pham/lighters`):** Giữ nguyên `components/lighters/LightersPageHeader.tsx` (không thêm đoạn dẫn dài dưới `<h1>`) vì hai card đầu trong lưới (`LighterCardBuilder` → `/builder/lighters` và `LighterCardCustomize` → `/services/ca-nhan-hoa/skin-bat-lua-customize`) cùng lưới mẫu sẵn đã mô tả và phân biệt đủ ba lựa chọn.
- **Tinh gọn mô tả blog ưu tiên (giữ nguyên hậu tố tiêu đề):**
  - Giữ nguyên hậu tố ` + " - Blog - INUT Design"` cho title metadata của trang chi tiết blog tại `pages/blog/[slug].tsx`, bảo toàn cấu trúc `BlogPosting` và canonical.
  - Viết `description` frontmatter riêng cho tối đa 15 bài ưu tiên trong các cụm magnet, sticker sheet, bật lửa, banner và bì thư. Mục tiêu là 10–15 bài có bằng chứng GSC theo URL và mô tả cần chỉnh, với khoảng 130–155 ký tự văn bản thuần mỗi mô tả. Nếu bằng chứng chỉ hỗ trợ ít bài hơn, ghi rõ số lượng và vùng thiếu dữ liệu. Tái sinh `data/blog-posts.json` và `public/search-index.json` bằng script migration hiện có.
- **Ngoài phạm vi:** Hạng mục “dán laptop Đà Nẵng” trên trang chủ, thêm đoạn dẫn ở `LightersPageHeader.tsx`, đổi hậu tố tiêu đề trang chi tiết blog (`" - Blog - INUT Design"`), cập nhật hàng loạt blog, thay đổi URL/slug/canonical, thay đổi giỏ hàng/checkout/analytics và cam kết MOQ/thời gian/giá chưa được xưởng xác nhận.

## Capabilities

### New Capabilities

Không có.

### Modified Capabilities

- `search-content-metadata`: Làm rõ yêu cầu thứ bậc heading trên các layout public dùng chung (`Footer`, trang danh mục dịch vụ) không nhảy cấp từ `h1` xuống `h5/h6`, đồng thời bổ sung nội dung đáp ứng intent đặt làm/phân biệt lựa chọn và metadata súc tích cho nhóm trang và bài blog ưu tiên.

## Impact

- **Intent, trùng lặp và thẩm quyền triển khai:**
  - Sticker Magnet và Acrylic Magnet phục vụ nhu cầu đặt làm theo hai vật liệu khác nhau. Bài Sticker Sheet giải thích khái niệm và dẫn đến landing đặt in. Danh mục bật lửa hỗ trợ chọn mẫu và dẫn đến builder hoặc dịch vụ in Cricket theo yêu cầu. Các đích đều dùng URL hiện có.
  - Chủ dự án xác nhận phạm vi lập kế hoạch, giữ nguyên nội dung trang chủ, giữ nguyên `LightersPageHeader.tsx` (dùng hai card đầu của lưới bật lửa) và giữ nguyên hậu tố `" - Blog - INUT Design"` cho trang chi tiết blog. Việc triển khai, commit và deploy cần yêu cầu riêng.
- **Bằng chứng & phạm vi kỹ thuật dự kiến:**
  - Nguồn đầu vào: báo cáo `inut-keyword-research.pdf` và `inut-SEO-audit.pdf` (11/12/2026, dữ liệu GSC lịch sử kỳ 11/11–08/12/2026 và 08/09–08/12/2026) cùng kiểm tra source trực tiếp ngày 11/12/2026 trên `main` (`d13cbc3`).
  - GSC phản ánh độ hiện diện lịch sử, với mẫu nhỏ ở truy vấn `sticker sheet là gì`. Không suy ra lượng tìm kiếm, mức tăng traffic hay chuyển đổi. Báo cáo tổng hợp thiếu dữ liệu bài viết theo URL cho cả nhóm 10–15 bài.
  - Kiểm tra `data/blog-posts.json` tại `d13cbc3`: `131` bài blog, `0` bài còn Markdown trong description, `125` bài có description > 160 ký tự và `91` bài có title > 60 ký tự (chưa cộng hậu tố 21 ký tự tại `pages/blog/[slug].tsx`).
  - Đối chiếu source ngày 15/12/2026 tại `ffa4e03` cho thấy có 135 bài trong `data/blog-posts.json`, với 128 mô tả trên 160 ký tự và 92 tiêu đề trên 60 ký tự trước khi thêm hậu tố. Đây là số liệu nội dung nguồn để chọn ứng viên, không phải tiêu chí lập chỉ mục.
  - Ngày 15/12/2026, kiểm tra HTML công khai cho ba danh mục dịch vụ mẫu và bảy URL nội dung hoặc CTA cho thấy cả 10 URL trả `200` và có canonical tự trỏ. Mẫu `/services` và `/services/an-pham-luu-niem` bắt đầu bằng `h1 → h6 → h3`, còn `/services/sticker` bắt đầu bằng `h1 → h6 → h2 → h3`. Đây là baseline trước triển khai.
  - Các file dự kiến chạm gồm `components/common/footer.tsx`, `components/common/ServiceCard.tsx`, hai route danh mục dịch vụ, `STICKER_MAGNET_DATA`, bài Sticker Sheet, các bài đã chọn, `scripts/tests/blog-description.test.mjs` và hai file dữ liệu sinh tự động (`LightersPageHeader.tsx` và `pages/blog/[slug].tsx` giữ nguyên).
- **Ngân sách OpenSEO & giới hạn dữ liệu:**
  - Ngân sách OpenSEO **0 credit**, trạng thái **not used** trong phiên lập kế hoạch. Nguồn đối chiếu gồm báo cáo PDF ngày 11/12/2026, mã nguồn hiện tại và các URL công khai.
