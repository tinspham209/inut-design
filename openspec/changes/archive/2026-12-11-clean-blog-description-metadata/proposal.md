# Proposal

## Why

Description của một bài blog trên production chứa ký hiệu Markdown vì pipeline có thể dùng nguyên excerpt làm metadata. Metadata và mô tả chia sẻ cần là văn bản dễ đọc, trong khi cảnh báo độ dài của crawler không tự chứng minh mất lượt nhấp hoặc cần rút ngắn hàng loạt.

## What Changes

- Xác định và đề xuất cách tạo description văn bản sạch từ nguồn bài viết, bao gồm trường description riêng và fallback excerpt; bảo toàn nội dung, ý nghĩa và khả năng biên tập riêng của từng bài.
- Đánh giá các nơi dùng description gồm metadata tìm kiếm, chia sẻ và BlogPosting, cùng ảnh hưởng tới excerpt trên danh sách blog; không tự thay đổi cách hiển thị danh sách nếu chưa xác định yêu cầu.
- Kiểm chứng đại diện các trường hợp Markdown, liên kết, khoảng trắng, Unicode, thiếu hoặc có description riêng; xác minh canonical và các artifact blog/search liên quan khi triển khai sau này.
- Không viết lại hàng loạt bài, áp ngưỡng 160 ký tự như quy tắc cứng, tạo bài mới hoặc hứa cải thiện thứ hạng/CTR.

## Capabilities

### New Capabilities

Không có.

### Modified Capabilities

- `search-content-metadata`: Bổ sung yêu cầu description blog phục vụ tìm kiếm, chia sẻ và dữ liệu bài viết là văn bản có ý nghĩa, không lộ cú pháp Markdown từ nguồn.
- `blog-build-rendering`: Làm rõ hợp đồng sinh dữ liệu metadata từ nguồn Markdown và fallback, giữ nội dung bài cùng excerpt hiển thị đúng vai trò.

## Impact

- Các điểm cần thiết kế và kiểm tra gồm `scripts/migration/generate-blog-data.mjs`, `data/blog-posts.json`, `utils/posts.ts`, `pages/blog/[slug].tsx`, SEO và dữ liệu index liên quan. Chưa quyết định cách triển khai hoặc thay đổi hành vi danh sách blog.
- Intent: giúp người tìm kiếm và người nhận link hiểu đúng nội dung bài hiện hữu; không tạo nội dung chồng chéo. Bài acrylic magnet hiện có và được dùng làm ví dụ, không đề xuất thay slug hoặc canonical.
- Bằng chứng ngày 11/12/2026: HTML production của bài acrylic magnet xuất description và OG description chứa `**`; generator chọn description frontmatter hoặc excerpt thô. Snapshot local có 130 bài, trong đó 20 description khớp phép dò Markdown đơn giản và 125 dài hơn 160 ký tự; đây là phép đếm local, không phải kết luận toàn production. Đọc HTTP trực tiếp bỏ qua xác minh chứng chỉ do môi trường thiếu chuỗi CA, không đánh giá TLS.
- Audit OpenSEO ngày 10/12/2026 chỉ crawl 50 trang, báo 45 description dài theo ngưỡng của công cụ. Không coi con số đó là lỗi của toàn site, bằng chứng Google dùng description, hay bằng chứng thiệt hại traffic. GSC của hai báo cáo là dữ liệu lịch sử, không phải search volume hoặc dự báo tăng trưởng.
- Ngân sách OpenSEO: 0 credit; trạng thái **đã xác minh** trước/sau, chỉ dùng công cụ được mô tả miễn phí. Ghi proposal không cho phép implementation, commit, publish hoặc deploy; cần review và hoàn tất các artifact tiếp theo trước khi triển khai.
