# Spec Delta

## MODIFIED Requirements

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
