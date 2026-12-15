# Tasks

## 1. Đối chiếu phạm vi và nguồn

- [x] 1.1 Ghi nhận baseline theo route cho `/services`, sticker hub, một danh mục lưới trực tiếp, bài Sticker Sheet, hai landing magnet và danh mục bật lửa. So HTML ban đầu và route nguồn để lưu các cấp heading, canonical, anchor, CTA và metadata cần đối chiếu sau khi sửa.
- [x] 1.2 Lập danh sách URL bài blog ưu tiên trong năm cụm nêu ở proposal theo GSC cấp URL và chất lượng description hiện có. Lưu URL, cụm, kỳ đo và lý do chọn trong báo cáo triển khai. Nếu đủ bằng chứng, chọn 10–15 bài. Nếu dữ liệu thiếu, ghi số bài xác minh được và phần còn thiếu. Dùng nguồn đã có hoặc đọc GSC qua đường được xác minh miễn phí theo policy.

## 2. Heading của footer và danh mục

- [x] 2.1 Đổi nhãn trình bày của `Footer` thành phần tử văn bản, giữ kiểu chữ, liên kết và tracking. Kiểm tra HTML footer trên trang danh mục, một bài blog và trang chủ đối chứng. So desktop/mobile để xác nhận giao diện và thao tác liên kết giữ đúng.
- [x] 2.2 Đổi đoạn mô tả của hai route danh mục thành `p` và truyền cấp heading cho `ServiceCard` theo vị trí. Xác nhận `/services` và danh mục có lưới trực tiếp render `h1 → h2`, sticker hub render `h1 → h2 → h3` trong nhóm card, và caller `/san-pham` giữ hành vi hiện tại.

## 3. Nội dung và liên kết theo intent

- [x] 3.1 Đối chiếu hướng dẫn file/cutline và khác biệt vật liệu với nội dung dịch vụ đã xác nhận, cập nhật `STICKER_MAGNET_DATA`. Kiểm tra hướng dẫn đặt làm và CTA báo giá trong HTML ban đầu. Xác nhận link trực tiếp tới Acrylic Magnet và link bài so sánh mở đúng URL hiện có.
- [x] 3.2 Viết lại lời dẫn mục mở đầu của bài Sticker Sheet để giải thích khái niệm và khác biệt với sticker cắt rời. Kiểm tra nội dung hữu ích khi đọc ngay từ đầu, CTA trỏ đúng dịch vụ Sticker Sheet, anchor cũ vẫn tồn tại và canonical trỏ đúng bài.
- [x] 3.3 Khôi phục/giữ nguyên `LightersPageHeader` (không thêm đoạn dẫn dưới `h1`). Kiểm tra trên HTML ban đầu và browser rằng hai card đầu của lưới (`/builder/lighters` và `/services/ca-nhan-hoa/skin-bat-lua-customize`), lưới mẫu sẵn và hành vi tracking của card vẫn dùng như trước.

## 4. Metadata và dữ liệu sinh tự động

- [x] 4.1 Giữ nguyên (khôi phục nếu đã sửa) hậu tố title metadata ` + " - Blog - INUT Design"` tại `pages/blog/[slug].tsx`. Kiểm tra `title`, `og:title` và `twitter:title` trên bài đã sửa và bài đối chứng khớp hậu tố ` - Blog - INUT Design`, đồng thời H1, breadcrumb, canonical và `BlogPosting` giữ nguyên.
- [x] 4.2 Thêm mô tả frontmatter văn bản thuần cho nhóm bài đã xác minh, hướng đến 130–155 ký tự và giữ nguyên nội dung ngoài phạm vi. Kiểm tra YAML bằng `gray-matter`, trường nhận dạng bài và CTA của các bài đã sửa. Nếu chạy `validate-blog.mjs --spec`, so kết quả với baseline vì validator batch áp hợp đồng xuất bản mới cho cả bài cũ.
- [x] 4.3 Cập nhật fixture bài fallback `> 160` ký tự trong `scripts/tests/blog-description.test.mjs` (do `acrylic-magnet-la-gi-nam-cham-mica-luu-niem` chuyển sang `description` riêng 134 ký tự, đồng thời giữ kiểm tra bài này và bài fallback dài), rồi chạy `pnpm migration:blog-data`, `pnpm migration:search-index` và `node --test scripts/tests/blog-description.test.mjs`. So các record theo slug, title, description, HTML và URL trong hai file sinh để xác nhận thay đổi đúng nhóm bài, ngoài các trường provenance dự kiến. So meta description, Open Graph, Twitter và `BlogPosting` với mô tả đã sinh.

## 5. Kiểm tra tích hợp

- [x] 5.1 Chạy `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build:vinext` và `pnpm regression:safe`. Kiểm tra diff sau build, canonical và khả năng đọc nội dung khi tắt JavaScript. Dùng browser ở 320×700, 390×844 và desktop để xác nhận bố cục, CTA, anchor, điều hướng và hydration ở các route đã sửa.
- [x] 5.2 Bàn giao kết quả theo từng route hoặc nhóm bài, gồm kiểm tra đã chạy, dữ liệu GSC còn thiếu và các bước sau phát hành nếu được yêu cầu. Chỉ ghi trạng thái triển khai hoặc lập chỉ mục khi có bằng chứng tương ứng.
