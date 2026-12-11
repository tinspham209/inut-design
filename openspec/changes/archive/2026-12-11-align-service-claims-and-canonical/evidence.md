# Bằng chứng triển khai — 11/12/2026

| Phạm vi và vị trí | Bề mặt / claim cần đối chiếu | Nguồn và quyết định |
| --- | --- | --- |
| `data/product-pages/ca-nhan-hoa.tsx` — laptop, nút phím | SEO, hero, giới thiệu, loại, FAQ; mọi model, 99%, chất liệu, không keo, hiệu quả, màu và tiến độ | Policy duyệt in trong `pages/policies-terms/chinh-sach-duyet-in-va-san-xuat/index.tsx`: duyệt trước in, màu khoảng 90–95%, duyệt mẫu thật khi yêu cầu màu cao. Các claim kỹ thuật cụ thể chưa có bằng chứng: bỏ hoặc diễn đạt thận trọng. FAQ cá nhân hóa dùng chung: kiểm tra trước khi thay riêng theo trang. |
| `components/lighters/LightersPageContainer.tsx`, `data/product-pages/ca-nhan-hoa.tsx` | Metadata danh mục; metadata, hero, giới thiệu và FAQ dịch vụ; 1 cái, 2–3 ngày, 24h | Proposal ghi chủ dự án xác nhận báo giá 15 phút. Số lượng và tiến độ chưa xác nhận, trao đổi theo đơn. |
| `data/product-pages/an-pham-su-kien.tsx` — banner | SEO, hero, nội dung, reviews và FAQ có claim số lượng, thời gian, lắp đặt, vật liệu/khung | Xưởng chưa xác nhận số lượng, tiến độ, lắp đặt, quy cách và khả năng cung cấp; không cam kết, xác nhận theo đơn. FAQ dùng chung cần xử lý riêng nếu render. |
| `data/product-pages/an-pham-van-phong.tsx` — bì thư | SEO, hero, nội dung, reviews và FAQ có claim quy cách, thời gian, vật liệu | Xưởng chưa xác nhận kích thước, giấy, keo, số lượng, tiến độ và phương thức in; không cam kết, xác nhận theo đơn. FAQ dùng chung cần xử lý riêng nếu render. |
| Dán trực tiếp | Dịch vụ tại cửa hàng | Proposal ghi chủ dự án xác nhận nhận dán mọi thiết bị tại 574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng; đặt lịch `/contact/form`. Không suy ra mẫu cắt sẵn cho mọi model, phí hoặc điều kiện khác. |

## Production trước sửa

Ngày 11/12/2026, HTTP GET qua `curl -k` (bỏ xác minh chuỗi CA, không kiểm chứng TLS): hai biến thể URL dịch vụ bật lửa cùng kết thúc ở URL không `/` và 200; canonical, og:url, twitter:url hiện có `/`, sitemap trỏ bản không `/`. Hai landing skin, hai magnet, banner, bì thư, ba bài hướng dẫn, `/contact/form` và `/sitemap.xml` trả 200. Các CTA và đường dẫn hai chiều cần xác minh trong HTML/local/browser sau thay đổi. Không suy ra indexation hoặc deployment.

## Giới hạn khác

Hai bài bật lửa ngoài phạm vi landing có nhắc thông tin 24h từ trang cũ; cần công việc riêng nếu muốn sửa chúng, không đồng nhất với việc đã sửa landing. Báo cáo OpenSEO và GSC lịch sử được kế thừa từ proposal (GSC 11/11–08/12/2026; crawl mẫu 50 URL); không đo tác động hay thứ hạng hiện tại.

## Apply và verify local

- Trang chủ có claim 99%/mọi model tại `components/home/hero.tsx`, phát hiện khi duyệt hành trình trong browser; đã đổi thành xác nhận mẫu theo model và kiểm tra lại ở 320/390. Link mới tại `pages/index.tsx` dẫn tới landing skin; đã click từ trang chủ sang landing rồi đến `/contact/form?from=laptop-customize`, không gửi biểu mẫu.
- FAQ, hero stats/ticker và testimonials trong các data entry không render ở V1; HTML và JSON-LD của các landing có Service, BreadcrumbList, LocalBusiness, WebSite, không có FAQ schema. Vì vậy không sửa FAQ dùng chung. Claim đã sửa ở metadata, nội dung V1 và search index; không đổi tracking hoặc luồng đặt hàng.
- Local GET: 12 trang gồm trang chủ, 7 landing/danh mục và 3 hướng dẫn trả 200, một H1 và canonical phù hợp. Riêng URL bật lửa có `/` trả 308 đến URL không `/`, URL cuối 200. HTML build thực tế có canonical, og:url và twitter:url không `/`; sitemap có cùng URL, breadcrumb và link header không `/`.
- Browser: 12 trang ở 1280×900, 320×700 và 390×844, một H1, canonical đúng, không có ảnh lỗi tại thời điểm đo. Đường dẫn sticker magnet → bài so sánh → acrylic magnet đã click thành công; các link banner/bì thư hai chiều và biểu mẫu được kiểm tra trong HTML. Tại trang chủ, phép đếm phần tử vượt viewport nhận cả các phần tử marquee bị cắt; scrollWidth thực tế bằng viewport 320/390, không tạo cuộn ngang. Kiểm tra Chromium với thực thi script tắt cho 7 landing và 3 bài: HTML có nội dung, H1 và canonical.
- `validate-blog.mjs` với spec JSON riêng cho bài magnet: PASS. `pnpm migration:blog-data`, `pnpm migration:search-index`: PASS; chỉ một bản ghi blog thay đổi trong blog data. Search index thay các entry dịch vụ/bài liên quan và loại một bản ghi route trùng URL sau chuẩn hóa canonical: 681 → 680 URL duy nhất, SEO smoke pass. Không sửa pipeline description của change blog metadata riêng.
- `pnpm lint`: PASS, 0 lỗi / 151 cảnh báo hiện có; `pnpm exec tsc --noEmit --incremental false`: PASS. `pnpm build:vinext`: PASS, 703 HTML/data prerender và 714 đường dẫn manifest; kiểm tra HTML build xác nhận hero trang chủ mới. Warnings build gồm chunk size và dynamic import hiện có.
- `openspec validate align-service-claims-and-canonical --strict`: PASS. Production release và smoke sau sửa được ghi ở mục cuối. Không có test gửi đơn hay biểu mẫu thật. Xưởng chưa xác nhận số lượng, quy cách, tiến độ và lắp đặt banner/bì thư; phí và điều kiện khác của dịch vụ dán chưa có xác nhận.
- Kiểm tra script tắt bổ sung cho trang chủ và danh mục bật lửa: mỗi trang có HTML, H1 và canonical.

## Verify cuối

| Chiều kiểm tra | Kết quả |
| --- | --- |
| Completeness | 14/14 task; 4/4 requirement trong hai delta spec có bằng chứng ở data, HTML và hành trình. |
| Correctness | Các scenario trong phạm vi được đối chiếu với nội dung render, policy, source, HTML build và browser như trên. |
| Coherence | Theo design V1, `data.guides`, policy, URL hiện hữu và phương án không cam kết khi thiếu xác nhận. Các yêu cầu nội dung và liên kết trong phạm vi đã được kiểm tra; xem cảnh báo dev runtime bên dưới. |

Phát hiện ngoài phạm vi ban đầu: hai bài hướng dẫn bật lửa cũ còn tham chiếu mốc 24h; đã xử lý trong follow-up bên dưới.

Cảnh báo verify bổ sung: phiên Vinext dev sạch vẫn ghi React hydration mismatch liên quan class MUI trong header/hero và cảnh báo script React. Cảnh báo tái hiện cả trên trang policy không sửa; chưa xác định nguyên nhân, ảnh hưởng production hoặc sửa tại template chung. Không coi browser rendering là hoàn toàn không cảnh báo.

## Vòng update → apply → verify bổ sung: runtime

- Đã xác định sai khác class MUI do SSR dev trộn các module MUI được tối ưu và module nguồn, khiến `MuiButton`/`MuiLink` mất theme default props ở server. Loại `@mui/material` và `@mui/system` khỏi SSR dependency optimization để các component dùng cùng context; các alias thử nghiệm không hiệu quả đã được loại bỏ.
- Cảnh báo script phát sinh từ speculation rules được React render sau mount. Tạo và cleanup script bằng effect của browser; giữ script tĩnh trong HTML SSR. Kiểm tra chuyển từ landing sang blog: luôn một script động, không tích lũy; script tĩnh vẫn có mặt.
- Trang chủ còn hydration mismatch do `next/link` biến các URL neo `#...` thành `/#...` phía client; chuyển sang anchor HTML cùng đích. Ticker/thống kê trang chủ còn claim 99% và giao 24h, đã thay bằng xác nhận model/tiến độ theo đơn.
- Browser dev: 15 tuyến × 1280×900, 320×700, 390×844; 0 lỗi console React, 0 ảnh lỗi tại thời điểm đo, 0 tràn ngang. Các landing/hướng dẫn trong phạm vi có một H1. Trang checkout bật lửa rỗng không có H1; đây là trang giao dịch đối chứng ngoài phạm vi nội dung, không phải lỗi hydration.
- Browser: đi từ landing sticker magnet tới bài so sánh; động còn đúng một script. Đã thêm sản phẩm vào giỏ và mở checkout local, không gửi đơn. Với tracker giả lập, một click CTA liên hệ tạo đúng một `contact_click` cho GA4 và một cho Umami; không suy ra delivery thật.
- `pnpm lint` PASS (0 lỗi, 151 cảnh báo có sẵn), `pnpm exec tsc --noEmit --incremental false` PASS, `pnpm test:unit` PASS, `pnpm regression:safe` PASS (18 fixture mock và 3 nhóm kiểm tra), `pnpm build:vinext` PASS (703 prerender, 714 manifest). HTML build của trang chủ, 2 landing và bài blog giữ canonical/H1/JSON-LD; biến thể URL bật lửa có `/` trả 308.
- Production preview local: trang chủ, 2 landing, policy và blog không có lỗi console; class DOM của các nút khớp props sau hydration, mỗi trang có một script động. HTML ban đầu giữ các JSON-LD Service/Breadcrumb/LocalBusiness/WebSite hoặc BlogPosting tương ứng. Production release được chạy sau đó; xem mục cuối.
- Kết quả verify cuối: 17/17 task, 5/5 yêu cầu trong delta spec có bằng chứng; không còn issue runtime hay nội dung đang mở trong phạm vi change. Hai bài bật lửa ngoài phạm vi ban đầu đã được sửa ở follow-up.

## Follow-up hai bài bật lửa

Theo yêu cầu tiếp theo của chủ dự án, đã xóa mốc 24h ở hai bài `bat-lua-cricket-custom-qua-tang-ca-nhan-hoa` và `cach-chon-thiet-ke-in-bat-lua-cricket`; thay bằng xác nhận báo giá, tiến độ theo từng đơn. Đây là cập nhật bổ sung cho phát hiện ngoài phạm vi được ghi ở các đoạn trước. Chủ dự án chủ động xóa section link dịch vụ skin được thêm tại homepage; giữ nguyên lựa chọn đó, không khôi phục.

Scoped validator PASS sau khi chuẩn hóa dấu ngoặc YAML quanh hai title, không thay giá trị title. Đã chạy migration blog và search; so với trạng thái ngay trước follow-up, mỗi artifact chỉ thay đúng hai record, số record không đổi. Local HTTP HTML và browser desktop, 320×700, 390×844: hai bài trả 200, mỗi bài một H1, canonical đúng, robots index/follow, không ảnh lỗi/tràn ngang tại lúc đo, có nội dung tiến độ và CTA dịch vụ, không còn 24h trong bài.

## Deploy và verify production

- Ngày 11/12/2026 chạy `pnpm release:local` và `pnpm deploy:vinext` thành công. Release manifest ghi source commit `e95bdd3a3d620cc319cff799c71079b2f4745b23`, `dirty: true`, channel `production`; Cloudflare Worker version `8b381419-e87d-4c15-8599-1f21bf730361`. Build tạo 703 HTML/data prerender và 714 manifest paths; regressions, secret scan, Worker graph, manifests, SEO host và Cloudflare dry-run đều pass.
- Smoke production trả 200 cho apex, `www`, `/search`, `/san-pham/lighters`, `/creativa`, `/sitemap.xml` và cả hai bài bật lửa. Search index khi deploy có 680 documents và `sourceCommit` khớp `e95bdd3a3d620cc319cff799c71079b2f4745b23`.
- Browser production cho hai bài bật lửa ở 1280×900, 320×700 và 390×844: mỗi trang có một H1, canonical và robots `index,follow` đúng, không còn mốc 24 giờ, có nội dung báo giá/tiến độ và CTA dịch vụ, không ảnh lỗi hoặc tràn ngang. Trang chủ production vẫn không có section skin mà chủ dự án đã chủ động xóa. Browser ghi nhận không có runtime errors; có warning `[Consent] gtag not available, skipping consent initialization`.
- Sau deployment, local `main` được fast-forward tới `05bff48`, thêm bài hướng dẫn tem dán túi zip; blog data và search index được regenerate thành 131 blog records và 681 search documents. Upstream change này được giữ trong PR base, không thuộc Worker version `8b381419-e87d-4c15-8599-1f21bf730361`; chưa có production deploy mới sau lần fast-forward đó.
