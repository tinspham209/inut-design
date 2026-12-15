# Design

## Context

Storefront Pages Router chạy trên Vinext/Cloudflare. Worker kiểm tra slug đã deploy, sitemap Vinext và static manifest đọc route baseline, còn ảnh `/creativa/*.avif` và `/creativa/*.jpg` được phục vụ qua Static Assets. Client, Sanity Studio, Telegram và telemetry có các contract dùng tên Creativa.

## Goals / Non-Goals

- Đưa thương hiệu và URL trang khách dùng sang Skin trong một release. Mỗi URL cũ trong inventory có đích xác định, kể cả giỏ, checkout và link tra cứu.
- Giữ luồng mua, tra cứu, quyền riêng tư và đo lường hiện tại qua cutover.
- Ranh giới kỹ thuật gồm API `/api/creativa/*`, URL ảnh đang phục vụ, tên module và script nội bộ, binding, schema, dữ liệu giao dịch, khóa trình duyệt và taxonomy. Thay đổi Studio ở lớp nhãn. Đổi đích social khi quyền sở hữu đã được xác minh.

## Decisions

1. **Tách redirect trang khỏi tài nguyên.** Chuyển page entry points và link nội bộ sang `/skin`. Dùng rule root rõ ràng, rule typo và rule trang con có phạm vi. Vinext 1.4.6 với wildcard riêng lẻ cho root trả Location `/skin/`. GET và HEAD tới URL legacy chuẩn trên HTTPS apex phải nhận 301 thẳng tới đích có thể dùng. Chuẩn hóa hostname/HTTPS hoặc slash cuối có thể thêm một hop theo pipeline hiện tại. Chuỗi phải hữu hạn và tới đúng đích. Giữ phần đường dẫn sau prefix và giá trị query, gồm UTM hợp lệ và tham số luồng đang dùng. Giữ hành vi `/products` và `/macnut`. Slug không có trong build kết thúc ở 404, kể cả data request tương ứng. [Next.js redirects](https://nextjs.org/docs/pages/api-reference/config/next-config-js/redirects)
2. **Bảo vệ redirect riêng tư.** Trong fixture gọi trực tiếp pipeline Vinext 1.4.6, redirect config trả trước nhánh áp `headers()`. Áp bảo vệ bằng cơ chế ở lớp xử lý thực tế nếu build xác nhận cần. Trên HTTPS apex, kiểm tra response ở từng hop của cart, checkout và tracking có `no-store`, `no-referrer` và `noindex`, kể cả hop chuẩn hóa slash, cùng response đích và data route riêng tư nếu route có data endpoint. Xác minh `/_next/data` của trang public phản ánh cùng snapshot với HTML. Tab mở trước release cần tiếp tục giao dịch hoặc có thể tải lại trang đích mà vẫn giữ giỏ và attempt. Dùng ID fixture trong evidence.
3. **Giữ URL ảnh đang dùng.** Cập nhật asset có tên/logo cũ và metadata trỏ đến bản mới. Khi cần URL mới để tránh cache ảnh cũ, tiếp tục phục vụ URL ảnh đã phát hành và đưa bản mới qua Static Assets theo rule hiện có. Kiểm tra ảnh cũ/mới, OG, gallery và biến thể thực sự dùng. Scope redirect chỉ bao phủ URL trang. [Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/binding/)
4. **Dùng một mapping cutover cho inventory hiện hành.** Đối chiếu live sitemap, route module, slug snapshot và link vận hành. Dùng cùng phép đổi prefix có biên segment cho route verifier, nguồn route tĩnh của sitemap Vinext và expected static manifest. Hai generator hiện đọc `baseline/routes.json`; slug manifest có prefix riêng và nuôi deployed-path guard. Giữ snapshot baseline lịch sử, bảo toàn các kiểm tra drift ngoài nhóm Skin, cập nhật inventory prerender và cấm prerender route riêng tư. Đồng bộ policy Next/Vinext, canonical, OG/Twitter, JSON-LD, breadcrumb, link nội bộ, blog và search index có ảnh hưởng. [Google Search Central](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)
5. **Bảo toàn định danh giao dịch.** Client Skin gọi API hiện tại. Giữ tên schema và prop, ID và ref Sanity, slug, ID lookup/intent, giá trị đơn đã lưu, khóa localStorage/sessionStorage, phiên bản attempt và định danh purchase. Đổi nhãn Studio và phần hiển thị thương hiệu trong UI. Telegram dùng tên mới và link trang tracking Skin, giữ đích gửi, link record Studio và trạng thái delivery/retry. Dùng fixture cho checkout, resolve, lookup và thông báo.
6. **Đồng bộ nhận diện route ở analytics.** Mở rộng matcher của `_app`, `_document`, bootstrap, helper và GTM cùng lúc. Duy trì ownership của page view, consent, redaction cả URL, referrer và data route, cùng các dimension báo cáo đã dùng. Redirect giữ giá trị UTM cho hành trình trình duyệt. Collector tiếp tục dùng chính sách lọc query hiện tại. Xác minh attribution đang thu thập theo baseline trước khi thay bất kỳ cấu hình ngoài repo nào. Purchase dedupe theo phạm vi đang có, gồm bộ nhớ tab, sessionStorage và transaction identity. Đối chiếu với sink thử nghiệm trong phạm vi đó.
7. **Đồng bộ nội dung có đích cụ thể.** Đổi link và tên thương hiệu tại các bài đang dẫn storefront, nhãn tìm kiếm, tài liệu vận hành và guidance nội bộ có liên quan trực tiếp. Giữ slug bài và intent CTA. Rà phần giao nhau với hai proposal SEO đang mở và ghi đích mới trong handoff cho proposal liên quan. Wordmark `inut.skin` có thể hiển thị độc lập với việc xác minh link ngoài.

## Risks / Trade-offs

- Route build lệch khỏi sitemap có thể làm crawler nhận 404 cho đích mới hoặc tiếp tục thấy URL cũ. Gắn go/no-go với một lần đối chiếu mapping, manifest và response thật trên bản build.
- Config redirect và slash normalization có thể bỏ header riêng tư hoặc thêm hop. Kiểm tra Location, điểm kết thúc và header trên response thật trước deploy.
- Redirect 301, HTML đã cache và client đang mở có vòng đời khác phiên bản Worker. Một Worker trước cutover có thể trả 404 cho `/skin` dù rollback thành công ở Cloudflare.
- Search Console phân biệt sitemap đã gửi, sitemap đã đọc và URL đã index. Theo dõi riêng từng trạng thái.

## Migration Plan

1. Ghi inventory, phiên bản production trước cutover và hành vi hiện tại của redirect, asset, telemetry và checkout. Chốt các ngoại lệ trong mapping cùng phiên bản dùng để test.
2. Dùng một bản build ứng viên để kiểm tra HTTP, sitemap/static manifest, HTML và client data, ảnh và luồng mua/tra cứu mẫu. Đối chiếu sitemap từ cả hai luồng build được hỗ trợ. Giữ release gate và rollback governance trong runbook hiện tại.
3. Sau khi được duyệt deploy, smoke read-only cho toàn bộ URL indexable đã map, cùng mẫu route vận hành và analytics. Dừng bàn giao GSC khi còn lỗi routing, discovery, quyền riêng tư hoặc giao dịch. Sau smoke đạt, gửi lại sitemap trong property hiện tại khi có quyền, kiểm tra mẫu URL public mới/cũ và theo dõi hai prefix. [Google Search Central](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)
4. Khi xử lý lỗi sau cutover, ưu tiên bản Worker đã kiểm chứng vẫn phục vụ `/skin` hoặc bản sửa tiến giữ canonical và link mới. Phiên bản trước cutover chỉ là phương án tương thích nếu đã xác minh đường đi của người dùng có 301 cache. Ghi phương án và hạn chế trước deploy. Tránh redirect ngược `/skin` về `/creativa` và loop. Đối soát sitemap với phiên bản đang phục vụ.
