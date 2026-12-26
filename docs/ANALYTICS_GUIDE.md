# 📊 Inut Design Analytics Guide

A single, comprehensive reference for Google Analytics 4 (GA4), Google Tag Manager (GTM), and Umami.js setup, architecture, implementation, and troubleshooting for the Inut Design e-commerce platform.

## Keychain Builder verification

Keychain tracking is deliberately allow-listed and query-free. Local checks prove
helper and wrapper behavior only; they do not prove hosted GA4/GTM, Umami or
production Cloudflare configuration.

Run the focused checks:

```sh
rtk proxy node --test --import ./scripts/register-typescript-loader.mjs ./scripts/tests/keychain-privacy.test.mjs
```

For a browser release check, open `/builder/keychain?design=<synthetic-uuid>`
with DevTools Network capture enabled, then trigger one shape selection, one
acrylic change, and one export action. Inspect GA4 collect requests, GTM data
layer requests and Umami requests. Confirm each
action appears no more than once per configured provider and that page location,
referrer, event parameters, image contents, request ID, design ID, and Sanity
asset URL are absent. Repeat on initial load and after SPA navigation.

Repeat with GA4/GTM and Umami disabled in the test environment: the page and
actions must continue to work without a tracker global. Confirm no analytics
request is sent. For public asset access, upload only a synthetic image in a
non-production dataset, copy the returned CDN URL, and run
`curl -I '<asset-url>'` without cookies or authorization headers; record the
HTTP status and confirm the same URL renders in a clean browser profile. Do not
paste the URL, query, or image data into analytics evidence.

Umami's `NEXT_PUBLIC_ENABLE_UMAMI`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID`, and
`NEXT_PUBLIC_UMAMI_HOST_URL` are public build-time configuration: set them in
`.env`/`.env.local` or the build environment and rebuild before deployment.
`.dev.vars` configures local Worker bindings and does not by itself populate
the browser build. When enabled, confirm the script and `/api/send` requests
in the browser and confirm the visit in the Umami dashboard. Vercel Analytics
is no longer deployed.

## Builder promotion events

The homepage Hero and Builder cards use two promotion events through the
existing GA4/GTM and Umami wrappers:

| Event | Trigger | `builder_id` | `placement` | `action` |
| --- | --- | --- | --- | --- |
| `builder_promotion_view` | A card is at least 50% visible | `keychain` or `lighter` | `home_feature` or `builder_index` | `view` |
| `builder_promotion_click` | A Builder card is activated | `keychain` or `lighter` | `home_feature` or `builder_index` | `click` |
| `builder_promotion_click` | The Hero “Tự thiết kế ngay” link is activated | `overview` | `home_hero` | `click` |

The event payload is rebuilt from the fixed `builder_id`, `placement`, and
`action` allow-list. It excludes titles, image URLs, query/share data, uploaded
designs, customer/device identifiers, and commerce fields. Click tracking runs
from the link handler and does not cancel navigation. Each visible card is
measured once per mounted promotion placement; returning to a route that remounts
the placement begins a new impression lifecycle. Each activation calls each
available provider once. If `IntersectionObserver` is unavailable, impressions
are not measured; links and cards still work normally. Missing providers are skipped, and provider exceptions
are reported with a generic console message without being forwarded to analytics
or interrupting navigation.

For local browser verification, replace `window.gtag` and `window.umami.track`
with call-recording functions before activating the links. Count only the
promotion event names; the app's page-view and engagement instrumentation has
separate event names and ownership. Local mocks prove dispatch shape and counts,
not hosted GA4/GTM or Umami delivery.

---

## Quote request diagnostics

Scope: `/contact/form` only (not the INUT Skin checkout or other forms).
The existing `form_submit` success conversion remains unchanged:
GA4 `form_type=quote_request`, `product_name`; Umami
`formType=quote_request`, `productName`.

| Event | When | Additional dimensions |
| --- | --- | --- |
| `form_start` | First actual field change or submission attempt per form journey; a new request after success starts a new journey | Product enum when already selected |
| `form_validation_error` | One event per known invalid field for a blocked submission (React Hook Form or native form validation), or the small-lighter manual-confirmation guard | `field`, `error_category` |
| `form_submit_error` | Actual rejected quote API call, not canceled dialog/validation or analytics failure | `error_category` |

All diagnostics send the constant quote form type and only allowlisted product
enums (GA4 `form_type` / `product_name`; Umami `formType` /
`productName`). Product selection may be unknown at start; do not interpret
missing product context as a particular product. Field labels are coarse names,
not entered values: contact_identity, contact_phone, contact_email, product,
product_detail, quantity, contact_channel, contact_channel_detail, design_status,
urgent_date, manual_lighter_confirmation. Error categories are required,
invalid_format, invalid_range, confirmation_required or other for validation,
network_or_transport or request_failed for rejected API calls. No input values,
error messages, identifiers, note query or raw referrer are included. The
diagnostic wrapper suppresses explicitly denied analytics consent and isolates
collector exceptions. Start acceptance is tracked per provider, so a late-loaded
collector can receive its own start on a subsequent genuine interaction or
submission attempt without duplicating the other provider. It uses the original
allowlisted product context, retries throwing starts at most three times per
provider per journey, and emits new diagnostics only to providers whose start
invocation returned without throwing. This is local dispatch acceptance, not
confirmation of hosted delivery. A repeated invalid submit counts as a separate attempt;
several invalid fields can yield several events, so use unique sessions/visitors
for funnel conversion, not validation event totals.

Local verification:
`node --import ./scripts/register-typescript-loader.mjs --test scripts/tests/quote-form-analytics.test.mjs`.
Use mocked collectors and a mock quote API for browser QA; never send a real
quote. Before release, confirm GA4 Enhanced Measurement's automatic form
interactions and GTM container tags are not also sending `form_start` or
`form_submit` for this route. Repository dispatch deduplication cannot disable
remote provider settings; no GA4, GTM or Umami configuration is changed here.

## 🚀 Quick Start

1. **Update Environment Variables**
   - Use `.env.example` as the variable-name template
   - Set your GA4 Measurement ID (`NEXT_PUBLIC_GA_MEASUREMENT_ID`)
   - Set your GTM Container ID (`NEXT_PUBLIC_GTM_ID`)
   - Set your Umami Website ID (`NEXT_PUBLIC_UMAMI_WEBSITE_ID`)
   - Enable/Disable Umami (`NEXT_PUBLIC_ENABLE_UMAMI=true`)

2. **Build & Deploy (local-only production flow)**
   ```bash
   pnpm release:local
   pnpm deploy:vinext
   ```
   `pnpm release:local` runs the single-pass Vinext production release gate and prebuilt `--dry-run`, and `pnpm deploy:vinext` deploys the verified prebuilt `.cloudflare/` bundle without a preview channel.

3. **Verify Tracking**
   - **GA4/GTM**: Visit your site, open Chrome DevTools → Network tab → filter by `collect`.
   - **Umami**: Open DevTools → Network tab → filter by `send`.
   - **Console**: In development, look for `[GA Debug]` and `[Umami Debug]` logs.

4. **Mark Conversions**
   - In GA4: Mark `order_button_click`, `contact_click`, `form_submit`, `purchase` as conversions.
   - In Umami: Events are automatically available for filtering and reporting.

---

## 🏗️ Analytics Architecture

- **Single source of truth:** All tracking is handled via `utils/analytics.ts` which wraps both GA4 (via `gtag`) and Umami (via `umamiAnalytics.ts`).
- **Event flow:**
  - User action (click, view, submit)
  - React handler calls tracking function (e.g., `trackAddToCart`)
  - Tracking function sends event to:
    - **GA4/GTM** via `window.gtag`/`window.dataLayer`
    - **Umami** via `window.umami.track`
- **Tracked events:**
  - **E-commerce**: `view_item`, `select_item`, `add_to_cart`, `remove_from_cart`, `begin_checkout`, `purchase`
  - **Conversion**: `order_button_click`, `contact_click`, `phone_click`, `zalo_click`, `form_submit`, `social_click`, `cta_click`
  - **Engagement**: `page_view`, `search`, `outbound_click`, `download`, `video_engagement`, `time_on_page`, `scroll_depth`, `cart_view`
  - **Content**: `service_click`, `blog_post_click`, `blog_post_view`
  - **Policy**: `print_approval_policy_view`

---

## 💻 How to Implement Analytics for New Functions

- **Import the relevant function from `@/utils/analytics`** (which exports from `utils/index.ts`)
- **Call the function at the source of user action** (onClick, onSubmit, useEffect, etc.)
- **Include meaningful context** (product name, category, value, etc.)

### Examples

#### Product Card Click
```tsx
import { trackSelectProduct } from "@/utils";
<ProductCard onClick={() => trackSelectProduct({ id: product._id, name: product.name, category: "Laptop Skin" }, "Homepage List")} />
```

#### Product Detail View
```tsx
import { trackViewProduct } from "@/utils";
useEffect(() => {
  trackViewProduct({ id: product._id, name: product.name, category: "Laptop Skin", brand: "INUT Design", price: product.price });
}, [product]);
```

#### Add to Cart
```tsx
import { trackAddToCart } from "@/utils";
<Button onClick={() => { 
  trackAddToCart({ id: product._id, name: product.name, category: "Laptop Skin", price: unitPrice, quantity: qty }); 
  /* ...add to cart logic... */ 
}}>Thêm vào giỏ</Button>
```

#### Service Navigation
```tsx
import { trackEvent } from "@/utils";
<ServiceCard onClick={() => trackEvent("service_click", { service_title: title, service_path: href })} />
```

#### Blog Interaction
```tsx
import { trackEvent } from "@/utils";
// View post
trackEvent("blog_post_view", { post_title: post.title, post_slug: post.slug });
// Click post in list
trackEvent("blog_post_click", { post_title: post.title, post_slug: post.slug });
```

#### Custom Event
```tsx
import { trackEvent } from "@/utils";
trackEvent("custom_event_name", { category: "engagement", label: "button_label", value: 1 });
```

#### Print Approval Policy

`/policies-terms/chinh-sach-duyet-in-va-san-xuat` emits `print_approval_policy_view` once per page mount through both `trackEvent` (GA4) and `trackUmamiEvent` (Umami). GA4 receives `category`, `label`, `page_path`, and `page_title`; Umami receives `pagePath`. The existing app-level lifecycle handles general page views.

The policy index card reuses `policies_terms_card_click` in both trackers with the new route and title.

#### See `/docs/ANALYTICS_QUICK_REFERENCE.md` for more code patterns (now merged here).

---

## 🔔 Reminders & Best Practices

- **Track at the source of user action** (not after API success)
- **Use specific, meaningful event names**
- **Always include product/context info**
- **Test in development** (look for `[GA Debug]` in console)
- **Avoid duplicate events** (track once per action)
- **Check GTM ID format** (`GTM-XXXXXXX`)
- **Verify events in GA4 Realtime and Tag Assistant**
- **Currency tracked is VND**
- **Consider GDPR if serving EU users**

---

## 🐛 Troubleshooting

- **No events in GA4?**
  - Check `.env.local` for correct IDs
  - GTM ID must start with `GTM-`
  - Build and deploy again
  - Check browser console for errors
  - Use Tag Assistant extension
- **Duplicate events?**
  - Old gtag scripts must be removed (already fixed)
- **GTM not loading?**
  - Container must be published
  - ID must match GTM dashboard
- **Events not firing?**
  - Check for `[GA Debug]` messages
  - Check network requests to `google-analytics.com/g/collect`

---

## 📈 What You Can Track

- Product views, clicks, add-to-cart, checkout, purchases
- Conversion funnel (view → click → order)
- Contact clicks, form submissions, Messenger/phone/social engagement
- Traffic sources, campaign effectiveness
- User journey, drop-off points, time on page
- Custom events for any new feature

---

## 📚 Documentation Index (Merged)

- **Quick Start** (this section)
- **Architecture** (see above)
- **Implementation Patterns** (see above)
- **Reminders & Troubleshooting** (see above)
- **What You Can Track** (see above)

---

## ✨ Success Criteria

- All events tracked in GA4
- Conversions marked in GA4
- No console errors
- Real-time events visible
- Week 1 data looks reasonable
- Actionable insights for marketing and product decisions

---

**For further help, see this file or ask your friendly Copilot!**

## INUT Creativa: isolated commerce measurement

Firefox payment-control correction uses inline RHF Autocomplete without changing
`add_payment_info` enum/action ownership or inventing default-selection events.
Telegram token/recipient diagnosis is operational, not analytics: never capture
bot tokens/chat IDs/message text or infer delivery from readiness. Current
existing-order retry was explicitly declined; no new Sanity analytics writes.

Transient toast refinement: copy ID/link/memo outcomes still emit exactly one
`order_reference_copy` per enabled provider/action with target/outcome only,
never copied values in toast or telemetry. Add-success moves to a toast without
another `add_to_cart`; its preserved `Xem giỏ` CTA emits `cta_click` with
`cta_name=view_cart`, `surface=product_toast`. No event name/destination added.

Latest confirmed transfer policy: saved name + phone is deliberately visible in
eligible direct/shared/reloaded tracking instructions. It is still **never**
measurement context: copy emits only target/outcome, not content. Do not put memo
in URL/logs/localStorage/sessionStorage or send a raw customer object. The former
buyer-only RAM context/version/ID fallback is removed by owner approval.

Creativa uses `utils/creativa/analytics.ts` with the existing guarded GA4 and
Umami primitives. Do not additionally call the legacy combined ecommerce helpers
for the same Creativa action. Keep changes on `feat/creativa`; this feature's
workflow does not authorize a push or merge to `main`.

For INUT Skin, common context is `storefront=skin`, `currency=VND`, the journey surface and
public catalog identifiers. Model/coverage identifiers belong to skin items.
GA4 discovery/cart events include `items`; Umami receives bounded scalar context.
`view_item` maps to Umami `product_view`, and `select_item` to `product_click`.
For a single configured item, Umami retains known model/coverage identifiers,
quantity, variant and unit price; GA4 receives an explicit public item projection
rather than arbitrary extra properties. Unknown prices remain omitted. A product
view includes its known initial coverage but no fabricated model choice.

| Event | Producer and trigger | Safe context |
| --- | --- | --- |
| `page_view` | Creativa app route lifecycle for GA4; automatic Umami lifecycle only | Sanitized path/location/referrer, generic tracking title |
| `view_item_list`, `select_item` | Initial cached/new batch presentation / card click; unchanged refreshes and cancelled debounces deduplicated | Public design/list identities, zero-based shown positions, count and price basis; bounded scalar positions for Umami |
| `search`, `catalog_pagination`, `catalog_load_error` | Completed user query / additional batch / failed request | `search_context=catalog`, query length and result counts, phase; no raw search |
| `catalog_layout_change` | User switches one/two columns | Previous/current column count |
| `view_item`, `gallery_interaction`, `product_option_change` | Product lifecycle / user gallery or selector action | Design, model/coverage, image position; no autoplay/default action |
| `quantity_change`, `add_to_cart`, `add_to_cart_error` | Committed quantity / successful addition / rejected attempt | Configured public item, delta/value or safe reason |
| `cart_view`, `remove_from_cart`, `cart_revalidation` | One hydrated cart lifecycle including empty/invalid/failed quote / removal / changed quote | Counts, current-quote merchandise value; unavailable money omitted with explicit price basis |
| `begin_checkout` | One nonempty checkout lifecycle; failed quote or exit while quote is pending still counts | Current-quote items/merchandise total when available; otherwise unavailable basis with amount/item prices omitted |
| `add_shipping_info`, `add_payment_info` | Current quote rule/fee signature changes / explicit method selection or unchanged default committed at valid submit | Rule and fee / method, never address/account input; unchanged commits deduplicated |
| `checkout_validation_error`, `checkout_submit`, `checkout_error` | Shared-validator rejection / reviewed submit / one classified submit or resolve failure | Field/reason/phase categories and reviewed totals |
| `abandoned_checkout` | Once per observed entered lifecycle, not once per effect/quote | Stage/count/known value only; unknown money omitted; synchronous in-flight/accepted guards prevent false abandonment |
| `purchase`, `purchase_item` | Private accepted/recovered response; client-only session/memory reservation | Opaque derived/legacy transaction ID, saved working amounts and typed/manual production lines; omit unknown line prices |
| `order_tracking_search`, `order_tracking_result` | Manual submission/tag click / resolved lookup | `entry_point`, `lookup_source`, found/not_found/error outcome; never lookup reference |
| `order_history_action`, `order_history_storage_error` | Explicit forget/clear / read, parse, save, remove or clear failure | Entry/action/count/outcome or safe operation/category; unchanged read failure deduplicated, no stored array |
| `order_reference_copy` | Confirmed/failed ID, URL or transfer-content copy | Target kind/outcome only (`transfer_content`), never content/name/phone |
| `cta_click`, `contact_click` | Creativa navigation / actual support action | Named CTA, surface and method |
| `social_click` | Configured Creativa homepage social link click | Homepage footer surface and channel ID; no URL or contact data |

Homepage V2 uses `view_item_list` / `select_item` for real CMS designs with
`surface=home` and `item_list_id=creativa_home_skin_laptop`. Concept/model tiles
link to the general catalog and are tracked as `cta_click`, not product
impressions or actual filters. Lifestyle gallery teaser cards and the `Xem gallery skin` CTA on `surface=home_v2`
emit `cta_click` (`gallery_teaser` with `target` slug and `gallery_image`, or
`gallery_open`). On `surface=gallery`, opening a masonry photo emits `cta_click`
with `cta_name=gallery_product`, `product_id`, `target` slug, and
`gallery_image`.
Detail accordion actions emit one `cta_click`
per expand/collapse; configured social links emit `social_click` once.
The MacBook guide checklist emits `cta_click` per check/uncheck with
`surface=guide_checklist`, `cta_name=inspection_item`, one-based `item_position`
and `action=check` or `uncheck`; no checklist state is stored.
Guide table-of-contents links emit `cta_click` with `surface=guide_toc` and a
static target or one-based step position. Guide video facade play and step-jump
actions emit `cta_click` with `surface=guide_video` (`play_video` with `target`
video ID, or `jump_steps`). FAQ accordions emit `cta_click` with
`surface=guide_faq`, one-based question position and `action=expand` or
`collapse`.

Purchase is **order placed**, not payment received. GA4 `value` is merchandise
total excluding shipping; shipping/discount are separate. Umami also receives merchandise,
shipping and saved final payable values. Staff edits use saved working values;
unknown/inconsistent manual-row prices are omitted, not zero. `purchase_item` companions are not extra
conversions. Public tracking visits never create purchase events.

No new Sanity analytics IDs, receipts or claim writes. Private accepted/recovery
responses reuse a valid legacy UUID or derive an opaque identity from high-entropy
private order identity without persisting another field. Public lookup receives
no measurement identity and never converts. Legacy analytics fields stay hidden
for compatibility; the former claim route returns HTTP410 without an SDK read/write.

`utils/creativa/purchase.ts` dispatches directly through existing GA4/Umami
primitives. SessionStorage markers contain opaque transaction/destination/event
identity only; a module Set is the nonfatal denied-storage fallback. Consent and
transport availability precede reservation. Mark-before-send can undercount;
denied storage on reload/restarted sessions/other browsers may duplicate. No
durable cross-browser/exactly-once promise remains. Measurement never holds
accepted navigation/cart/history recovery open.

Never send customer names/contact/address/notes, public order IDs, recovery
capabilities, history arrays, full transfer content/context or raw exception payloads. The pre-bootstrap
`creativaBeforeSend` hook also sanitizes automatic Umami URL/referrer context.
Vercel Analytics is no longer installed. GTM is not newly bootstrapped on direct
Creativa entry; an already loaded root container's automatic tags still
require an authorized real-container inspection and Creativa exclusions before
release. Do not infer hosted privacy/deduplication from development logs.

Owner-provided launch data, native Safari behavior, actual Sanity privacy and
real GA4/GTM/Umami settings remain separate verification gates. Use the
current Creativa source under `utils/creativa/` and the migration evidence under
`specs/004-migrate-vinext-cloudflare/` rather than retired task paths.

The 2026-10-23 CMS-first flow was accepted by the owner, who then authorized
runtime/orange-light integration. Use the current Creativa flow with exact
`#fd4d01` primary. Existing event names and dispatch ownership remain unchanged.
Keep absolute print-file paths, production
metadata, internal bank notes and account details out of telemetry; current
guards cover those keys. Only the active primary bank is used for new orders,
and tracking uses its accepted snapshot. No new event or collector is added.

Current focused code audit PASS is `fa13d7a` for Firefox-safe payment/configuration
guidance; token/chat diagnostics remain operational and secret-free, not events.
Earlier `4bf42c0` transient toast feedback follows
the direct-memo `589acbe` and sales-scope independent
PASS at `21b7b06`. It includes the approved direct/shared transfer memo, not the
superseded buyer-only boundary. RHF handlers own validation
and submit actions; SWR hooks own API completion, and one actual-presentation
effect measures SSR/cached/fresh catalog results without duplicate impressions.
Breadcrumb `cta_click` uses only static ancestor paths, never an order ID.
Order/create/resolve arguments are not cache keys; no claim hook/request remains.
No event name or transport destination was added. Transfer clipboard handlers
send only target/outcome, never copied content. Saved Name-Phone is deliberately
present in eligible tracking DTOs as approved by the owner; direct/shared/reloaded
instructions use saved name + space + phone, never ID substitution. Buyer RAM
provider/version plumbing is retired. Memo still never enters analytics/URL/logs
or persistent browser storage.

Earlier seventeen contract groups, current parser parity and local destination
captures do not prove hosted delivery, container exclusions or host-log privacy.
Remaining historical Creativa verification evidence must be reconciled from the
current source and migration evidence before release claims; retired task links
are intentionally not used as runtime documentation.
# Keychain Builder privacy checks

Keychain route analytics must use the query-free `/builder/keychain` URL. The
`design` query, Sanity asset URL, design ID, uploaded image, and request ID are
never event properties. Keychain action properties are restricted to the
catalog/mode fields in `utils/keychain/privacy.ts`; GA4 and Umami use the
existing wrappers, with automatic Umami URL/referrer context sanitized through
the shared URL policy. Vercel Analytics is not deployed. The Umami before-send
bootstrap runs before the deferred analytics script.

Run focused static checks with:

```sh
rtk proxy node --test --import ./scripts/register-typescript-loader.mjs ./scripts/tests/keychain-privacy.test.mjs
```

Before release, capture GA4/GTM and enabled Umami requests on initial load and
SPA navigation with a synthetic `?design=<uuid>` value. Confirm the outbound
payload contains only the path and no query, referrer query, Sanity URL, design
ID, request ID, or image bytes. Repeat with analytics disabled. A static test
does not replace this browser network verification.

### Small custom lighter quote self-service

On `/contact/form`, custom lighter quotes of 1–9 units expose two choices. Both GA4 and Umami receive one `cta_click` per user action: `cta=quote_lighter_open_builder` when opening `/builder/lighters`, or `cta=quote_lighter_manual_help` when toggling the explicit manual-help confirmation (`confirmed` is `"true"` or `"false"`). Both include `category=lighters-customize` and numeric `quantity`. No contact details are sent. Existing quote submission and purchase events remain unchanged.
