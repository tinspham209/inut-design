# Spec Delta

## MODIFIED Requirements

### Requirement: Preserve unrelated Telegram behavior
SPX alerts, abandoned checkout notifications and INUT Skin notifications SHALL retain their delivery behavior unless separately authorized.

#### Scenario: Other caller uses its existing retry policy
- **WHEN** an unrelated notification or SPX alert runs
- **THEN** the commerce delivery policy does not change its timeout, retry, or budget semantics

#### Scenario: A Skin order notification is generated
- **WHEN** hệ thống tạo thông báo cho đơn storefront qua API thương mại hiện tại
- **THEN** thông báo dùng thương hiệu INUT Skin và link tra cứu `/skin/order-tracking/<id>`
- **AND** link Sanity tiếp tục mở đúng record đã lưu và timeout, retry, idempotency cùng đích gửi giữ đúng hành vi hiện tại.
