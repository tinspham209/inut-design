# Spec Brief — Task 2: Dead Code & Unused Dependencies Cleanup

> **Status**: Draft brief for `/opsx:propose`
> **Target Change Name**: `remove-dead-code-and-unused-deps`
> **Scope Note**: Strictly Mục 1 (dead code & unused dependencies). Mục 2 (`axios`, `date-fns`, `lodash/cloneDeep`, `@sanity/block-content-to-react`, MUI barrel imports) is explicitly **out of scope**.

## 1. Context & Problem

Several dead components, unused packages, and a redundant icon library remain in the repository. Removing them reduces maintenance surface, removes `as any` casts, and cleans up `package.json` without affecting runtime behavior.

## 2. Item-by-Item Findings & Decisions

| Item | Evidence | Decision |
| --- | --- | --- |
| `components/product-template/v2/*` (7 files) | Zero usages in `pages/`, `data/`, `utils/`, `hooks/`, `store/`. Only referenced in `index.ts:3` and `ProductPageTemplate.tsx:8,14,56-57`. `v1` and `v3` are active. | **Delete** `v2/` directory and remove `"v2"` export/import/type/case. |
| `@hookform/error-message` (`^2.0.1`) | Zero imports anywhere in repo; only in `package.json:56`, `pnpm-lock.yaml`, `artifacts/migration/baseline/dependencies.json:100`. | **Uninstall** from `package.json` + update lockfile. |
| `react-icons` (`^5.7.0`) | Only 2 active usages (`AiFillTikTok` in `data/contacts/list-contacts.tsx:9,11,140` and `HiDuplicate` in `components/home/product-card.tsx:4,6-7,38`) + 1 commented-out line in `pages/san-pham/skin-laptop/[slug].tsx:28`. | **Replace** both icons & **uninstall** `react-icons`. |
| `onnxruntime-web` (`1.21.0`) | Not imported directly, **but** is an exact peer dependency of `@imgly/background-removal@1.7.0` (`docs/keychain-builder-release.md:114-122`, `pnpm-lock.yaml:4761-4766`). | **Keep** (do NOT remove while `@imgly/background-removal` remains in `package.json`). |
| `pages/api/telegram/send-order-notification.ts` | Returns `410`, **but** is wired into 6+ contract/manifest/regression gates (`verify-api-manifest.mjs` hardcoding `18`, `apis.json`, `api-contracts.mjs`, `compare-runtime-contracts.mjs`, `lighter-notification.test.mjs`, `prerender-route-inventory.json`). | **Keep** 410 stub (do NOT delete in this low-risk cleanup). |

## 3. Detailed Requirements

### R1. Remove `components/product-template/v2/*`

- Delete all 7 files under `components/product-template/v2/`:
  - `ContactSection.tsx`
  - `HeroSection.tsx`
  - `IntroductionSection.tsx`
  - `ProductGallery.tsx`
  - `ProductPageTemplateV2.tsx`
  - `TypesSection.tsx`
  - `WhyInutSection.tsx`
- Update `components/product-template/index.ts`: remove `export * from "./v2/ProductPageTemplateV2";` (line 3).
- Update `components/product-template/ProductPageTemplate.tsx`:
  - Remove `import { ProductPageTemplateV2 } from "./v2/ProductPageTemplateV2";` (line 8).
  - Change `ProductLayoutVersion` from `"v1" | "v2" | "v3"` to `"v1" | "v3"` (line 14).
  - Remove `case "v2":` branch (lines 56–57).
- Do **not** touch `v1/` or `v3/` (including `v3/shared/theme` used by `ComingSoon.tsx` and `components/home/hero.tsx`).

### R2. Uninstall `@hookform/error-message`

- Remove `"@hookform/error-message"` from `package.json` and update `pnpm-lock.yaml` via `pnpm remove @hookform/error-message`.
- If `artifacts/migration/baseline/dependencies.json` is validated by `pnpm migration:check-manifests`, refresh it via `pnpm migration:inventory` (verify whether `check-manifests` requires it).

### R3. Replace and Uninstall `react-icons`

1. **`components/home/product-card.tsx` (lines 4–7, 38)**:
   - Replace `HiDuplicate` (and `const DuplicateIcon = HiDuplicate as any;`, plus its `eslint-disable-next-line`) with `@mui/icons-material/FilterNone` or `@mui/icons-material/ContentCopy` styled with `sx={{ color: "#fff" }}` (or `htmlColor="#fff"`).
2. **`data/contacts/list-contacts.tsx` (lines 9–11, 140)**:
   - `@mui/icons-material` (`^5.18.0`) has no TikTok icon. Create a small custom SVG icon component (e.g., `components/icons/TikTokIcon.tsx`, matching the pattern of `components/icons/MessengerIcon.tsx` / `ZaloIcon.tsx`) sized `40x40` (or accepting `size` prop) and replace `AiFillTikTok as any`.
3. **`pages/san-pham/skin-laptop/[slug].tsx` (line 28)**:
   - Remove the dead commented-out `// import { AiFillStar, AiOutlineStar } from "react-icons/ai";`.
4. Uninstall `"react-icons"` via `pnpm remove react-icons`.

### R4. Explicit Guardrails (Do Not Touch)

- **Do NOT remove `onnxruntime-web`** (required exact peer of `@imgly/background-removal@1.7.0`).
- **Do NOT remove `pages/api/telegram/send-order-notification.ts`** (intentionally retained 410 stub verified by `verify-api-manifest.mjs`, `compare-runtime-contracts.mjs`, and `lighter-notification.test.mjs`).

## 4. Verification & Acceptance Criteria

- `rg "react-icons|@hookform/error-message|ProductPageTemplateV2|product-template/v2"` returns zero matches in source files.
- `pnpm exec tsc --noEmit` passes.
- `pnpm lint` passes.
- `pnpm regression:safe` and `pnpm migration:check-manifests` pass.
- Visual/DOM check on home product cards (`product-card.tsx`) and contact list (`list-contacts.tsx`) confirms icons render cleanly.
