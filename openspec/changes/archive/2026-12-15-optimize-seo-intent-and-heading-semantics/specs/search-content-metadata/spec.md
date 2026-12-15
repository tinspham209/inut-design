# Spec Delta

## ADDED Requirements

### Requirement: Service category and footer headings reflect content structure
HTML ban đầu SHALL dùng heading cho cấu trúc nội dung. Nhãn thương hiệu và nhãn cột của footer dùng chung SHALL là văn bản thường. Danh mục dịch vụ SHALL có một `h1`, mô tả dạng đoạn văn và heading card theo cấp mục chứa lưới.

#### Scenario: A page contains the shared footer
- **WHEN** người đọc mở trang dùng footer chung
- **THEN** nhãn thương hiệu, bản quyền và nhóm liên kết trong footer hiện dưới dạng văn bản thường
- **AND** hình thức trình bày, nội dung liên hệ và các liên kết footer được giữ

#### Scenario: Service cards follow the page title
- **WHEN** người đọc mở `/services` hoặc danh mục dịch vụ có lưới trực tiếp sau tiêu đề trang
- **THEN** mô tả sau `h1` là đoạn văn và tiêu đề từng card là `h2`

#### Scenario: Sticker cards follow a section heading
- **WHEN** người đọc mở `/services/sticker` và đến nhóm chọn loại sticker
- **THEN** heading của nhóm là `h2`, các tiêu đề card trong nhóm là `h3`

### Requirement: Sticker Sheet article answers the definition intent
Bài Sticker Sheet SHALL trả lời trực tiếp khái niệm sticker tờ ở nội dung mở đầu hiện có và cung cấp liên kết HTML đến landing đặt in tương ứng.

#### Scenario: Reader wants to understand or order Sticker Sheet
- **WHEN** người đọc mở `/blog/sticker-sheet-in-tat-ca-tren-1-to`
- **THEN** phần mở đầu cho biết nhiều hình được bố trí trên một tờ và có thể bóc từng hình, đồng thời giải thích khác biệt với sticker cắt rời ngay ở mục hiện có
- **AND** liên kết đặt in dẫn tới `/services/sticker/sticker-sheet`
- **AND** slug, canonical và anchor của mục mở đầu tiếp tục trỏ đúng nội dung

### Requirement: Selected blog articles use concise editorial descriptions
Mỗi bài được chọn trong nhóm magnet, sticker sheet, bật lửa, banner và bì thư SHALL có mô tả riêng tóm tắt đúng nội dung bằng văn bản thuần. Khoảng 130–155 ký tự là mục tiêu biên tập, đi cùng quy tắc fallback và chuẩn hóa hiện có.

#### Scenario: An article receives an editorial description
- **WHEN** một bài trong nhóm đã chọn được mở
- **THEN** meta description, Open Graph, Twitter và `BlogPosting` dùng cùng mô tả văn bản thuần của bài đó
- **AND** bài giữ slug, canonical, tác giả, ngày và tiêu đề nguồn hiện có

## MODIFIED Requirements

### Requirement: Scoped guides connect relevant service choices
Các trang dịch vụ và hướng dẫn magnet, banner/standee và bì thư trong phạm vi SHALL có liên kết HTML theo ngữ cảnh đến nội dung hiện có giúp người đọc chọn dịch vụ phù hợp, với CTA phù hợp vai trò từng trang.

#### Scenario: Reader compares magnet materials
- **WHEN** người đọc tìm hiểu sticker magnet, acrylic magnet hoặc bài so sánh hiện có
- **THEN** liên kết mô tả đưa họ tới các lựa chọn và bài so sánh liên quan, không tạo trang trùng intent

#### Scenario: Reader prepares a custom sticker magnet order
- **WHEN** người đọc mở `/services/sticker/sticker-magnet` để chuẩn bị đặt làm
- **THEN** họ tìm thấy hướng dẫn về mục đích sử dụng, file thiết kế, đường cắt và bước yêu cầu báo giá
- **AND** nội dung phân biệt nam châm dẻo với mica và liên kết trực tiếp đến `/services/an-pham-luu-niem/acrylic-magnet`

#### Scenario: Reader chooses event or stationery formats
- **WHEN** người đọc mở dịch vụ banner/standee hoặc bì thư và hướng dẫn lựa chọn tương ứng
- **THEN** họ có thể đi giữa landing và hướng dẫn liên quan bằng liên kết mô tả và CTA dẫn đến dịch vụ phù hợp
