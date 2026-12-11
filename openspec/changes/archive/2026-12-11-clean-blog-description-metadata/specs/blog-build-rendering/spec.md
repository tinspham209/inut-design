# Spec Delta

## ADDED Requirements

### Requirement: Blog metadata is derived independently from list excerpts
Blog build SHALL tạo description sạch riêng cho metadata từ frontmatter hoặc excerpt mà không thay đổi excerpt gốc dùng bởi danh sách hay nội dung HTML đã biên dịch của bài.

#### Scenario: Source excerpt contains Markdown
- **WHEN** build xử lý bài có excerpt chứa Markdown
- **THEN** description metadata trong dữ liệu build là văn bản sạch và excerpt vẫn giữ giá trị nguồn theo hợp đồng hiện tại
- **AND** nội dung HTML, slug, canonical và hiển thị danh sách không thay đổi do việc làm sạch metadata

#### Scenario: Regeneration remains reproducible
- **WHEN** cùng nguồn blog được build lại mà không có thay đổi đầu vào
- **THEN** dữ liệu blog và search index được tái sinh nhất quán với hợp đồng hiện có và không gây thay đổi nội dung bài ngoài description metadata
