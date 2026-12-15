# Spec Delta

## MODIFIED Requirements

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
