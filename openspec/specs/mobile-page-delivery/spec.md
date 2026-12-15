# mobile-page-delivery Specification

## Purpose

Giảm chi phí tải trang public trên thiết bị di động mà vẫn giữ nội dung dễ đọc, bố cục ổn định và đo lường chuyển đổi đúng.

## Requirements

### Requirement: Homepage cards load appropriately sized images
Ảnh thumbnail card dịch vụ và builder SHALL có nguồn phù hợp kích thước hiển thị và mật độ điểm ảnh. Ảnh nằm ngoài vùng nhìn ban đầu SHALL không cạnh tranh tải ưu tiên với nội dung đầu trang.

#### Scenario: Small mobile view loads the homepage
- **WHEN** người dùng mở trang chủ từ cache lạnh ở viewport mobile
- **THEN** browser có thể chọn ảnh nhỏ hơn ảnh nguồn khi kích thước phù hợp, và card ngoài vùng nhìn dùng lazy loading
- **AND** card giữ đúng tỷ lệ và kích thước trước khi ảnh tới; logo không bị kéo méo
- **AND** khi cuộn đến card, ảnh và liên kết thật vẫn tải và sử dụng được

#### Scenario: Public thumbnails are updated
- **WHEN** nội dung ảnh có phiên bản thay đổi
- **THEN** HTML mới tham chiếu URL phiên bản mới; chỉ URL có phiên bản mới đủ điều kiện cache lâu với `immutable`
- **AND** URL mutable và các response private giữ chính sách cache phù hợp hiện có

### Requirement: Initial rendering changes preserve fonts and interaction
Tối ưu đường render SHALL giữ typographic hierarchy, Roboto/Roboto Serif và hành vi Material Icons trên trang prerender/SSR; các cập nhật không được che nội dung hoặc gây thêm layout shift đáng kể.

#### Scenario: Browser renders the Vietnamese heading before interaction
- **WHEN** trang public được tải từ cache lạnh với hoặc không có JavaScript
- **THEN** tiêu đề hiển thị đúng dấu tiếng Việt, font screen đã chọn được áp dụng khi font sẵn sàng và icon hiện hữu vẫn đọc được
- **AND** so sánh lab cùng cấu hình cho thấy image transfer giảm và không có suy giảm đáng kể về hiển thị ban đầu hoặc độ ổn định bố cục

### Requirement: Script delivery preserves action tracking
Tối ưu hoặc loại bỏ script phụ SHALL NOT làm mất hoặc nhân đôi dữ liệu chuyển đổi, thay đổi consent hoặc khôi phục tham số riêng tư đã được loại khỏi telemetry.

#### Scenario: Visitor views a page and uses a tracked call to action
- **WHEN** khách tải trang lần đầu, điều hướng nội bộ hoặc sử dụng CTA có tracking trong cấu hình đã bật analytics
- **THEN** mỗi sink GA4 và Umami nhận đúng một lần các sự kiện được thiết kế cho sink đó
- **AND** điều hướng, consent, ngữ cảnh attribution và quy tắc redaction cho INUT Skin và keychain giữ hành vi đã được bảo vệ

#### Scenario: Storefront navigation crosses the rebrand cutover
- **WHEN** khách vào thẳng `/skin`, điều hướng client-side hoặc đi từ link `/creativa` qua redirect
- **THEN** các sự kiện và dimension dùng trong báo cáo hiện tại vẫn đọc được với cùng định nghĩa, page path mới phản ánh URL Skin, và mỗi sink chỉ nhận một lần mỗi hành động được thiết kế cho sink đó
- **AND** consent và attribution theo hợp đồng hiện tại được duy trì, còn UTM hợp lệ được giữ trong URL sau chuyển hướng

#### Scenario: A private Skin order URL is observed by telemetry
- **WHEN** ứng dụng xử lý URL, referrer, data route hoặc API tra cứu ở prefix mới hay prefix cũ
- **THEN** các sink GA4, GTM và Umami nhận ngữ cảnh đã lọc theo chính sách hiện hành, với mã hoặc token truy cập đơn, query riêng tư và dữ liệu khách hàng được loại bỏ trước khi gửi
- **AND** page title dùng tên thương hiệu mới và thông tin đủ chung để không định danh đơn.
