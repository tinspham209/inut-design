# Spec Delta

## ADDED Requirements

### Requirement: Lighter service canonical matches the final public URL
Trang dịch vụ bật lửa SHALL khai báo canonical là URL public cuối cùng không có dấu gạch chéo, nhất quán với breadcrumb, liên kết nội bộ và sitemap liên quan; các URL hiện hữu SHALL tiếp tục hoạt động theo hành vi chuyển hướng đã xác minh.

#### Scenario: Crawler follows the lighter service URL
- **WHEN** crawler truy cập `/services/ca-nhan-hoa/skin-bat-lua-customize/` hoặc URL không có dấu gạch chéo
- **THEN** URL cuối là `https://inutdesign.com/services/ca-nhan-hoa/skin-bat-lua-customize`, trả 200 và tự khai báo canonical đó
- **AND** sitemap, breadcrumb và các liên kết discovery liên quan trỏ đến cùng URL cuối; CTA vẫn dẫn đến đích đúng chức năng
