# Tasks

## 1. Inventory và bề mặt thương hiệu

- [x] 1.1 Đối chiếu sitemap production, Pages Router, slug snapshot và các route giỏ/checkout/tra cứu. Ghi mapping đích Skin cho từng trang, alias typo, ngoại lệ ảnh/API và những slug vắng trong build. Dùng mốc 27 URL tại review để phát hiện chênh lệch inventory cần giải thích.
- [x] 1.2 Chuyển các page entry points và link nội bộ sang Skin. Kiểm tra tên, wordmark, metadata, breadcrumb, trang gallery/hướng dẫn và CTA từ trang sản phẩm, tìm kiếm và blog trên desktop/mobile. Sửa bài có tham chiếu liên quan theo blog contract, giữ slug và intent. Xác minh link social trước khi đổi đích và ghi tham chiếu các proposal SEO phụ thuộc.
- [x] 1.3 Cập nhật nhãn Studio, guidance Shopee đang dùng và ảnh có nhận diện cũ cần thay. Kiểm tra tài liệu Sanity đại diện đọc/edit draft được với schema/ref hiện tại. Kiểm tra ảnh cũ vẫn trả đúng loại nội dung, metadata và template dùng bản thương hiệu mới, cùng gallery, guide và biến thể responsive liên quan.

## 2. Redirect, inventory build và discovery

- [x] 2.1 Cấu hình 301 cho root, alias typo và trang con, tách tài nguyên tĩnh và cập nhật deployed-path guard. Chạy GET/HEAD trên bản build Worker cho root, product, gallery, guide và URL riêng tư với query, slash và slug thiếu. Xác nhận canonical HTTPS legacy chuẩn có một hop, URL cần chuẩn hóa tới đúng đích, slug thiếu kết thúc 404, cùng status, Location và header bảo vệ ở các hop riêng tư. Xác nhận các alias `/products` và `/macnut` vẫn đúng đích.
- [x] 2.2 Áp mapping hiện hành vào verifier route, generator sitemap Vinext, static manifest và slug/prerender inventory. Giữ baseline lịch sử và kiểm tra mọi route ngoài mapping. Kiểm tra verifier đọc đúng `statusCode`, cấm HTML và data prerender riêng tư, inventory Worker có đủ trang tĩnh, và HTML/JSON public cùng snapshot. Chạy `pnpm migration:verify-routes` và checks sẵn có trong build.
- [x] 2.3 Tái sinh blog/search/SEO và ảnh responsive nếu nguồn ảnh đổi bằng script có sẵn trong build. So sánh sitemap Next/Vinext, canonical, metadata chia sẻ, search index và link mới với inventory. Sitemap có toàn bộ đích Skin hợp lệ, bỏ URL redirect, slug thiếu, query và trang vận hành, với phần ngoài Skin được đối chiếu. Giữ crawler truy cập URL 301 được.

## 3. Checkout, thông báo và đo lường

- [x] 3.1 Dùng fixture có dữ liệu giỏ và attempt cũ để kiểm tra tải trang Skin, tab cũ còn mở, khôi phục sau refresh, quote, submit lặp, resolve, tra cứu link cũ và thao tác xóa. Kiểm tra API hiện tại, khóa lưu, public order ID, identity purchase và giỏ bật lửa giữ hợp đồng. Kiểm chứng một đơn cho cùng attempt theo fixture hiện có và kiểm tra lookup/retry khi tab cũ cần tải lại.
- [x] 3.2 Kiểm tra format Telegram với mock. Thông báo mới hiển thị INUT Skin và link `/skin/order-tracking/<id>`. Link Studio mở đúng record và semantics claim/retry/dedupe giữ theo hiện trạng.
- [x] 3.3 Cập nhật matcher và redaction ở app, bootstrap, helper và GTM. Dùng `check-analytics` và browser fixture để kiểm tra full load, điều hướng client, redirect, consent, referrer và page view/action từng sink. Kiểm tra URL/data route riêng tư, title và query đã redacted, UTM được giữ trên redirect, và purchase dedupe hoạt động trong phạm vi phiên hiện có. Ghi riêng báo cáo hoặc cấu hình ngoài repo cần owner xác nhận.

## 4. Integration và handoff release

- [x] 4.1 Chạy lint, type-check, unit tests, `pnpm build:vinext` và `pnpm regression:safe` theo workflow. Xác nhận browse → giỏ → checkout → tra cứu trên browser với fixture, cùng route/asset/sitemap. Xác nhận phương án phục hồi sau khi 301 đã cache và ghi kết quả kiểm tra đường dẫn `/skin` trên bản Worker dự kiến dùng để phục hồi, nếu có bản tương thích. Ghi rõ chứng cứ, trạng thái và điều kiện dừng release cho lỗi chưa xử lý.
- [x] 4.2 Khi được duyệt deploy, chạy luồng `pnpm release:local` và prebuilt deploy theo runbook. Cập nhật lệnh smoke storefront trong runbook và skill deploy để kiểm tra `/skin` 200 và URL cũ 301. Smoke read-only trên production theo mapping, xác minh endpoint đọc, ảnh, sitemap, mã phiên bản và phương án phục hồi.

## Workflow follow-up

- Sau smoke đạt và có quyền, gửi lại sitemap canonical trong property GSC hiện tại. Ghi trạng thái gửi/đọc sitemap, URL Inspection của mẫu mới/cũ và theo dõi index/traffic theo prefix với mốc cutover. Dùng yêu cầu index cho URL public đại diện nếu phù hợp. Báo riêng phần đang chờ Google xử lý hoặc còn thiếu quyền.
- Khi được yêu cầu sync/archive, đối soát các delta vào capability hiện hành và kiểm tra bản main spec sau sync. Giữ ID capability cùng các mốc evidence lịch sử.
