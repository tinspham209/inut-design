# search-content-metadata Specification

## Purpose

Giúp người đọc và công cụ tìm kiếm hiểu nội dung public, nguồn tác giả và điều kiện thương mại từ thông tin nhất quán trên cùng một trang.

## Requirements

### Requirement: Public primary content is readable without hydration
Trang dịch vụ, danh mục và chi tiết sản phẩm thuộc phạm vi sửa, cùng trang chi tiết blog, SHALL có một `h1` mô tả trang và nội dung chính đọc được trong HTML ban đầu, không cần JavaScript để hiện ra.

#### Scenario: Service page opens with scripting disabled
- **WHEN** người đọc mở Sticker Sheet hoặc In Menu với JavaScript tắt
- **THEN** tên dịch vụ và mô tả chính hiển thị ngay, không bị wrapper animation giấu
- **AND** trên trang có JavaScript, thứ bậc heading và liên kết điều hướng vẫn đúng vai trò, không cần đổi thiết kế hình ảnh

#### Scenario: A reader opens a product detail or article
- **WHEN** HTML trang danh mục và chi tiết sản phẩm mẫu hoặc chi tiết bài blog được tải
- **THEN** tên sản phẩm/danh mục hoặc tiêu đề bài là `h1` duy nhất; heading con có cấp phù hợp với section
- **AND** title card trong mục tin tức trang chủ không bỏ cấp heading, còn heading và anchor của thân Markdown hiện có được giữ khi thay wrapper

### Requirement: Structured data matches verified public facts
Structured data SHALL gắn với đúng entity và phản ánh dữ liệu hiển thị được kiểm chứng. Dữ liệu đánh giá, giá, tồn kho, phí vận chuyển, điều kiện đổi trả, giờ mở cửa hoặc FAQ chưa xác minh SHALL NOT được suy diễn hay thay bằng giá trị mặc định mang nghĩa khác.

#### Scenario: A product lacks verified reviews or commercial facts
- **WHEN** dữ liệu SKU không có tập đánh giá tương ứng hoặc chưa xác minh được chính sách/giá/tồn kho áp dụng
- **THEN** JSON-LD không có `aggregateRating` gán cứng hay trường thương mại tương ứng chưa có căn cứ
- **AND** nếu xuất `Offer`, giá và đơn vị tiền khớp với lựa chọn/giá hiển thị có thể mua; quote-only không xuất `Offer` giá 0

#### Scenario: FAQ and business data do not contradict page text
- **WHEN** một trang có FAQ hoặc thông tin doanh nghiệp
- **THEN** FAQ không hiện cho người đọc không xuất hiện trong JSON-LD và FAQ hiển thị không bị gỡ chỉ vì bỏ schema
- **AND** giờ hoạt động và thông tin liên hệ đã xác nhận dùng cùng giá trị trên trang liên hệ, metadata và danh mục discovery

### Requirement: Article and sharing metadata use meaningful sources
Trang blog SHALL cung cấp metadata bài viết và ghi nhận tác giả/ngày dựa trên nội dung gốc. Metadata chia sẻ của trang public thuộc phạm vi SHALL dùng ảnh HTTPS tuyệt đối có thể tải, không trả lỗi.

#### Scenario: An existing article has an original author and publication date
- **WHEN** bài viết precompile có tác giả và ngày xuất bản hợp lệ
- **THEN** bài có byline và ngày đọc được, cùng `BlogPosting` khớp tiêu đề, canonical, tác giả và ngày thật
- **AND** có `BreadcrumbList` khớp breadcrumb hiển thị; không phát `dateModified` nếu không có dữ liệu cập nhật thực

#### Scenario: A page has no confirmed article image
- **WHEN** bài viết hoặc trang public thiếu ảnh riêng đã duyệt
- **THEN** ảnh chia sẻ dùng fallback hợp lệ của thương hiệu; không gán ảnh fallback như thể là ảnh minh họa đặc thù của bài nếu không phù hợp
- **AND** URL ảnh được khai báo trả `200` với Content-Type ảnh, không dùng đường dẫn tương đối hoặc fallback `404`

### Requirement: Pilot guides link readers to relevant decisions
Cụm dịch vụ Sticker và In Menu được thí điểm SHALL có nội dung trả lời theo nhu cầu chọn quy cách và liên kết HTML theo ngữ cảnh giữa bài hướng dẫn và landing chính. Nội dung SHALL dựa trên dữ liệu sản phẩm đã duyệt.

#### Scenario: Readers compare print options
- **WHEN** người đọc mở nhóm Sticker Sheet/Diecut/Kisscut hoặc trang In Menu và bài hướng dẫn liên quan
- **THEN** họ tìm được phần tóm tắt hoặc bảng cho lựa chọn phù hợp và các anchor mô tả trỏ hai chiều đến URL hiện có
- **AND** giá, số lượng, vật liệu, thời gian và tuyên bố chất lượng chưa thống nhất được bỏ hoặc nêu đúng điều kiện đã xác nhận, không thêm số liệu hay bằng chứng giả
