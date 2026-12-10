# Blog batch contract

For direct or OpenSpec-driven creation, updates, and SEO/metadata work, read
[OpenSEO free-only evidence policy](openseo-free-only.md) before researching.
Use relevant first-party data if accessible; do not block scoped edits on missing
analytics. The batch input below is optional for a specific existing-post edit.

Accept `Tên sản phẩm | số bài | URL đích` (one group per line); positive integer
counts, optional keyword/audience/date/angles. Full canonical site URLs or root
relative routes are accepted. Resolve against actual page source/product data
and `components/common/header/routes.ts`, including redirects. If mapping is
unambiguous report the correction; otherwise stop that group and report the
conflict. Never silently map Pin to an unrelated page. Inspect existing posts
for duplicate slugs, near-duplicate titles/intents and cannibalization.

Use distinct informational, comparison, preparation or application intents, not
repeated landing-page copy. Ground materials, processes, usage and order details
in product sources (`data/product-pages/*.tsx`, `utils/seo-constants.ts`); don't
transfer facts from similar products. Unknown MOQ, pricing and timing have no
defaults. Do not write internal meta statements such as “dữ liệu sản phẩm không
xác nhận ...” in customer prose; list gaps in the delivery report and invite
customers to send their requirements instead.

## Grounded policies, live routes & Pillar hubs

- **Approved public policies (do not contradict or soften cutoffs):**
  - `/policies-terms/chinh-sach-duyet-in-va-san-xuat`: INUT prints only after
    customer approval (design, text, size, qty, material, color, finishing);
    color similarity ~`90–95%` (not exact screen match; physical proof advised
    for strict color needs); inspect and report with photo/video within
    **`03 ngày`** of receipt (**no claims accepted after 03 days**, except as
    required by law).
  - `/policies-terms/chinh-sach-bao-hanh-doi-tra`: **`07 ngày`** from delivery
    for **one-time exchange only (no cash refund)** on unused items with
    print/cut/spec defects or missing items.
- **Banned unverified claims:** Never invent VND prices, fake discounts/combos,
  fabricated testimonials, rigid minute/same-day promises (`15 phút`,
  `30–60 phút`, `lấy ngay`, `giao miễn phí trong ngày`), `"bật lửa Zippo"`
  (INUT sells Cricket custom lighters), CPU/GPU cooling claims, or claiming AI
  background removal is enabled on `/builder/keychain` (production flag
  `NEXT_PUBLIC_KEYCHAIN_BACKGROUND_REMOVAL_ENABLED` is `"false"` — only solid
  white/black die-cut removal runs locally).
- **Canonical live routes vs retired/wrong routes:**
  - Skin MacBook: `/creativa/skin-laptop` (or `/creativa`). Do NOT point MacBook
    body skins to `/macnut` (which is keyboard-key skin `/san-pham/skin-nut-phim`).
  - Voucher: `/services/an-pham-tiep-thi/voucher-ve-moi-su-kien-the-tich-diem-to-roi`
    (NOT `/services/an-pham-su-kien/...`).
  - 3D Builder: `/builder`, `/builder/keychain`, `/builder/lighters` (plural `s`).
  - About / legal: `/about-us` (live) and `/policies-terms/thong-tin-doanh-nghiep`.
  - Forbidden links: `/products` (301 redirect), `/services/sticker/sticker-kisscut`
    (hidden from active catalog), and the retired 404 Cloudinary `author_image_url`.
- **Core Pillar/Hub posts (cross-link instead of repeating boilerplate):**
  - File prep & print approval: `/blog/chuan-bi-file-in-va-quy-trinh-duyet-in-tai-inut-design`
  - 4 Sticker materials comparison: `/blog/so-sanh-4-chat-lieu-sticker-theo-be-mat-dan`
  - Small-quantity & rush event guide: `/blog/huong-dan-dat-in-so-luong-it-va-don-su-kien-gap`

## File contract

- New file: `blog/YYYY-MM-DD-slug.md`; URL-safe unique kebab-case slug.
- YAML `slug`, quoted `title` (especially colons), nonempty `tags` array, quoted
  ISO `date`; task date unless explicit override. Include `author`,
  `author_title`, `author_url`, and
  `author_image_url: https://inutdesign.com/branding/pwa-icon-192.avif`.
- Useful opening excerpt, then exactly one `<!-- truncate-->****` marker.
- Structured headings, valid Markdown/internal/image links and current footer.
  Do not rename existing posts without redirect handling.
- One contextual inline CTA in prose linking the target route, then a blank line
  and exactly ONE visible URL bullet: `- [https://inutdesign.com{route}]({route})`.
  No duplicated visible-URL bullets, including when updating an authorized post.
- Preserve author/contact details only if current sources support them;
  verify before using template values as business facts.
- After writing/updating posts, always run `pnpm migration:blog-data &&
  pnpm migration:search-index` so `data/blog-posts.json` and
  `public/search-index.json` include the new posts.

## Scoped validation

The read-only `scripts/validate-blog.mjs` takes `--spec` pointing to JSON:
`{ "root": "/absolute/repo", "existingDir": "/absolute/repo/blog",
"groups": [{ "product": "Sticker Magnet", "count": 2,
"route": "/services/sticker/sticker-magnet", "date": "2026-10-08",
"files": ["/absolute/output/2026-10-08-example-one.md",
"/absolute/output/2026-10-08-example-two.md"] }] }`.

The date is explicit in this validation spec, even when defaulted in the input.
Use selected output paths; sandbox paths are allowed for tests. It checks
metadata, filename/date/slug, duplicate existing/batch slugs and titles, group
count, route existence (including active service category routes), retired
Cloudinary avatar / forbidden link detection, exact visible URL/CTA spacing,
excerpt, footer and remark parse. It cannot prove factual accuracy, originality
or rendered UI: review those separately and verify mobile `320x700` / `390x844`
in a real browser.
