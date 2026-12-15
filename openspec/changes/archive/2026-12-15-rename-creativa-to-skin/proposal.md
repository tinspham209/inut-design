# Proposal

## Why

Đổi tên storefront thành **INUT Skin** để khách thấy cùng một thương hiệu khi xem mẫu, mua và tra cứu đơn. Chủ dự án chọn chuyển URL trang trong đợt này vì lưu lượng hiện tại còn thấp và muốn duy trì tín hiệu SEO cùng lịch sử đo lường.

## What Changes

- Dùng `INUT Skin` và wordmark `inut.skin` trên storefront, metadata, nội dung đang dùng, nhãn Studio và thông báo đơn mới. Cập nhật ảnh có nhận diện cũ cần thay. Xác minh quyền kiểm soát trước khi đổi đích tài khoản ngoài.
- Chuyển trang từ `/creativa` sang `/skin`, giữ phần đường dẫn sau prefix và giá trị query. Dùng HTTP 301 cho URL cũ chuẩn trên HTTPS canonical và đưa alias typo `/creatiave` về thẳng `/skin`. Link tra cứu cũ tiếp tục mở đúng đơn.
- Đồng bộ link nội bộ, canonical, metadata chia sẻ, sitemap và dữ liệu blog/tìm kiếm. Theo dõi hai prefix trong Search Console sau release được duyệt.
- Dùng tiếp `/api/creativa/*`, URL ảnh public còn dùng, tên nội bộ, binding đang deploy, contract Sanity, dữ liệu giao dịch, khóa trình duyệt và taxonomy GA4/Umami hiện tại. Giữ archive và evidence lịch sử.

## Capabilities

### New Capabilities

- `skin-storefront` — nhận diện storefront, chuyển URL trang và khả năng tiếp tục giỏ, checkout, tra cứu.

### Modified Capabilities

- `public-search-indexability` — discovery liệt kê URL Skin canonical đủ điều kiện index.
- `cloudflare-static-asset-routing` — redirect trang legacy cùng tồn tại với ảnh public ở prefix cũ.
- `mobile-page-delivery` — quy tắc theo dõi và redaction bao phủ cả hai prefix trang.
- `local-cloudflare-release-pipeline` — smoke test đích Skin và redirect legacy.
- `creativa-shopee-visual-system` — dùng tên INUT Skin trong hướng dẫn và asset nguồn đang dùng.
- `commerce-telegram-delivery` — thông báo mới dùng tên và link tra cứu Skin.

## Impact

- **Search intent.** Giữ intent chọn mua skin MacBook, xem mẫu và hướng dẫn dán. `/san-pham/skin-laptop`, dịch vụ custom và danh mục MACNUT có đích và intent riêng.
- **Bằng chứng.** Đối chiếu source tại `c494929` và production ngày 14/12/2026. `/creativa` trả 200, `/skin` trả 404, `/creatiave` trả 308 về URL cũ và sitemap live liệt kê 27 URL Creativa. Đây là mốc inventory. GSC Web trong plan gốc dùng cửa sổ 13/11–10/12/2026 và 12/09–10/12/2026 theo giờ Pacific, có độ trễ và không xác nhận index toàn bộ URL. [Sitemap production](https://inutdesign.com/sitemap.xml)
- **Thẩm quyền.** Chủ dự án đã duyệt phạm vi plan gọn. Apply, ghi CMS, release và thao tác ghi trên GSC theo quyền được cấp cho từng bước.
- **OpenSEO.** Ngân sách 0 credit và 0 chi phí thêm. Vòng rà plan dùng source, production công khai và bằng chứng GSC đã có, không gọi OpenSEO.
