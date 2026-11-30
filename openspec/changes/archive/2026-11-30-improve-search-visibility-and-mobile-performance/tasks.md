# Tasks

## 1. Baseline có thể so sánh

- [x] 1.1 Chụp baseline trên production-mode build tương đương cho `/`, Sticker Sheet và bài blog mẫu trong [design](design.md). Lưu cấu hình/lượt đo mobile, median và range của 5 cold runs trang chủ, LCP element/breakdown, bytes của card, third-party requests; ghi test viewport desktop và tách số PSI/CrUX khỏi lab local.

## 2. Crawl, sitemap và preview

- [x] 2.1 Hợp nhất chính sách chọn route giữa hai build và header SEO. Kiểm tra output của `next-sitemap.config.js` và `scripts/migration/generate-seo-artifacts.mjs` theo route/slug snapshot: đủ các nhóm public canonical, loại cả 6 mục hiện thấy và route Creativa/operational tương ứng; không có URL query, alias, 404 hoặc `lastmod` giả. Kiểm các mẫu HTML/header tương ứng, gồm `/contact/form` sạch và biến thể query `noindex`.
- [x] 2.2 Đồng bộ robots và thay assertion cũ trong `scripts/verify-seo.mjs`. Kiểm theo group/user-agent rằng ảnh AVIF và `/_next/static/` public cho crawl, `OAI-SearchBot` được phép đọc landing, `GPTBot` không đổi và `/_next/image` vẫn chặn khi không cần cho nội dung chính. Đối chiếu cú pháp rule với những `src`, `srcset`, CSS và JS thực trong HTML build.
- [x] 2.3 Cho bypass `/llms.txt` chỉ trong production cùng robots/sitemap; cập nhật `check-asset-routing.mjs` và `check-preview-seo.mjs`. Chứng minh cả hai chế độ bằng HTTP smoke: preview HTML và cả ba artifact có `noindex,nofollow`; production có file public `200` và không mang preview header; operational SEO/cache/referrer headers không đổi.

## 3. Public HTML và structured data

- [x] 3.1 Gỡ mount-dependent fade khỏi nội dung dịch vụ và sửa semantic heading ở template v1/v2/v3, danh mục/chi tiết legacy đã nêu và card tin tức homepage. Kiểm mobile/desktop không đổi bố cục/hành vi, đúng một `h1` trên route mẫu và Sticker Sheet/In Menu đọc được khi tắt JavaScript; đối chiếu event view/CTA vẫn phát đúng.
- [x] 3.2 Sửa ảnh OG/Twitter qua `Seo`, thay fallback hỏng bằng `/branding/og-image/root.jpg`, giữ URL CDN hợp lệ. Kiểm HTML homepage, service và trang fallback (ví dụ `/about-us`) có URL HTTPS tuyệt đối, tải `200 image/*` và không tham chiếu fallback `404`.
- [x] 3.3 Gỡ rating cố định ở ba họ sản phẩm legacy và `Offer` sentinel/không có nguồn ở trang dịch vụ; chỉ giữ giá, tồn kho, shipping, return data có nguồn xác minh. Kiểm JSON-LD thật trên một SKU của mỗi họ và In Menu, so với giá/chính sách hiển thị và kiểm giá/CTA đặt hàng không đổi. Gỡ FAQ JSON-LD không tương ứng nội dung từ call site bị ảnh hưởng; kiểm câu hỏi hữu ích hiển thị (nếu có) vẫn đọc được.
- [x] 3.4 Đồng bộ `LocalBusiness` và các nguồn contact/footer/discovery theo thông tin vận hành đã duyệt; nếu chưa xác nhận giờ đóng cửa thì bỏ field mâu thuẫn ở schema và `llms.txt`. Kiểm tên/địa chỉ/điện thoại và giờ nếu có trên output, không tự chỉnh điều kiện thương mại hay giờ hiển thị chưa được duyệt.
- [x] 3.5 Render detail blog với `<article>`, title `h1`, byline, `<time>`, `BlogPosting` và `BreadcrumbList`; không bịa `dateModified`/ảnh bài viết. Kiểm một bài cũ có TOC/code và một bài thí điểm bằng HTML raw và browser: heading IDs, body, date/author, canonical, breadcrumbs, JSON-LD, Prism và search vẫn đúng sau precompile.

## 4. Giảm tải mobile

- [x] 4.1 Sinh biến thể card AVIF có version ở build time từ tập ảnh thực sự dùng; nối `srcset`/`sizes`, lazy loading, fallback và tỷ lệ vào `ServiceChildrenGrid`, `ServicesSection`, `BuilderPromotion`. Đo `currentSrc`/bytes theo viewport và DPR, kiểm scroll, CTA và fallback của builder; kiểm URL version đổi theo ảnh và header `immutable` chỉ áp dụng đúng output bất biến qua Static Assets.
- [x] 4.2 Sửa logo theo tỷ lệ nguồn và kiểm ưu tiên ảnh bật lửa theo viewport trước khi bỏ preload không cần thiết. Xác minh tỉ lệ hiển thị, click target, ảnh ưu tiên thực và CLS. So homepage với baseline theo ngưỡng [design §5](design.md#5-đo-trướcsau-theo-cùng-điều-kiện): card bytes giảm ít nhất 30%, không mất ảnh khi cuộn và không vượt ngưỡng LCP/CLS.
- [x] 4.3 Đo loại `@import` font trùng trước và thử tinh gọn weight chỉ khi có dữ liệu sử dụng. Chạy `scripts/migration/check-document-fonts.mjs` trên prerender/SSR, JS bật/tắt; kiểm dấu tiếng Việt, Material Icons, CSS/render delay và giữ candidate có lợi, không đổi nguồn/font family vì điểm lab đơn lẻ.
- [x] 4.4 Đối chiếu trace/chunk coverage và nguồn page view / consent của `_app`, gtag, GTM, Umami. Chỉ defer tải đã chứng minh ngoài critical path hoặc đổi loader nếu đo được lợi ích và event parity; nếu thiếu dữ liệu GTM thì giữ cấu hình. Kiểm initial/SPA, CTA sớm, `zalo_click`, `form_submit`, đường mua hàng mô phỏng và redaction bằng regression analytics không gửi dữ liệu thật. Kiểm riêng lỗi Facebook SDK; chỉ bỏ tải nếu lỗi lặp lại và link liên hệ thay thế hoạt động.

## 5. Thí điểm nội dung và discovery

- [x] 5.1 Cải thiện landing Sticker Sheet/Diecut/Kisscut và In Menu theo ma trận route/bài trong design: tóm tắt chọn quy cách, anchor có ngữ cảnh trỏ hai chiều, không đổi slug hoặc CTA. Kiểm HTML của cả hai hướng, bỏ claim MOQ/giao nhanh mâu thuẫn chưa xác minh và xác nhận thông tin in với nguồn nghiệp vụ; không tạo review/case study thiếu tư liệu.
- [x] 5.2 Thu gọn `llms.txt` thành link public hữu ích và facts nhất quán với trang đã duyệt; bỏ cart/tracking/search và mọi đường dẫn builder/transaction. Kiểm toàn bộ internal links của file bằng production-mode candidate: canonical HTTPS, `200`, không `noindex` hay query, không thay policy training.

## 6. Kiểm tra tích hợp

- [x] 6.1 Chạy `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build`, `pnpm build:vinext`, `pnpm regression:safe` và gate preview SEO/Worker graph hiện có. Đối chiếu snapshot route/canonical/status, private headers, nội dung prerender/blog, và browser smoke các trang chính cùng CTA/form không ghi production. Ghi rõ không đạt mục tiêu lab nào, lý do giữ hoặc bỏ thử nghiệm và tác động thực đo.

## Workflow follow-up

- Phát hành production chỉ khi được yêu cầu và theo quy trình owner-triggered; chụp smoke sau phát hành và so PSI trên mobile. Không đợi quyền GSC/analytics để nghiệm thu code.
- Khi có quyền, kiểm Google-selected canonical, coverage/sitemap, impressions và clicks non-brand, yêu cầu báo giá và AI referral nhận diện được; so cửa sổ 28 ngày khi đủ dữ liệu. Kiểm thông tin Google Business Profile với contact đã duyệt; ghi “chưa có dữ liệu” nếu thiếu.
