# skin-storefront Specification

## Purpose

Định nghĩa nhận diện và địa chỉ của INUT Skin, đồng thời giữ đường dẫn, dữ liệu và phiên giao dịch đã tồn tại tiếp tục hoạt động sau khi đổi thương hiệu.

## Requirements

### Requirement: Current storefront surfaces use INUT Skin branding
Website, metadata, nội dung đang dùng, nhãn Studio và thông báo mới SHALL hiển thị `INUT Skin` hoặc wordmark `inut.skin` theo ngữ cảnh. Đích link mạng xã hội mang handle mới SHALL được xác nhận thuộc quyền kiểm soát của chủ dự án trước khi dùng.

#### Scenario: A customer finds the storefront
- **WHEN** khách mở storefront, bài blog liên quan, kết quả tìm kiếm nội bộ hoặc bản xem trước link chia sẻ
- **THEN** nhãn thương hiệu và URL storefront dùng tên Skin và dẫn đúng trang tương ứng

#### Scenario: External handle ownership is unconfirmed
- **WHEN** wordmark mới đã hiển thị và tài khoản ngoài chưa được xác nhận
- **THEN** đích link ngoài vẫn là tài khoản đã xác minh, hoặc chỉ có nhãn không gắn link nếu trước đó chỉ hiển thị wordmark

### Requirement: Legacy storefront URLs redirect to equivalent Skin URLs
URL trang storefront cũ ở dạng chuẩn trên HTTPS canonical SHALL chuyển hướng HTTP 301 đến URL trang tương ứng dưới `/skin`, giữ phần đường dẫn còn lại và giá trị query.

#### Scenario: Existing storefront link is opened
- **WHEN** khách mở một URL canonical host HTTPS dưới `/creativa`, từ root đến catalog, chi tiết, gallery, hướng dẫn, giỏ, checkout hoặc tra cứu
- **THEN** phản hồi 301 dẫn thẳng tới route Skin tương ứng, giữ mã tra cứu và query nếu có
- **AND** trang đích có cùng hành vi với trang được chuyển

#### Scenario: Legacy URL spelling or slash is used
- **WHEN** khách mở `/creatiave` hoặc một URL trang legacy có slash cuối cần chuẩn hóa
- **THEN** alias typo trỏ thẳng tới `/skin`, còn URL cần chuẩn hóa kết thúc ở trang Skin tương ứng với cùng giá trị query

#### Scenario: A legacy private page is opened
- **WHEN** khách mở URL giỏ, checkout hoặc tra cứu legacy trên HTTPS canonical
- **THEN** các phản hồi redirect và trang đích giữ `no-store`, `no-referrer` và `noindex` theo contract riêng tư, kể cả khi có hop chuẩn hóa slash

#### Scenario: A product slug does not exist
- **WHEN** khách theo redirect của một slug sản phẩm không hợp lệ
- **THEN** đích cuối trả 404 và không được đưa vào discovery

### Requirement: Published CMS data remains readable with its original contract
Các prop, khóa, định danh và tham chiếu của dữ liệu Sanity đã publish SHALL tiếp tục tương thích; nhãn mới SHALL được áp dụng ở lớp hiển thị.

#### Scenario: A legacy document or draft is opened
- **WHEN** khách hoặc người biên tập đọc catalog, mẫu máy, tùy chọn, cài đặt hoặc đơn hàng từ dữ liệu hiện có
- **THEN** lookup, validation và tham chiếu tiếp tục hoạt động với `_type`, `_id`, `_key`, `_ref` và các prop hiện tại
- **AND** nhãn thương hiệu ở UI và Studio dùng tên Skin

### Requirement: In-flight purchases survive the storefront rename
Storefront Skin SHALL dùng API hiện hành để bảo toàn validation, hợp đồng lưu trữ, hành vi ghi và idempotency cho client cũ và mới.

#### Scenario: A returning customer has a cart or unfinished checkout
- **WHEN** khách có giỏ, lịch sử hoặc phiên checkout đã lưu trước cutover và quay lại qua URL Skin
- **THEN** khách tiếp tục được giỏ, attempt, tra cứu và thao tác xóa hoặc thanh toán theo cùng quy tắc, kể cả khi có tab cũ đang mở

#### Scenario: An existing checkout attempt is resumed from Skin
- **WHEN** khách retry hoặc resolve attempt hợp lệ được tạo trước cutover
- **THEN** API tiếp tục áp dụng cùng hợp đồng idempotency và trả về cùng đơn đã lưu nếu attempt đã hoàn tất
- **AND** notification delivery và purchase dedupe giữ ngữ nghĩa theo phạm vi hiện tại.

#### Scenario: A persisted order is accessed through a legacy tracking link
- **WHEN** khách dùng link hoặc mã tra cứu của đơn cũ
- **THEN** route Skin tìm đúng đơn và tiếp tục bảo vệ dữ liệu riêng tư.
