# Tasks

## 1. Chuyển đổi description tại build time

- [x] 1.1 Tạo phép chuyển Markdown/HTML thành text ở build time và kiểm thử expected output cho emphasis, link, ảnh/alt, HTML an toàn và không an toàn, entity, whitespace, Unicode, ký tự literal và văn bản dài.
- [x] 1.2 Áp dụng ưu tiên description riêng rồi fallback excerpt sau khi làm sạch; kiểm thử description rỗng, chỉ markup, cả hai nguồn rỗng và bảo đảm không đổi excerpt hay HTML bài.
- [x] 1.3 Tái sinh `pnpm migration:blog-data` và `pnpm migration:search-index`; kiểm tra diff toàn bộ records, chỉ chấp nhận thay đổi description trong dữ liệu blog và xác minh tái sinh ổn định với cùng đầu vào; ghi nhận trở ngại dữ liệu bên ngoài nếu có.

## 2. Kiểm chứng tích hợp blog và SEO

- [x] 2.1 Kiểm tra nguồn bài acrylic magnet và các bài đại diện có description riêng, fallback, Markdown và Unicode; xác minh description tạo ra giữ nghĩa, nội dung, link, CTA và slug/canonical không đổi, chạy validator nội dung phù hợp.
- [x] 2.2 Kiểm tra HTML render của bài đại diện: meta description, OG, Twitter và BlogPosting khớp text sạch; canonical, breadcrumb, nội dung và trang danh sách vẫn đúng, bao gồm trường hợp rỗng và dài.
- [x] 2.3 Chạy `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build:vinext` và kiểm tra browser blog/list ở 320x700 và 390x844; ghi kết quả thực tế và mọi lỗi hoặc kiểm tra còn chờ.
- [x] 2.4 Báo riêng bằng chứng local, tình trạng OpenSEO và mọi giới hạn; không xác nhận production, deploy hoặc indexation khi chưa có bằng chứng và chưa được ủy quyền phát hành.
