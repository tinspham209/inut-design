# Bằng chứng triển khai — `optimize-seo-intent-and-heading-semantics`

## 1. Baseline trước triển khai (15/12/2026, local Vite dev `http://127.0.0.1:3123`)

| Route | HTTP | Title | Canonical | Description (chars) | Heading outline (HTML ban đầu) |
| --- | --- | --- | --- | --- | --- |
| `/services` | 200 | `Dịch vụ in ấn chuyên nghiệp - INUT Design Đà Nẵng` | `https://inutdesign.com/services` | 98 | `h1` → `h6` (mô tả) → 8× `h3` (card) → footer `h6`/`h5` |
| `/services/sticker` | 200 | `In sticker theo yêu cầu tại Đà Nẵng \| INUT Design` | `https://inutdesign.com/services/sticker` | 141 | `h1` → `h6` (mô tả) → `h2` (`Bạn cần in loại sticker nào?`) → 4× `h3` (card) → `h2` (`Cần báo giá in sticker?`) → footer `h6`/`h5` |
| `/services/an-pham-luu-niem` | 200 | `Ấn phẩm lưu niệm - Dịch vụ -  INUT Design` | `https://inutdesign.com/services/an-pham-luu-niem` | 58 | `h1` → `h6` (mô tả) → 6× `h3` (card) → footer `h6`/`h5` |
| `/blog/sticker-sheet-in-tat-ca-tren-1-to` | 200 | `Sticker Sheet - In Tất Cả Trên 1 Tờ - Giải Pháp Tối Ưu Cho Fan Merch Và Thương Hiệu - Blog - INUT Design` | `https://inutdesign.com/blog/sticker-sheet-in-tat-ca-tren-1-to` | 332 | `h1` → `h2#sticker-sheet---in-tất-cả-trên-1-tờ-sáng-tạo-không-giới-hạn` → `h3` → `h4` → `h2#dịch-vụ-in-sticker-sheet-tại-đà-nẵng` → footer `h6`/`h5` |
| `/services/sticker/sticker-magnet` | 200 | `In Sticker Magnet Nam Châm Dẻo theo yêu cầu tại Đà Nẵng - Hít Chắc, Không Keo \| INUT Design` | `https://inutdesign.com/services/sticker/sticker-magnet` | 142 | `h1` → `h2`/`h3` (Template V1) → `h2` (`Hướng dẫn chọn đúng quy cách`, chỉ 1 link bài so sánh) → footer `h6`/`h5` |
| `/services/an-pham-luu-niem/acrylic-magnet` | 200 | `Làm Acrylic Magnet Theo Yêu Cầu Tại Đà Nẵng \| INUT Design` | `https://inutdesign.com/services/an-pham-luu-niem/acrylic-magnet` | 161 | `h1` → `h2`/`h3` (Template V1) → `h2` (`Hướng dẫn chọn đúng quy cách`, 6 link bài) → footer `h6`/`h5` |
| `/san-pham/lighters` | 200 | `Bật Lửa Custom Đà Nẵng — In Theo Yêu Cầu \| INUT Design` | `https://inutdesign.com/san-pham/lighters` | 127 | `h1` (`Bật lửa ()`) → các `h6` card sản phẩm → footer `h6`/`h5` (chưa có đoạn dẫn 3 lựa chọn dưới `h1`) |
| `/blog/acrylic-magnet-la-gi-nam-cham-mica-luu-niem` | 200 | `Acrylic Magnet Là Gì? Nam Châm Mica Cá Nhân Hóa Làm Quà Lưu Niệm - Blog - INUT Design` | `https://inutdesign.com/blog/acrylic-magnet-la-gi-nam-cham-mica-luu-niem` | 353 | `h1` → `h2` → `h3` → `h4` → footer `h6`/`h5` |
| `/san-pham` (đối chứng) | 200 | `Sản phẩm độc bản - INUT Design` | `https://inutdesign.com/san-pham` | 109 | `h1` → `h6` → 5× `h3` (card) → footer `h6`/`h5` |
| `/` (đối chứng) | 200 | `INUT Design — In Sticker, Bật lửa, Skin Laptop Tại Đà Nẵng` | `https://inutdesign.com/` | 135 | `h1` → `h2`/`h3` → footer `h6`/`h5` |

## 2. Danh sách bài blog ưu tiên trong 5 cụm (`magnet`, `sticker-sheet`, `bat-lua`, `banner`, `bi-thu`)

Kiểm tra `data/blog-posts.json` (135 bài): có 25 bài thuộc 5 cụm (magnet: 13, sticker-sheet: 5, bat-lua: 2, banner: 4, bi-thu: 1). Trước khi sửa, tất cả 25 bài dùng excerpt làm `description` và đều có độ dài > 160 ký tự (199–353 ký tự).

Đối chiếu bằng chứng URL từ 2 báo cáo PDF ngày 11/12/2026 (`openspec/idea/inut-keyword-research.pdf`, `openspec/idea/inut-SEO-audit.pdf`) — OpenSEO connector không khả dụng trong phiên này (0 credit / not used):

| STT | URL | Cụm | Kỳ đo & nguồn bằng chứng | Lý do chọn & mô tả đã áp dụng |
| --- | --- | --- | --- | --- |
| 1 | `/blog/sticker-sheet-in-tat-ca-tren-1-to` | `sticker-sheet` | GSC kỳ 11/11–08/12/2026 (`inut-keyword-research.pdf`): 22 lượt hiển thị / 0 nhấp / vị trí TB 6,3 cho `"sticker sheet là gì"`; 16 lượt hiển thị / 0 nhấp / vị trí TB 10,6 cho `"sticker sheet"`. | Có bằng chứng GSC cấp URL trực tiếp; description cũ 332 ký tự. Mô tả mới: 139 ký tự văn bản thuần. |
| 2 | `/blog/acrylic-magnet-la-gi-nam-cham-mica-luu-niem` | `magnet` | Crawl SEO Audit 10/12/2026 trong báo cáo 11/12/2026 (`inut-SEO-audit.pdf`). | Báo cáo audit nêu đích danh URL bài viết có mô tả vượt ngưỡng công cụ (357 ký tự khi crawl, 353 ký tự sau làm sạch Markdown) và kèm gợi ý rút gọn mô tả riêng. Mô tả mới: 134 ký tự văn bản thuần. |

**Số bài xác minh được & phần dữ liệu còn thiếu:**
- Tổng số bài đủ bằng chứng URL trong phạm vi hiện tại: **2 bài** (ít hơn mục tiêu 10–15 bài theo quy tắc ở `proposal.md` và `design.md`).
- **Phần còn thiếu:** 23 bài còn lại trong 5 cụm (`magnet`: 12 bài khác, `sticker-sheet`: 4 bài khác, `bat-lua`: 2 bài, `banner`: 4 bài, `bi-thu`: 1 bài) không có dữ liệu lượt hiển thị/nhấp GSC theo từng URL bài viết trong hai báo cáo PDF (báo cáo từ khóa chỉ ghi nhận URL landing dịch vụ/danh mục cho các cụm magnet, bật lửa, banner, bì thư) và chưa có kết nối GSC/OpenSEO trong môi trường thực thi hiện tại. Không tự ý sửa hàng loạt 23 bài thiếu bằng chứng URL.

## 3. Kết quả triển khai & kiểm chứng sau sửa (15/12/2026)

### 3.1 HTML prerender (`dist/server/prerendered-routes`) & SSR (`/san-pham/lighters`)
- **Footer (`components/common/footer.tsx`):** `footerHeadings: []` trên tất cả các route đã kiểm tra (`/`, `/services`, `/services/sticker`, `/services/an-pham-luu-niem`, `/services/ca-nhan-hoa`, `/san-pham`, `/san-pham/lighters`, `/services/sticker/sticker-magnet`, `/services/an-pham-luu-niem/acrylic-magnet`, `/blog/sticker-sheet-in-tat-ca-tren-1-to`, `/blog/acrylic-magnet-la-gi-nam-cham-mica-luu-niem`, `/blog/chuan-bi-file-in-va-quy-trinh-duyet-in-tai-inut-design`).
- **Danh mục dịch vụ (`ServiceCard.tsx`, `pages/services/index.tsx`, `pages/services/[...slug].tsx`):**
  - `/services`: `h1` → 8× `h2` (card).
  - `/services/an-pham-luu-niem`: `h1` → 6× `h2` (card).
  - `/services/ca-nhan-hoa`: `h1` → 4× `h2` (card).
  - `/services/sticker`: `h1` → `h2` (`Bạn cần in loại sticker nào?`) → 4× `h3` (card) → `h2` (`Cần báo giá in sticker?`).
  - `/san-pham` (đối chứng): giữ nguyên `h3` cho 5 card.
- **Intent & liên kết:**
  - `/services/sticker/sticker-magnet`: HTML ban đầu chứa hướng dẫn mục đích sử dụng, chuẩn bị file (`AI`, `EPS`, `PDF`, `PNG` nền trong `>= 300 DPI`) và đường cắt (`cutline`), phân biệt nam châm dẻo với mica, CTA `/contact/form?from=sticker-magnet`, link bài so sánh `/blog/sticker-magnet-hay-acrylic-magnet`, link hướng dẫn chuẩn bị file `/blog/chuan-bi-file-in-va-quy-trinh-duyet-in-tai-inut-design`, và link trực tiếp `/services/an-pham-luu-niem/acrylic-magnet`.
  - `/blog/sticker-sheet-in-tat-ca-tren-1-to`: phần mở đầu định nghĩa trực tiếp sticker sheet (nhiều hình trên một tờ đế, cắt kisscut bóc từng miếng) và phân biệt với die-cut cắt rời; giữ nguyên anchor `#sticker-sheet---in-tất-cả-trên-1-tờ-sáng-tạo-không-giới-hạn`; CTA trỏ tới `/services/sticker/sticker-sheet`; canonical `https://inutdesign.com/blog/sticker-sheet-in-tat-ca-tren-1-to`.
  - `/san-pham/lighters`: giữ nguyên `LightersPageHeader.tsx` gọn (không thêm đoạn dẫn dài dưới `h1`); hai card đầu trong lưới (`LighterCardBuilder` → `/builder/lighters` và `LighterCardCustomize` → `/services/ca-nhan-hoa/skin-bat-lua-customize`), lưới mẫu sẵn và hành vi tracking hiện tại được giữ nguyên.
- **Metadata blog:**
  - `pages/blog/[slug].tsx`: giữ nguyên hậu tố ` + " - Blog - INUT Design"` trên `title`, `og:title`, `twitter:title` cho cả bài sửa lẫn bài đối chứng (`/blog/chuan-bi-file-in-va-quy-trinh-duyet-in-tai-inut-design`). `BlogPosting.headline`, breadcrumb, `H1` giữ tiêu đề gốc; `canonical` và `BlogPosting.mainEntityOfPage` giữ nguyên URL bài.
  - Mô tả bài ưu tiên: `/blog/sticker-sheet-in-tat-ca-tren-1-to` (139 ký tự) và `/blog/acrylic-magnet-la-gi-nam-cham-mica-luu-niem` (134 ký tự) khớp đồng nhất giữa `meta[name="description"]`, `og:description`, `twitter:description` và `BlogPosting.description`.
- **Khả năng đọc khi tắt JavaScript:**
  - Kiểm tra HTML prerender (loại bỏ `<script>`/`<style>`): `/services` (2.666 ký tự), `/services/sticker` (2.771 ký tự), `/services/an-pham-luu-niem` (2.278 ký tự), `/services/sticker/sticker-magnet` (6.024 ký tự), `/blog/sticker-sheet-in-tat-ca-tren-1-to` (6.507 ký tự), `/blog/acrylic-magnet-la-gi-nam-cham-mica-luu-niem` (6.227 ký tự), cùng SSR `/san-pham/lighters` đều có `1` H1, canonical hợp lệ và toàn bộ nội dung chính đọc được không cần JS.

### 3.2 Artifact sinh tự động & bộ kiểm tra
- `validate-blog.mjs --spec`: đối chiếu baseline trước/sau cho 2 bài sửa không phát sinh lỗi mới (vẫn chỉ còn các cảnh báo hợp đồng bài cũ như `quote title YAML` của bản gốc). `gray-matter` parse hợp lệ cả 2 bài.
- `pnpm migration:blog-data`: 135 records (`data/blog-posts.json`). So từng record theo `slug` với `HEAD`: chỉ đổi đúng 2 bài (`sticker-sheet-in-tat-ca-tren-1-to` đổi `excerpt`/`description`/`htmlContent`; `acrylic-magnet-la-gi-nam-cham-mica-luu-niem` đổi `description`).
- `pnpm migration:search-index`: 684 documents (`public/search-index.json`). So từng document theo `url` với `HEAD`: chỉ đổi đúng 2 tài liệu nội dung (`/blog/sticker-sheet-in-tat-ca-tren-1-to` và `/services/sticker/sticker-magnet`) ngoài các trường provenance (`generatedAt`, `sourceCommit`, `version`, `documentsHash`).
- `node --test scripts/tests/blog-description.test.mjs`: **PASS 4/4** (sau khi cập nhật fixture bài fallback `> 160` ký tự sang `tai-sao-chon-inut-design-cho-nhu-cau-in-an-da-nang` và giữ assertion kiểm tra mô tả 134 ký tự cho `acrylic-magnet-la-gi-nam-cham-mica-luu-niem`).
- `pnpm test:unit`: **PASS** (toàn bộ 4 file test đơn vị).
- `pnpm lint`: **PASS** (0 errors, 150 warnings hiện có).
- `pnpm exec tsc --noEmit`: **PASS**.
- `pnpm regression:safe`: **PASS** (18 fixtures, 3 pure checks).
- `pnpm build:vinext`: **PASS** (709 HTML/data prerender, 720 static manifest paths, 710 sitemap URLs, SEO smoke tests pass).
- `agent-browser` (`320×700`, `390×844`, `1280×900`) trên 10 route (`/`, `/services`, `/services/sticker`, `/services/an-pham-luu-niem`, `/services/sticker/sticker-magnet`, `/services/an-pham-luu-niem/acrylic-magnet`, `/san-pham/lighters`, `/san-pham`, `/blog/sticker-sheet-in-tat-ca-tren-1-to`, `/blog/acrylic-magnet-la-gi-nam-cham-mica-luu-niem`):
  - 0 lỗi console/hydration, 0 ảnh lỗi (`brokenImgs: 0`), `h1s: 1`, `footerHeadings: 0`, `scrollOverflow: false`, `nonTableOverflow: 0` trên toàn bộ route sửa (trên `/` đối chứng có phần tử marquee trong container cắt `overflow: hidden` nhưng `scrollWidth` không tràn viewport).
  - Kiểm tra click điều hướng: từ Sticker Magnet sang Acrylic Magnet, kiểm anchor cũ của bài Sticker Sheet và click CTA sang `/services/sticker/sticker-sheet`, kiểm tra `LightersPageHeader` gọn không có link dư trong `#title` và hai card đầu trong `#lighterTitle` trỏ đúng `/builder/lighters` cùng `/services/ca-nhan-hoa/skin-bat-lua-customize`.

### 3.3 Deploy & verify production (15/12/2026)
- **Release & deploy (`pnpm release:local && pnpm deploy:vinext`):**
  - `commitSha`: `ffa4e037d5cc7921b47bcf88097749d031b7fe52` (`dirty: true`, `channel: "production"`, ghi nhận tại `artifacts/migration/release/release-manifest.json` lúc `2026-12-15T07:46:42.865Z`).
  - Toàn bộ gate của `release:local` (frozen install, lint, `tsc`, `build:vinext`, `regression:safe`, check secrets/Worker graph/manifests/SEO host, dry-run) và `deploy:vinext` đều **PASS** (`839` assets, `5517.93 KiB` / `1437.83 KiB` gzip).
  - Cloudflare Worker `inutdesign-web` (`https://inutdesign-web.inutdesign.workers.dev` / custom domain `https://inutdesign.com`): `Current Version ID: 45264b73-cecc-4549-bb6b-994d834b59c1`. Không có cảnh báo quota/CPU/plan từ Cloudflare trong quá trình deploy.
- **Smoke production hosts (`2026-12-15T07:48Z`):**
  - `https://inutdesign.com/` (`200`), `https://www.inutdesign.com/` (`200`), `https://inutdesign.com/search` (`200`), `https://inutdesign.com/san-pham/lighters` (`200`), `https://inutdesign.com/skin` (`200`), `https://inutdesign.com/sitemap.xml` (`200`).
  - `https://inutdesign.com/creativa` → `301 https://inutdesign.com/skin`; `https://inutdesign.com/creatiave` → `301 https://inutdesign.com/skin`.
  - `https://inutdesign.com/search-index.json`: `sourceCommit` khớp `ffa4e037d5cc7921b47bcf88097749d031b7fe52`, `documentCount: 684`.
- **Live HTML & mobile browser (`agent-browser`, `320×700` và `390×844` lúc `2026-12-15T07:49Z`):**
  - Đã kiểm tra trực tiếp `/services`, `/services/sticker`, `/services/an-pham-luu-niem`, `/services/sticker/sticker-magnet`, `/blog/sticker-sheet-in-tat-ca-tren-1-to`, `/blog/acrylic-magnet-la-gi-nam-cham-mica-luu-niem`, `/san-pham/lighters` (và HTML đối chứng `/san-pham`): tất cả `200`, `robots: index,follow`, `canonical` tự trỏ khớp URL, `h1s: 1`, `footerHeadings: 0`, `brokenImgsCount: 0`, `scrollOverflow: false`, `nonTableOverflow: 0`, `0` lỗi console.
  - Xác nhận trực tiếp trên production: heading danh mục dịch vụ đúng cấp (`h1 → h2` hoặc `h1 → h2 → h3` ở sticker hub), `/san-pham` giữ `h3`, Sticker Magnet có link `/services/an-pham-luu-niem/acrylic-magnet` và hướng dẫn `cutline`, bài Sticker Sheet giữ anchor cũ và CTA `/services/sticker/sticker-sheet`, hai bài blog ưu tiên giữ hậu tố `" - Blog - INUT Design"` và mô tả `139` / `134` ký tự, `/san-pham/lighters` giữ header gọn không có đoạn dẫn dài.
- **Lưu ý còn lại:** Chưa xác nhận Google indexation cho các chỉnh sửa mới (cần theo dõi trong GSC sau khi Google recrawl; gửi lại sitemap nếu cần). Toàn bộ chỉnh sửa hiện ở worktree local chưa commit lên Git (`dirty: true`).
