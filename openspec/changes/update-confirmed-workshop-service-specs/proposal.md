# Proposal

## Why

Trong đợt `align-service-claims-and-canonical` (11/12/2026), nhiều cam kết cụ thể trên các trang skin custom, dịch vụ dán trực tiếp tại cửa hàng, banner/standee và bì thư đã phải rút gọn thành cách diễn đạt thận trọng như *"xác nhận theo đơn"* vì xưởng và chủ dự án chưa cung cấp số liệu đối chiếu chính thức. Ngoài ra, trang chủ (`components/home/hero.tsx`) và một số landing dịch vụ ngoài phạm vi đợt 11/12 (như Poster & Decal, Hashtag cầm tay, Móc khóa Mica, Huy chương, Sự kiện trọn gói, Sticker Pack) vẫn còn các mốc chưa kiểm chứng như `"Từ 1 cái"`, `"Giao 24–48h"`, `"24h"` hoặc `"100%"`. Cần một change riêng để cập nhật đồng bộ toàn bộ thông số thật ngay khi xưởng và chủ dự án xác nhận bằng văn bản.

## What Changes

- **Tiếp nhận và chuẩn hóa bảng thông số xác nhận từ xưởng & chủ dự án** cho các nhóm còn bỏ ngỏ:
  - **Dán skin trực tiếp tại cửa hàng (574/5 Ông Ích Khiêm, Hải Châu, Đà Nẵng):** Phí dán (hoặc chính sách miễn/tính phí theo thiết bị), thời gian chờ thực tế, và phạm vi thiết bị/model có sẵn khuôn cắt vs cắt thủ công.
  - **Banner & Standee (`data/product-pages/an-pham-su-kien.tsx`):** Số lượng tối thiểu (MOQ), thời gian sản xuất tiêu chuẩn, kích thước/vật liệu/loại chân standee thực tế cung cấp, và phạm vi hỗ trợ lắp đặt/giao hàng.
  - **Bì thư (`data/product-pages/an-pham-van-phong.tsx`):** Kích thước chuẩn, loại giấy, định lượng, loại keo dán, MOQ, tiến độ và phương thức in thực tế.
  - **Thông số chung ở Hero trang chủ & các landing chưa rà soát ở đợt 11/12:** Đối chiếu và đồng bộ hoặc loại bỏ các mốc `"Từ 1 cái"`, `"Giao 24–48h"`, `"24h"`, `"3–5 ngày"`, `"100%"` tại `components/home/hero.tsx`, `components/product-template/v3/ReviewsSection.tsx`, `data/product-pages/an-pham-su-kien.tsx`, `data/product-pages/san-pham-luu-niem.tsx`, `data/product-pages/sticker.tsx`, `data/product-pages/an-pham-van-phong.tsx`, `data/product-pages/an-pham-bao-bi.tsx` và `data/product-pages/an-pham-tiep-thi.tsx`.
- **Cập nhật đồng bộ bề mặt hiển thị & metadata:** Sửa copy trang dịch vụ, SEO title/description, JSON-LD và nội dung liên quan theo đúng số liệu đã xác nhận; tái sinh `public/search-index.json` (và `data/blog-posts.json` nếu có chỉnh bài viết liên quan).
- **Ngoài phạm vi:** Không tự suy diễn giá, MOQ, thời gian giao hàng hoặc cam kết bảo hành khi thiếu xác nhận nguồn; không sửa luồng giỏ hàng, thanh toán hay analytics.

## Capabilities

### New Capabilities

Không có.

### Modified Capabilities

- `search-content-metadata`: Cập nhật các trang dịch vụ, trang chủ và metadata liên quan từ trạng thái giữ chỗ sang thông số thương mại, kỹ thuật và điều kiện sản xuất đã được xưởng và chủ dự án xác nhận, đồng thời dọn nốt các claim chưa xác minh trên các landing ngoài phạm vi đợt 11/12.

## Impact

- **Intent, trùng lặp và thẩm quyền triển khai:**
  - Intent mục tiêu: hỗ trợ khách ra quyết định đặt in/đặt lịch nhanh hơn cho các truy vấn giao dịch như `"in banner đà nẵng"`, `"in bì thư đà nẵng"`, `"dán laptop đà nẵng"` và các dịch vụ in ấn cá nhân hóa/sự kiện hiện hữu. Không tạo trang mới, không thay đổi slug/canonical.
  - Trạng thái phê duyệt & điều kiện chặn (**BLOCKED BY WORKSHOP/OWNER INPUT**): **Mới ở bước proposal**; chỉ triển khai được sau khi có bảng xác nhận chính thức từ xưởng và chủ dự án cho từng hạng mục thông số.
- **Bằng chứng & hiện trạng source (kiểm tra ngày 11/12/2026 trên `main` `d13cbc3`):**
  - `openspec/changes/archive/2026-12-11-align-service-claims-and-canonical/evidence.md` ghi rõ các mục còn thiếu xác nhận: phí dán & điều kiện dịch vụ dán trực tiếp; quy cách, số lượng, tiến độ và lắp đặt banner/bì thư.
  - Rà soát code hiện tại cho thấy `components/home/hero.tsx` (dòng 212) vẫn hiển thị `"Từ 1 cái · Giao 24–48h · Báo giá 15 phút."`; `an-pham-su-kien.tsx`, `san-pham-luu-niem.tsx`, `sticker.tsx`, `ReviewsSection.tsx` (v3) và các file `data/product-pages/` khác vẫn còn nhiều mốc `"1 cái"`, `"24h"`, `"3–4 ngày"`, `"3–5 ngày"`, `"100%"` chưa qua bảng đối chiếu xác nhận.
  - Dữ liệu `inut-keyword-research.pdf` (11/12/2026) ghi nhận các truy vấn địa phương đã xuất hiện như `"in banner đà nẵng"` (54 hiển thị / 0 nhấp / vị trí TB 5.5) và `"in bì thư đà nẵng"` (51 hiển thị / 0 nhấp / vị trí TB 11.5) — đây là độ hiện diện lịch sử GSC, không phải search volume hay dự báo đơn hàng.
- **Ngân sách OpenSEO:**
  - Ngân sách OpenSEO: **0 credit**; trạng thái xác minh trong phiên đề xuất này là **not used** (không gọi công cụ OpenSEO; sử dụng dữ liệu đối chiếu từ `evidence.md`, source code và PDF báo cáo ngày 11/12/2026).

## Bảng thông số cần xưởng / chủ dự án điền trước khi apply

| Nhóm sản phẩm / vị trí | Hạng mục cần xác nhận | Trạng thái hiện tại |
| --- | --- | --- |
| Dán skin trực tiếp (574/5 Ông Ích Khiêm) | Phí công dán, thời gian chờ, điều kiện máy/mẫu cắt | Chờ chủ dự án |
| Banner & Standee | MOQ, tiến độ chuẩn, kích thước/chân standee, có lắp đặt hay không | Chờ xưởng |
| Bì thư | Kích thước chuẩn, loại giấy/định lượng, keo, MOQ, tiến độ | Chờ xưởng |
| Hero trang chủ (`Từ 1 cái · Giao 24–48h`) | Giữ, đổi theo mức chuẩn thật, hay rút về `"Báo giá 15 phút"`? | Chờ chủ dự án |
| Poster/Hashtag/Móc khóa/Pin/Sticker/Tem | Xác nhận các mốc `1 cái`, `24h`, `3–5 ngày`, `100%` đang ghi trong `data/product-pages/` | Chờ xưởng |
