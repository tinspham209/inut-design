# Spec Delta

## ADDED Requirements

### Requirement: Blog descriptions are readable plain text
Metadata description, Open Graph description, Twitter description nếu được xuất và description của BlogPosting cho mỗi bài blog SHALL dùng cùng văn bản dễ đọc được tạo từ nguồn bài, không chứa cú pháp Markdown hoặc markup HTML.

#### Scenario: Explicit description takes precedence
- **WHEN** bài có description frontmatter tạo ra văn bản có nghĩa
- **THEN** các description của bài dùng văn bản sạch được chuyển đổi từ description đó và giữ nguyên ý nghĩa, dấu tiếng Việt và dấu câu

#### Scenario: Excerpt is used as fallback
- **WHEN** description riêng thiếu, trống hoặc không tạo ra văn bản có nghĩa và excerpt có nội dung
- **THEN** các description dùng văn bản sạch từ excerpt của chính bài đó

#### Scenario: Markdown and markup are converted to readable text
- **WHEN** nguồn description chứa nhấn mạnh, liên kết, ảnh, HTML, entity hoặc khoảng trắng nhiều dòng
- **THEN** văn bản đầu ra giữ chữ có nghĩa, nhãn liên kết và alt ảnh khi có, bỏ cú pháp và URL đích không hiển thị, giải mã entity và chuẩn hóa khoảng trắng

#### Scenario: No usable source exists
- **WHEN** cả description riêng và excerpt không tạo ra văn bản có nghĩa
- **THEN** hệ thống không bịa description hoặc lấy nội dung của bài khác và giữ cách xử lý description rỗng hiện có của trang

#### Scenario: Long description remains editorially intact
- **WHEN** văn bản sạch dài hơn 160 ký tự
- **THEN** hệ thống không tự cắt chỉ để đáp ứng ngưỡng 160 ký tự
