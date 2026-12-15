# public-search-indexability Specification

## Purpose

Giúp crawler tìm đúng URL canonical và tài nguyên công khai mà không quảng bá URL vận hành, preview hay bản trùng lặp.

## Requirements

### Requirement: Production sitemap lists only indexable canonical pages
Sitemap production SHALL chỉ liệt kê URL HTTPS canonical khác nhau, trả `200` và đủ điều kiện index. Hai luồng build được hỗ trợ SHALL có cùng chính sách chọn URL.

#### Scenario: Discovery files include all intended public route families
- **WHEN** sitemap được sinh từ snapshot route đã hợp lệ
- **THEN** trang chủ, danh mục/chi tiết sản phẩm, dịch vụ, bài blog và trang public đủ điều kiện xuất hiện dưới hostname canonical production
- **AND** các URL chuyển hướng, query variants, 404, preview và non-canonical không được liệt kê; nếu có `lastmod` thì phải từ ngày cập nhật nội dung xác minh được

#### Scenario: Discovery files omit operational pages
- **WHEN** inventory chứa builder, cart, checkout, search, tracking hoặc route vận hành tương ứng của INUT Skin dưới `/skin` hoặc prefix chuyển hướng cũ
- **THEN** cả URL gốc và URL con thuộc các nhóm đó không có trong sitemap, trong khi response vẫn giữ các header bảo vệ hiện tại

#### Scenario: Quote route has an indexable clean URL
- **WHEN** người đọc mở `/contact/form` và một biến thể URL có query
- **THEN** chỉ URL sạch có thể xuất hiện trong sitemap; biến thể query vẫn có `noindex` và canonical trỏ về URL sạch

#### Scenario: INUT Skin URLs replace their legacy equivalents
- **WHEN** bản release Skin sinh sitemap, metadata và liên kết discovery từ snapshot hiện hành
- **THEN** URL HTTPS canonical của trang Skin đủ điều kiện index trùng với đích 200 cuối cùng, canonical tự trỏ, và đồng nhất với link nội bộ, breadcrumb, Open Graph và dữ liệu có cấu trúc liên quan
- **AND** sitemap không có URL `/creativa`, URL alias, query hoặc trang Skin vận hành; các nhóm route canonical ngoài storefront giữ hành vi hiện tại

### Requirement: Public render dependencies are crawlable
Chính sách robots production SHALL cho crawler tìm kiếm đọc ảnh public và CSS/JS thực sự dùng để hiểu trang indexable. Việc mở tài nguyên crawl SHALL NOT thay thế kiểm soát index hoặc quyền truy cập của trang vận hành.

#### Scenario: Crawler resolves image and stylesheet paths from deployed HTML
- **WHEN** crawler đọc trang chỉ mục hoặc trang chi tiết public
- **THEN** ảnh AVIF cùng host và CSS/JS được tham chiếu cho rendering không bị robots chặn
- **AND** không có ảnh chính trên các trang được nghiệm thu phụ thuộc endpoint ảnh đang bị robots chặn

#### Scenario: A crawler discovers ChatGPT Search policy
- **WHEN** crawler đọc `robots.txt` production
- **THEN** `OAI-SearchBot` được phép đọc nội dung public được chọn cho search
- **AND** thay đổi này không thay đổi chính sách dành cho `GPTBot` hoặc biến `robots.txt` thành cơ chế bảo vệ thông tin riêng tư

### Requirement: AI discovery index describes verified public content
Danh mục `/llms.txt` SHALL chỉ giới thiệu thông tin doanh nghiệp đã xác minh và các URL canonical public có nội dung hữu ích; nó MUST NOT quảng bá route giao dịch, tracking, tìm kiếm nội bộ hoặc builder.

#### Scenario: A consumer follows a listed internal URL
- **WHEN** consumer đọc `/llms.txt` production
- **THEN** link nội bộ dẫn đến URL canonical trả `200`, đủ điều kiện index, không có query cá nhân hoá
- **AND** giờ mở cửa, giá, vận chuyển và cam kết nếu được nêu phải khớp nguồn public đã được xác nhận; mục chưa rõ bị lược bỏ thay vì suy đoán

### Requirement: Lighter service canonical matches the final public URL
Trang dịch vụ bật lửa SHALL khai báo canonical là URL public cuối cùng không có dấu gạch chéo, nhất quán với breadcrumb, liên kết nội bộ và sitemap liên quan; các URL hiện hữu SHALL tiếp tục hoạt động theo hành vi chuyển hướng đã xác minh.

#### Scenario: Crawler follows the lighter service URL
- **WHEN** crawler truy cập `/services/ca-nhan-hoa/skin-bat-lua-customize/` hoặc URL không có dấu gạch chéo
- **THEN** URL cuối là `https://inutdesign.com/services/ca-nhan-hoa/skin-bat-lua-customize`, trả 200 và tự khai báo canonical đó
- **AND** sitemap, breadcrumb và các liên kết discovery liên quan trỏ đến cùng URL cuối; CTA vẫn dẫn đến đích đúng chức năng
