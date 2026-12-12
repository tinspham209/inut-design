# Proposal

## Why

Sau hai đợt tối ưu ngày 11/12/2026 (`align-service-claims-and-canonical` và `clean-blog-description-metadata`), các trang trong phạm vi đã bỏ được cam kết chưa xác minh và làm sạch Markdown khỏi description blog, nhưng vẫn còn ba khoảng trống rõ ràng được phát hiện từ báo cáo nghiên cứu từ khóa, audit SEO và kiểm tra source:
1. Ý định tìm kiếm cho các cụm từ khóa ưu tiên (`làm magnet theo yêu cầu`, `sticker sheet là gì`, `bật lửa custom` / `bật lửa cricket`, và `dán laptop đà nẵng` sau khi section skin được gỡ khỏi trang chủ) chưa được phản ánh đầy đủ trên landing hoặc mở đầu bài viết tương ứng.
2. Toàn bộ các trang dùng `MainLayout` và các trang danh mục dịch vụ đang bị nhảy cấp heading HTML do `Footer` dùng `variant="h5"` / `subtitle2` (`<h5>`/`<h6>`) và trang danh mục dịch vụ dùng `variant="h6"` ngay dưới `<h1>` — khớp với cảnh báo `50/50` trang nhảy cấp heading của crawler.
3. Tiêu đề chi tiết blog bị cộng thêm hậu tố dài `" - Blog - INUT Design"` (+21 ký tự), và `125/131` bài blog có `description` > 160 ký tự khiến đoạn mô tả trên kết quả tìm kiếm dễ bị cắt ở nhóm bài có hiển thị cao.

## What Changes

- **Sửa ngữ nghĩa heading HTML dùng chung (không đổi giao diện):**
  - Cập nhật `components/common/footer.tsx` (gắn `component="p"` hoặc `"div"` cho các nhãn thương hiệu/cột hiện đang render `<h5>`/`<h6>` qua `variant="h5"` và `variant="subtitle2"`).
  - Cập nhật `pages/services/index.tsx` và `pages/services/[...slug].tsx` (gắn `component="p"` cho đoạn mô tả `variant="h6"` ngay dưới `<h1>`).
- **Tối ưu đáp ứng search intent cho các cụm từ khóa ưu tiên (không tạo trang mới):**
  - **Magnet (`/services/sticker/sticker-magnet`):** Bổ sung nội dung hướng dẫn đặt làm theo yêu cầu (mục đích sử dụng, chuẩn bị file/cutline) trong `data/product-pages/sticker.tsx` (`STICKER_MAGNET_DATA`) và liên kết chọn vật liệu trực tiếp với `/services/an-pham-luu-niem/acrylic-magnet` (giữ nguyên sự khác biệt nam châm dẻo vs mica).
  - **Sticker Sheet (`blog/2025-06-11-sticker-sheet-in-tat-ca-tren-1-to.md`):** Chỉnh trực tiếp tiêu đề mục mở đầu/H2 hiện có thành câu trả lời trực diện cho truy vấn `"sticker sheet là gì"` và rà soát liên kết CTA về `/services/sticker/sticker-sheet` mà không thêm đoạn định nghĩa trùng lặp.
  - **Bật lửa (`/san-pham/lighters`):** Bổ sung đoạn dẫn ngắn gọn ngay dưới `<h1>` trong `components/lighters/LightersPageHeader.tsx` phân biệt rõ 3 lựa chọn cho người tìm `"bật lửa custom"` / `"bật lửa cricket"`: chọn mẫu có sẵn, tự thiết kế qua `/builder/lighters`, và đặt in thiết kế riêng qua `/services/ca-nhan-hoa/skin-bat-lua-customize`.
  - **Dán laptop Đà Nẵng (Trang chủ — có điều kiện xác nhận):** Đề xuất vị trí liên kết tinh gọn từ trang chủ tới `/services/ca-nhan-hoa/skin-laptop-customize` (nêu dịch vụ dán trực tiếp tại 574/5 Ông Ích Khiêm khi được chủ dự án duyệt); nếu chưa chốt được phương án hiển thị trên trang chủ, tách riêng để không chặn phần còn lại.
- **Tinh gọn tiêu đề và mô tả blog ưu tiên:**
  - Rà soát và rút ngắn hậu tố tiêu đề tại `pages/blog/[slug].tsx` (ví dụ chuyển `" - Blog - INUT Design"` thành hậu tố gọn hơn nếu được duyệt), bảo toàn cấu trúc `BlogPosting` và canonical.
  - Viết `description` frontmatter riêng, súc tích (khoảng 130–155 ký tự, văn bản thuần sạch Markdown) cho nhóm 10–15 bài blog ưu tiên có hiển thị GSC trong các cụm magnet, sticker sheet, bật lửa, banner và bì thư; tái sinh `data/blog-posts.json` và `public/search-index.json` bằng script migration hiện có.
- **Ngoài phạm vi:** Không sửa hàng loạt cả 131 bài blog, không thay đổi URL/slug/canonical hiện có, không chỉnh luồng giỏ hàng/checkout/analytics và không tự đưa thêm cam kết MOQ/thời gian/giá chưa được xưởng xác nhận.

## Capabilities

### New Capabilities

Không có.

### Modified Capabilities

- `search-content-metadata`: Làm rõ yêu cầu thứ bậc heading trên các layout public dùng chung (`Footer`, trang danh mục dịch vụ) không nhảy cấp từ `h1` xuống `h5/h6`, đồng thời bổ sung nội dung đáp ứng intent đặt làm/phân biệt lựa chọn và metadata súc tích cho nhóm trang và bài blog ưu tiên.

## Impact

- **Intent, trùng lặp và thẩm quyền triển khai:**
  - Intent mục tiêu: `"làm magnet theo yêu cầu"`, `"sticker sheet là gì"`, `"bật lửa custom"` / `"bật lửa cricket"`, và `"dán laptop đà nẵng"`. Tất cả các URL đích (`/services/sticker/sticker-magnet`, `/services/an-pham-luu-niem/acrylic-magnet`, `/blog/sticker-sheet-in-tat-ca-tren-1-to`, `/san-pham/lighters`, `/services/ca-nhan-hoa/skin-bat-lua-customize`, `/services/ca-nhan-hoa/skin-laptop-customize`) đều đã tồn tại; change chỉ chỉnh trực tiếp trên tài nguyên hiện có, không tạo trang mới gây trùng intent.
  - Trạng thái phê duyệt: **Mới ở bước proposal (chờ review & duyệt)**; chưa cho phép sửa code, commit hay deploy.
- **Bằng chứng & phạm vi kỹ thuật dự kiến:**
  - Nguồn đầu vào: báo cáo `inut-keyword-research.pdf` và `inut-SEO-audit.pdf` (11/12/2026, dữ liệu GSC lịch sử kỳ 11/11–08/12/2026 và 08/09–08/12/2026) cùng kiểm tra source trực tiếp ngày 11/12/2026 trên `main` (`d13cbc3`).
  - Lượt hiển thị trong GSC là độ hiện diện lịch sử (mẫu nhỏ ở một số truy vấn như `sticker sheet là gì`: 22 hiển thị / 0 nhấp), không phải search volume và không dùng để cam kết tăng traffic/chuyển đổi.
  - Kiểm tra `data/blog-posts.json` tại `d13cbc3`: `131` bài blog, `0` bài còn Markdown trong description, `125` bài có description > 160 ký tự và `91` bài có title > 60 ký tự (chưa cộng hậu tố 21 ký tự tại `pages/blog/[slug].tsx`).
  - Các file dự kiến chạm: `components/common/footer.tsx`, `pages/services/index.tsx`, `pages/services/[...slug].tsx`, `pages/blog/[slug].tsx`, `components/lighters/LightersPageHeader.tsx`, `data/product-pages/sticker.tsx`, `blog/2025-06-11-sticker-sheet-in-tat-ca-tren-1-to.md`, 10–15 file blog ưu tiên và artifact sinh tự động (`data/blog-posts.json`, `public/search-index.json`).
- **Ngân sách OpenSEO & giới hạn dữ liệu:**
  - Ngân sách OpenSEO: **0 credit**; trạng thái xác minh trong phiên đề xuất này là **not used** (không gọi công cụ OpenSEO; chỉ sử dụng 2 báo cáo PDF ngày 11/12/2026 do chủ dự án cung cấp kèm kiểm tra trực tiếp repository). Không có chi phí phát sinh được ghi nhận trong dữ liệu cung cấp.

## Câu hỏi cần xác nhận trước khi chốt Design/Apply

1. Chủ dự án có muốn bổ sung lại một liên kết tinh gọn cho `"dán laptop đà nẵng"` trên trang chủ (sau khi đã gỡ section skin trước đó) hay giữ nguyên trang chủ hiện tại?
2. Hậu tố tiêu đề chi tiết blog ở `pages/blog/[slug].tsx` nên rút gọn thành `" | INUT Design"` hay `" | INUT"`?
