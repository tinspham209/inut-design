# Spec Delta

## ADDED Requirements

### Requirement: Scoped service claims reflect confirmed terms
Nội dung, metadata và structured data của các trang skin custom, danh mục và dịch vụ bật lửa, banner/standee và bì thư trong phạm vi SHALL phản ánh điều kiện được xác nhận và chính sách duyệt in; thông tin chưa có căn cứ SHALL NOT được trình bày như cam kết.

#### Scenario: Customer considers a custom laptop skin
- **WHEN** khách đọc một trong hai trang skin custom
- **THEN** trang không hứa hỗ trợ mọi model hoặc độ chính xác cắt 99% khi chưa có căn cứ; hướng dẫn khách xác nhận model và duyệt in
- **AND** thông tin màu phù hợp chính sách duyệt in và sản xuất, bao gồm điều kiện duyệt mẫu thực tế khi yêu cầu màu cao

#### Scenario: Other specific laptop skin claims lack evidence
- **WHEN** trang skin nêu tiến độ, đánh giá, vật liệu hoặc hiệu quả cụ thể
- **THEN** claim được đối chiếu nguồn đã xác nhận; claim chưa có căn cứ được bỏ hoặc diễn đạt thận trọng, không tự thêm thông số

#### Scenario: Customer requests a lighter quote
- **WHEN** khách đọc danh mục hoặc dịch vụ bật lửa
- **THEN** trang không hứa nhận từ một cái, giao trong 2–3 ngày hoặc giao trong 24 giờ khi chưa xác minh; số lượng và tiến độ được xác nhận theo đơn
- **AND** giữ cam kết báo giá trong 15 phút đã được chủ dự án xác nhận

#### Scenario: Production or installation terms remain unconfirmed
- **WHEN** thông tin số lượng, tiến độ, lắp đặt hoặc quy cách banner/standee và bì thư chưa được xưởng xác nhận
- **THEN** trang không đưa thông tin đó thành cam kết; nội dung hướng khách xác nhận theo nhu cầu thực tế

#### Scenario: In-person laptop application is available
- **WHEN** khách tìm dịch vụ skin laptop trực tiếp
- **THEN** nội dung cho biết nhận dán mọi thiết bị tại 574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng và khách cần đặt lịch qua `/contact/form`
- **AND** không suy ra có mẫu sản xuất sẵn cho mọi model hoặc tự thêm phí, điều kiện chưa xác nhận

### Requirement: Scoped guides connect relevant service choices
Các trang dịch vụ và hướng dẫn magnet, banner/standee và bì thư trong phạm vi SHALL có liên kết HTML theo ngữ cảnh đến nội dung hiện có giúp người đọc chọn dịch vụ phù hợp, với CTA phù hợp vai trò từng trang.

#### Scenario: Reader compares magnet materials
- **WHEN** người đọc tìm hiểu sticker magnet, acrylic magnet hoặc bài so sánh hiện có
- **THEN** liên kết mô tả đưa họ tới các lựa chọn và bài so sánh liên quan, không tạo trang trùng intent

#### Scenario: Reader chooses event or stationery formats
- **WHEN** người đọc mở dịch vụ banner/standee hoặc bì thư và hướng dẫn lựa chọn tương ứng
- **THEN** họ có thể đi giữa landing và hướng dẫn liên quan bằng liên kết mô tả và CTA dẫn đến dịch vụ phù hợp

### Requirement: Scoped content remains understandable and navigable
Các trang được sửa SHALL dùng tiếng Việt phù hợp ngữ cảnh, giữ thuật ngữ sản phẩm và có heading, điều hướng, CTA phù hợp vai trò trang.

#### Scenario: Reader navigates a changed service page
- **WHEN** người đọc duyệt nội dung và liên kết của trang đã sửa
- **THEN** câu tiếng Việt không còn từ tiếng Anh lẫn sai ngữ cảnh, thứ bậc heading và điều hướng có ý nghĩa, CTA dẫn đến đích phù hợp

### Requirement: Shared runtime hydrates scoped pages consistently
Các trang trong phạm vi và layout dùng chung SHALL hydrate nhất quán giữa HTML server và client, không tạo cảnh báo hydration mismatch hoặc cảnh báo React về script được render từ component; structured data và metadata SHALL tiếp tục xuất hiện trong HTML ban đầu.

#### Scenario: Reader opens a server-rendered page
- **WHEN** khách mở trang landing hoặc trang đối chứng dùng layout chung
- **THEN** hydration không phát sinh các cảnh báo runtime nêu trên và metadata, JSON-LD vẫn có trong HTML ban đầu
- **AND** điều hướng, consent, tracking và luồng cart/checkout không bị thay đổi ngoài phạm vi sửa lỗi
