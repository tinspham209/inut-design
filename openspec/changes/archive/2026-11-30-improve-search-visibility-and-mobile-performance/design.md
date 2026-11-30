# Design

## Context

Production chạy Pages Router trên Vinext/Cloudflare; repo vẫn có build Next.js. Vinext tạo SEO artifact từ route baseline và slug inventory hiện hành, còn Next.js dùng `next-sitemap`. Public pages eligible được prerender theo snapshot; các route nghiệp vụ vẫn qua Worker với header bảo vệ. Xem [proposal](proposal.md) cho phạm vi và [specs](specs/) cho hợp đồng.

| Quan sát | Bằng chứng hoặc hệ quả |
|---|---|
| Sitemap production có 706 URL, không có `lastmod` và không trùng URL theo chuỗi | 6 mục không đủ điều kiện: `/builder`, `/builder/keychain`, `/builder/lighters`, `/cart/lighters`, `/checkout/lighters`, `/order-tracking`. `next.config.js` đã có rule rộng hơn danh sách loại trừ sitemap. |
| `/contact/form` trả `index,follow`; cùng route với query trả `noindex,nofollow` trong HTML server | Đây là URL public sạch, không phải một route phải loại cả prefix. Các URL `/products` cũ đã redirect. `www` và HTTP trả HTML có canonical HTTPS apex trong mẫu đã kiểm tra; `www` trả 200 là hành vi đã ghi trong runbook. Không đổi routing host trong change này. |
| Robots chặn ảnh `.avif`, `/_next/static/` và `/_next/image` | Logo/ảnh schema dùng AVIF; HTML homepage và landing mẫu dùng CSS dưới `/_next/static/`. `/_next/image` trả ảnh với request hợp lệ nhưng không được tham chiếu trong các `<img>` ở mẫu đã kiểm tra. Audit GSC tháng 7 ghi nhận việc chặn endpoint này có chủ đích. |
| Fallback `/branding/ogImage.jpg` trả `404`; `/branding/og-image/root.jpg` trả `200 image/jpeg` | Fallback sai xuất hiện trên `/about-us`, `/services` và nhiều trang chính sách. `Seo` đang chuyển thẳng cả URL ảnh tương đối vào OG/Twitter. |
| Sticker Sheet SSR có hero `h3` trong wrapper `opacity:0;visibility:hidden` | `ProductPageTemplate` bật `Fade` bằng hiệu ứng client. Blog mẫu không có `h1`, byline, `BlogPosting` hay `BreadcrumbList`; pipeline build đã có author và ngày thật cho 126 bài hiện hành, chưa có `ogImage` riêng. |
| Metadata thương mại có giá trị gán cứng | 3 họ legacy có rating/count cố định, giá và `InStock` cần đối chiếu; In Menu có `price: "0"` dù cần báo giá. Policy công khai ghi đổi hàng 7 ngày kèm điều kiện, có đoạn nói hoàn tiền và đoạn loại trừ hoàn tiền; schema lại ghi 1 ngày và `FreeReturn`. Contact/footer ghi đóng cửa 17:30, `LocalBusiness` và `llms.txt` ghi 18:00. |
| Performance mobile: FCP/LCP 2,7s, TBT 240ms, CLS 0, Speed Index 5,1s | [PSI gốc](https://pagespeed.web.dev/analysis/https-inutdesign-com/hhysb6uu5avl5red5qka44?form_factor=mobile) không có field data. LCP là H1, breakdown ghi 2.340ms render delay và 10ms TTFB. Lighthouse ước tính 1.159 KiB cho ảnh, 160ms render-blocking và 279 KiB JS chưa dùng (khoảng 141 KiB Google tags); không cộng các ước tính. |

## Goals / Non-Goals

**Goals:** Có một chính sách indexability được kiểm tra trên artifact và response thực; schema và nội dung dùng nguồn đã xác nhận; giảm image transfer và cải thiện critical path homepage bằng phép đo so sánh được. Gói thí điểm tái sử dụng URL đã tồn tại và giữ nguyên luồng chuyển đổi.

**Non-Goals:** Không căn cứ vào điểm Lighthouse để thay URL, policy, giá hoặc dữ liệu thanh toán; không tối ưu toàn bộ asset, không đổi sitemap thành dịch vụ runtime, không tích hợp thêm analytics/review feed hay sửa cấu hình Google/Cloudflare live. Không coi thay đổi schema, bot policy hay `llms.txt` là bảo đảm hiển thị trong Google hoặc ChatGPT.

## Decisions

### 1. Dùng một chính sách public discovery, giữ hai cách lấy route inventory

- Dùng chung quy tắc nhận diện prefix nghiệp vụ có ranh giới segment cho sitemap và header SEO thay vì giữ các danh sách lệch nhau. Hai build có thể lấy route inventory khác nhau, nhưng normalization, rule loại trừ và điều kiện public canonical phải giống nhau. Xác minh route động theo slug snapshot, nhóm `/services` từ route tree; không đưa alias redirect hay URL có query trong sitemap. Coi hai dạng apex root có/không `/` là cùng URL. Không sinh `lastmod` theo ngày build.
- Dùng một nguồn policy cho `next-sitemap.config.js` và `scripts/migration/generate-seo-artifacts.mjs` phù hợp cả hai runner. Cho crawl ảnh AVIF và `/_next/static/` production. Giữ chặn `/_next/image` trong phạm vi hiện tại và kiểm tra URL `src`/`srcset` thực; nếu tuyến đã sửa cần ảnh tối ưu thì ưu tiên biến thể static trực tiếp thay vì mở endpoint có query toàn site. Không chặn thêm operational URL bằng robots chỉ để noindex, vì crawler cần đọc được chỉ thị response.
- Thay assertion buộc chặn AVIF bằng kiểm tra theo user-agent/path của từng nhóm và tập URL. Kiểm tra output của hai build và response production-mode local; không tuyên bố kiểm hết 706 URL live từ mẫu. Giữ `/contact/form` sạch và biến thể query như hiện tại. Chọn canonical nhất quán thay vì thêm redirect toàn domain đang phục vụ; kiểm tra Google-selected canonical sau phát hành nếu có quyền Search Console.
- Chuyển `/llms.txt` vào nhóm bypass chỉ production cùng robots/sitemap; preview phải đi qua Worker theo spec hiện có và verify header HTTP thực tế. Bổ sung kiểm tra file có production host đúng và không trỏ đến private/query routes. Thêm nhóm `OAI-SearchBot` rõ ràng, kế thừa các giới hạn liên quan tài nguyên như nhóm public; không đổi `GPTBot` hay policy training. Nếu cần kiểm Cloudflare, dùng log/verified bot telemetry của chủ site, không suy luận từ request giả user-agent.

### 2. Sửa output tại owner của dữ liệu; không dùng schema để điền phần chưa biết

- Tại shared `Seo`, chuẩn hoá canonical và URL ảnh public nhưng giữ ảnh HTTPS từ CDN được phép. Dùng JPEG `/branding/og-image/root.jpg` đã xác minh làm branded fallback; thay đường dẫn cũ thay vì thêm file trùng. Kiểm tra `og:image`, `twitter:image` và nội dung media thực tế. Giữ props hiện có tương thích; dữ liệu bài viết/JSON-LD mới nên có cấu trúc rõ, serialize an toàn, không ghép text thành script markup bằng tay.
- Gỡ `Fade` phụ thuộc mount khỏi container nội dung ở `ProductPageTemplate`; giữ tracking trong effect và animation trang trí nếu không che nội dung. Tách semantic element khỏi `variant` MUI: đổi hero v1 và section headings khi cần, xác nhận cả v2/v3 vẫn có đúng một `h1`; sửa title của danh mục và ba họ sản phẩm legacy được chạm. Blog detail dùng `<article>`, `h1`, byline và `<time>`, card homepage dưới `h2` dùng `h3`. Không sửa heading IDs của Markdown compiled hay URL slug để đạt mục tiêu này.
- Ở ba trang `pages/san-pham/*/[slug].tsx`, bỏ `aggregateRating` nếu thiếu nguồn review theo SKU. Lighters có quantity tiers; giữ markup giá khi loại offer, giá hiển thị và điều kiện mua thực sự tương ứng, không đếm các ngưỡng số lượng như review hay biến thể sản phẩm riêng. Skin laptop/nút phím chỉ giữ giá/tồn kho khi lấy được từ nguồn hiển thị đúng sản phẩm. Không đổi bộ tính giá. Với các `Service` quote-only, bỏ `Offer` sentinel 0 và giá thiếu nguồn; nếu có offer thực thì dùng trường/schema phù hợp với giá hiển thị.
- Không đổi `merchantReturnDays` từ 1 thành 7 một cách cơ học: phần hoàn tiền và phí vận chuyển của policy còn điều kiện xung đột. Bỏ merchant fields chưa được xác nhận trong JSON-LD thay vì thay chính sách đang áp dụng. Giờ hoạt động và tên-địa chỉ-điện thoại dùng thông tin đã duyệt; nếu chưa xác nhận giờ, bỏ trường structured data/`llms.txt` đang mâu thuẫn. Không đồng bộ một giá trị chưa được duyệt sang nguồn khác.
- Rà các call site `FAQSchema`: bỏ phần markup chỉ có trong JSON-LD, giữ FAQ thật trong HTML; nếu cần FAQ cho thí điểm thì viết câu hỏi liên quan trực tiếp từ quy cách xác nhận. [Google đã ngừng FAQ rich result](https://developers.google.com/search/updates#removing-faq-rich-result). Blog lấy `BlogPosting` và `BreadcrumbList` từ `post`/breadcrumb hiện có; dùng tác giả đã được duyệt, không đổi ngày xuất bản, không dùng mtime/commit làm `dateModified`. Chỉ đưa ảnh phù hợp bài vào article schema khi có; branded fallback là cho social preview. Giữ precompile/sanitization, Prism và search index.

### 3. Tối ưu ảnh tĩnh trước, đo font và script bằng các lần chạy độc lập

- `ServiceChildrenGrid`, `ServicesSection` và `BuilderPromotion` là nguồn card static cần sửa; homepage có 68 ảnh, 44 không khai báo lazy trong mẫu. Cùng dùng biến thể AVIF sinh ở build time từ ảnh gốc bằng tooling ảnh hiện có, không bật transform runtime toàn site. Chọn ba mức khởi điểm khoảng 320/640/960w, điều chỉnh theo slot/DPR thực và không upscale; khớp `sizes` với grid thực, không dùng `100vw` cho card. Giữ ratio 4:3, `<img src>` fallback, alt, link, ảnh lỗi của builder và lazy-load dưới fold. Không preload ảnh bật lửa nằm sau các section chỉ vì có `priorityCount`; kiểm tra vị trí ở cả mobile/desktop trước khi bỏ ưu tiên. Sửa logo bằng intrinsic ratio, giữ vùng tương tác.
- Sinh tên theo version/hash từ nội dung đầu ra, đặt dưới các prefix static đã được cover và dùng rule header hẹp dành riêng cho output bất biến. Giữ nguồn gốc/URL mutable hiện hành; không `immutable` toàn bộ `/branding` hoặc `/services`. Xác nhận không phát sinh Worker hit cho biến thể hợp lệ, meta crawler vẫn có URL ảnh canonical truy cập được, và giới hạn số file/kích thước build trước khi thêm mức khác.
- Trùng Google Fonts được khai báo cả ở `_document.tsx` và `styles/globals.css` `@import`; browser có thể deduplicate network nhưng CSS vẫn có hai điểm khai báo. Giữ một stylesheet screen chủ động trong document, đo lại rồi mới cân nhắc giảm weight đã xác nhận không dùng. Giữ Roboto/Roboto Serif và hành vi Material Icons theo `document-font-loading`; không chọn self-host hoặc đổi icon trong đợt đầu vì phải thay provenance check và rà glyph/licensing. Dùng `scripts/migration/check-document-fonts.mjs` và kiểm tra mobile thực để bảo vệ prerender, SSR, no-JS và tiếng Việt.
- `_app.tsx` gọi `trackPageView` khi tải/route change; Google loader cũng cấu hình tự gửi trên route thường, và `trackPageView` có cả gtag/dataLayer. Đây là khả năng chồng trách nhiệm, không phải bằng chứng event bị gửi hai lần. Trước khi bỏ loader, cần xác nhận tag thực, event mapping, consent và GA/GTM container. Nếu không có cấu hình/trace đủ rõ, giữ loader. Đo riêng first-party JS từ Vite chunks; chỉ trì hoãn phần được chứng minh ngoài critical path, không hoist store/telemetry hay bỏ redaction. Tách lỗi Facebook SDK 500 khỏi bài toán SEO: nếu xác nhận lặp lại và có đường liên hệ thay thế, ngừng tải SDK hỏng nhưng giữ link Messenger/Zalo phù hợp; nếu không, ghi lỗi theo dõi thay vì làm mất kênh liên hệ.

### 4. Dùng cụm nội dung có sẵn; theo dõi hành vi thay vì điểm AI

| Nhu cầu | Landing hiện có | Bài hướng dẫn hiện có |
|---|---|---|
| So sánh kỹ thuật cắt | `/services/sticker/sticker-diecut`, `/services/sticker/sticker-kisscut` | `/blog/sticker-diecut-la-gi-phan-biet-diecut-kisscut` |
| Chọn khổ sticker theo bộ hình | `/services/sticker/sticker-sheet` | `/blog/chon-kho-sticker-sheet-a5-a6` |
| Chọn chất liệu menu cho quán | `/services/an-pham-fb/thiet-ke-in-menu` | `/blog/chon-chat-lieu-menu-theo-cach-phuc-vu` |

Các bài đã liên kết về landing chính. Bổ sung link ngược từ phần hướng dẫn trên landing và link đến lựa chọn Kisscut ở nơi bài so sánh cần nó; bỏ link lặp không thêm thông tin. Landing ưu tiên câu trả lời ngắn, bảng hoặc checklist đã có dữ liệu; dùng ảnh thật được duyệt nếu có, không ép tạo case study. Ví dụ FAQ dùng chung ghi sticker từ 1 cái, dữ liệu Diecut/Kisscut ghi từ 10; meta Diecut ghi giao 24h nhưng quy trình ghi sản xuất 2–4 ngày. Chốt phạm vi/điều kiện với nguồn vận hành trước khi lặp lại; nếu không có căn cứ, bỏ cam kết chưa rõ thay vì tự chọn một con số.

`llms.txt` là danh sách ngắn các landing và bài hướng dẫn public, không phải bản sao cả sitemap. Bỏ Cart, Order Tracking, Search và các claim giá/giao nhanh chưa xác nhận. Không tạo schema “AI”, FAQ rich result hay content riêng cho crawler. [Google AI features](https://developers.google.com/search/docs/appearance/ai-features) dùng điều kiện index/snippet thông thường; [OpenAI crawlers](https://developers.openai.com/api/docs/bots) tách search khỏi training. Nếu có dữ liệu, theo dõi indexed URL và query non-brand trong GSC, `zalo_click`/`form_submit`/lượt yêu cầu báo giá trong analytics, cùng AI referral khi referrer nhận diện được; không gán toàn bộ search lift cho AI và không coi thiếu referrer là không được trích dẫn.

### 5. Đo trước–sau theo cùng điều kiện

- Tạo baseline và candidate trên cùng delivery mode, cùng Chrome/Lighthouse, mobile profile, network/CPU throttle và dữ liệu sản phẩm; ít nhất 5 lượt cache lạnh cho homepage mỗi bên, ghi median và khoảng dao động. So riêng landing Sticker Sheet và bài blog; dùng viewport desktop để kiểm tra ảnh không bị mờ/crop sai. Không so local unthrottled với một lượt PSI production.
- Mục tiêu chấp nhận của đợt ảnh: giảm ít nhất 30% tổng byte ảnh card được tải trong lần mở homepage mobile so với baseline đo lại, không làm mất ảnh sau scroll. CLS median không tăng quá 0,02; LCP median không được chậm hơn mức lớn hơn giữa 100ms và 5% baseline. Mục tiêu cải thiện, không cam kết phát hành theo score: LCP ≤2,5s, TBT ≤200ms, Lighthouse Performance ≥90. Thay đổi font/script riêng chỉ giữ khi có cải thiện lặp lại ở metric tương ứng và không vi phạm các giới hạn trên; nếu không thì giữ hiện trạng và ghi bằng chứng.
- Tách lab và field. Khi có đủ field data đọc p75 mobile LCP ≤2,5s, INP ≤200ms, CLS ≤0,1 theo [Web Vitals](https://web.dev/articles/vitals); không suy diễn INP từ TBT. Nếu PSI vẫn `No Data`, báo đúng giới hạn; không bổ sung SDK đo mới trong change này.

## Risks / Trade-offs

- Mở crawl làm tăng request asset → chỉ cho tài nguyên thật, giữ rule endpoint có chủ đích và kiểm bằng HTML build. Không gộp quyết định này với quyền truy cập hoặc cache private.
- Rút schema có thể bớt rich features nhưng ngăn thông tin sai → ưu tiên dữ liệu có căn cứ và không đổi UI giá/checkout. Giữ cả field lẫn header khi đã xác minh; không biến Google Rich Results hoặc AI citation thành cam kết.
- Sinh ảnh tạo thêm file → giới hạn tập card sử dụng thật, kiểm tra Static Assets/dung lượng, giữ thư viện gốc. Dùng JPEG fallback đang hoạt động thay vì nhân ảnh.
- Tối ưu script dễ mất event ở CTA sớm → kiểm cold load, SPA navigation và CTA với hệ thống test/preview không gửi dữ liệu khách hàng; không đổi tracking nếu không chứng minh được parity.

## Migration Plan

1. Chốt baseline; sửa discovery và HTML/schema, chạy audit output của cả hai build cùng smoke preview production-mode (bao gồm meta robots và HTTP header).
2. Tách batch ảnh và batch font/JS thành các bước đo độc lập; đổi có kiểm chứng và giữ phần tốt. Làm thí điểm nội dung trên URL hiện có sau khi facts/metadata nhất quán.
3. Phát hành bằng quy trình local của chủ site khi được yêu cầu. Sau phát hành, kiểm HTTP sitemap/robots/`llms.txt`, URL tiêu biểu, ảnh/header và PSI; nếu có quyền truy cập thì gửi lại sitemap qua GSC và đối chiếu cửa sổ 28 ngày khi đủ dữ liệu. Không gửi hàng loạt URL bằng Indexing API.
4. Rollback: phục hồi candidate trước theo quy trình release; theo dõi lại `noindex`, link và cache headers. Giữ asset hash trước đó có thể truy cập khi HTML cũ còn tồn tại, hoặc rollback HTML và asset cùng snapshot.
