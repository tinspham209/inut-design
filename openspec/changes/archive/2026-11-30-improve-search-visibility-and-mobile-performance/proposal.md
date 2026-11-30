# Proposal

## Why

Trang chủ đạt SEO Lighthouse 100/100, nhưng production vẫn chặn ảnh và tài nguyên render, quảng bá URL `noindex` trong sitemap và công bố dữ liệu sản phẩm chưa khớp nội dung hoặc chính sách. Performance mobile 85 cũng còn dư địa: LCP 2,7 giây là tiêu đề chữ, trong khi nhiều thumbnail được tải quá lớn so với kích thước hiển thị.

## What Changes

- **Đợt 1 — Crawl, HTML và dữ liệu đáng tin:** Đồng bộ chính sách SEO của Next.js và Vinext; sitemap chỉ liệt kê URL public canonical đủ điều kiện index. Mở crawl ảnh public và CSS/JS thực sự dùng để render, không mở vô điều kiện endpoint tối ưu ảnh. Giữ `noindex`, `no-store` và bảo vệ preview. Sửa heading, nội dung ẩn trước hydration, ảnh chia sẻ lỗi và structured data không có nguồn xác minh.
- **Đợt 2 — Mobile:** Tạo biến thể ảnh responsive cho card dịch vụ và builder trên trang chủ; trì hoãn ảnh ngoài vùng nhìn và chỉ cache dài asset có phiên bản. Đo riêng đường render font/CSS và JavaScript bên thứ ba; chỉ giữ tối ưu có lợi ích lặp lại và không làm sai telemetry hoặc giao diện.
- **Đợt 3 — Google và AI Search:** Thí điểm trên cụm Sticker Sheet/Diecut/Kisscut và In Menu với bài blog hiện có, liên kết hai chiều và hướng dẫn đủ cụ thể để người đọc chọn quy cách. Thể hiện tác giả/ngày có thật trên blog; giữ `llms.txt` như danh mục public có kiểm chứng, không xem nó là tín hiệu xếp hạng. Làm rõ chính sách `OAI-SearchBot` mà không đổi lựa chọn về training.
- **Ngoài phạm vi:** Không đổi slug, checkout, giá bán, chính sách thương mại, kiến trúc deploy hay hành vi apex/`www` đã công bố. Không xuất bản hàng loạt bài, dựng case study thiếu tư liệu, thêm schema dành riêng cho AI, sửa cấu hình live hay cam kết thứ hạng/AI citation.

## Capabilities

### New Capabilities

- `public-search-indexability`: Discovery production nhất quán giữa canonical, robots, sitemap và danh mục URL dành cho AI search.
- `search-content-metadata`: Nội dung public đọc được ngay, metadata phản ánh thông tin thật và các trang hướng dẫn có liên kết theo nhu cầu tìm kiếm.
- `mobile-page-delivery`: Tải ảnh theo breakpoint và giữ đường render public hiệu quả mà không đổi hành vi/telemetry hiện tại.

### Modified Capabilities

- `cloudflare-static-asset-routing`: Bảo vệ `/llms.txt` trên preview như hai SEO artifact hiện có, trong khi giữ Static Assets bypass trên production.

## Impact

- SEO generation/release checks: `scripts/migration/`, `next-sitemap.config.js`, `next.config.js`, `cloudflare.config.ts`, `public/`.
- Public HTML/data: shared `Seo`, blog detail và pipeline metadata, template dịch vụ, trang danh mục/chi tiết sản phẩm và thông tin doanh nghiệp.
- Delivery: homepage card components, `_document`, global CSS và cache headers; không đổi hợp đồng API hay dữ liệu checkout.
- Tiêu chí phát hành dựa trên HTML/header/image thực tế và so sánh lab cùng cấu hình. Search Console, Google Business Profile và log bot là nguồn theo dõi nếu có quyền truy cập, không phải bằng chứng đã đo hay điều kiện để tuyên bố tăng hạng.
