# Design — Canvas-first layout

## Context

The 27 December handoff and the earlier review of `main@27ec8b82` describe clipped controls at 1366×768, 390×844 and 360×800. Treat the earlier 66 desktop controls and 25 undersized mobile buttons as historical observations. Capture a fresh baseline with the same states and selectors. Take spatial cues from the Torso Study and Daerong references while retaining the INUT palette and original assets.

## Goals / Non-Goals

Keep the artwork and next useful action visible. Preserve camera behavior, transform restrictions, the complete size catalog, export disclosures and existing accessibility guarantees. No target button count, global site redesign or theme migration.

## Visual Wireframes

### A. Mobile (`390×844` / `360×800`)

#### State 1 — Mới vào (Empty / Local Sample)
```text
┌────────────────────────────────────┐
│ ←  Móc khóa mica            [Thêm] │  ← 48px compact bar (no site nav)
├────────────────────────────────────┤
│       [ Trước | Sau ]   [ 2D/3D ]  │  ← 1 floating pill row (44px hits)
│                                    │
│        ┌ ─ ─ ─ ─ ─ ─ ─ ─ ┐         │
│        ┆   (ảnh mẫu nhỏ)  ┆        │  ← labeled "Ảnh mẫu"
│        ┆   [chấm lưới]    ┆        │
│        └ ─ ─ ─ ─ ─ ─ ─ ─ ┘         │
│     Kéo thả hoặc dán ảnh của bạn   │
│         [Ảnh mẫu khác ▾]           │
├────────────────────────────────────┤  ← rounded top sheet (max ~34%)
│  ╭──────────────────────────────╮  │
│  │        (thanh kéo thu)       │  │
│  │  Ảnh  Kiểu cắt  Khoen  ...   │  │  ← scrollable tabs (44px height)
│  │                              │  │
│  │     [  ↑ Chọn ảnh  ]         │  │  ← SINGLE primary CTA (orange, 48px)
│  │       [  Dán ảnh  ]          │  │  ← secondary text/outline (44px)
│  ╰──────────────────────────────╯  │
│         (safe-area inset)          │
└────────────────────────────────────┘
```

#### State 2 — Cần sửa ảnh (Có mảnh xa — Smart Crop / Nền kín — Tách nền)
```text
┌────────────────────────────────────┐
│ ←  Móc khóa mica            [Thêm] │
├────────────────────────────────────┤
│       [ Trước | Sau ]   [ 2D/3D ]  │
│  ┌──────────────────────────────┐  │
│  │  ┌ - - - - - - - - - - ┐     │  │  ← full original artwork STILL
│  │  │  [ HÌNH CHÍNH ]     │     │  │     VISIBLE, stray notes/yellow
│  │  └ - - - - - - - - - - ┘     │  │     background highlighted clearly
│  │         (chữ rời ở dưới)     │  │
│  └──────────────────────────────┘  │
├────────────────────────────────────┤
│  ╭──────────────────────────────╮  │
│  │ ⚠ Có chi tiết nằm xa hình    │  │  ← ONE message where user fixes it
│  │   chính (hoặc: Nền vàng đặc) │  │
│  │                              │  │
│  │  [    Chọn vùng cắt     ]    │  │  ← SINGLE primary CTA (hoặc Tách nền)
│  │     [ Dùng khung có sẵn ]    │  │  ← secondary escape hatch (44px)
│  ╰──────────────────────────────╯  │
└────────────────────────────────────┘
```

#### State 3 — Đang sửa (Smart Crop / Solid Bg Removal active)
```text
┌────────────────────────────────────┐
│ Huỷ   Chọn vùng cắt      [Đặt lại] │  ← minimal task-mode header
├────────────────────────────────────┤
│   (zoom: 1× / 2×)                  │
│  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │  ← dimmed outside crop /
│  ░░┏━━━━━━━━━━━━━━━━━━━━━━━━━━┓░░  │     checkerboard for bg-removal
│  ░░┃   [ XEM TRƯỚC VIỀN CẮT ] ┃░░  │
│  ░░┃         ✓ 1 khối         ┃░░  │  ← live contour status
│  ░░┗━━━━━━━━━━━━━━━━━━━━━━━━━━┛░░  │  ← 44×44px corner hit targets
│  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │     (clear of bottom bar!)
│  [Chọn màu nền]  Độ nhạy ━●━ 48    │  ← only shown in Tách nền mode
├────────────────────────────────────┤
│       [Dùng khung có sẵn]          │
│  [      Dùng vùng này       ]      │  ← SINGLE primary CTA (48px,
│  (or:   Dùng ảnh này        )      │     clears safe-area + handles)
└────────────────────────────────────┘
```

#### State 4 — Sẵn sàng tải (Valid Preview)
```text
┌────────────────────────────────────┐
│ ←  Móc khóa mica    [A|B]   [Thêm] │  ← [A|B] only appears if B exists
├────────────────────────────────────┤
│    [ Trước | Nghiêng | Sau ] [2D]  │  ← 1 pill row (when 3D active)
│                                    │
│             ┌────┐                 │
│             │ ○  │                 │  ← keychain + lug fully visible
│           ┌─┴────┴─┐               │     above the sheet!
│           │ artwork │              │
│           └────────┘               │
├────────────────────────────────────┤
│  ╭──────────────────────────────╮  │
│  │        (thanh kéo thu)       │  │
│  │  Ảnh  [Kiểu cắt] Khoen  ...  │  │  ← ONE group visible at a time
│  │                              │  │
│  │  [Khung sẵn]  [Cắt theo ảnh] │  │  ← 2 clean chips
│  │  Cỡ:  [3] [4] [5] [6] [8] 10 │  │  ← quick chips
│  │  Viền cắt            2.0 mm  │  │  ← right-aligned live value
│  │  ━━━━●━━━━━━━━━━━━━━━━━━━━━  │  │
│  │                              │  │
│  │  [    Tải bản xem trước   ]  │  │  ← sticky primary CTA (48px)
│  ╰──────────────────────────────╯  │
└────────────────────────────────────┘
```

---

### B. Desktop (`1366×768`)

#### State 1 — Mới vào
```text
┌──────────────────────────────────────────────────────────────────────┐
│ ← INUT · Móc khóa mica                              [Thêm ▾]         │  ← 48px compact bar
├────────────────────────────────────────────┬─────────────────────────┤
│            [ Trước | Sau ]    [ 2D | 3D ]  │  Ảnh thiết kế           │
│                                            │                         │
│                                            │  ┌───────────────────┐  │
│               ┌ ─ ─ ─ ─ ─ ┐                │  │  Ảnh mặt trước    │  │
│               ┆  Ảnh mẫu  ┆                │  │   PNG, JPG, WebP  │  │
│               └ ─ ─ ─ ─ ─ ┘                │  │                   │  │
│           Kéo thả hoặc dán ảnh             │  │  [   Chọn ảnh  ]  │  │
│                                            │  │     [ Dán ảnh ]   │  │
│                                            │  └───────────────────┘  │
│                                            │  Ảnh mẫu: [RGB] [CMYK]  │
│                                            │                         │
│                                            ├─────────────────────────┤
│                                            │  (No competing Export   │
│         (~65% stage canvas)                │   button while empty)   │
└────────────────────────────────────────────┴─────────────────────────┘
```

#### State 2 — Cần sửa ảnh (Mảnh xa / Nền kín)
```text
┌──────────────────────────────────────────────────────────────────────┐
│ ← INUT · Móc khóa mica                              [Thêm ▾]         │
├────────────────────────────────────────────┬─────────────────────────┤
│            [ Trước | Sau ]    [ 2D | 3D ]  │  Cần xử lý ảnh          │
│                                            │                         │
│        ┌ - - - - - - - - - - - ┐           │  Có chi tiết nằm xa     │
│        │  [ HÌNH CHÍNH (sáng) ] │          │  hình chính (ghi chú    │
│        └ - - - - - - - - - - - ┘           │  hoặc số trang bên dưới)│
│                                            │                         │
│         (chữ rời đánh dấu mờ)              │  ▸ Xem lý do kỹ thuật   │
│                                            │                         │
│                                            │  [ Dùng khung có sẵn ]  │
│                                            ├─────────────────────────┤
│                                            │  [   Chọn vùng cắt   ]  │  ← sticky footer CTA
└────────────────────────────────────────────┴─────────────────────────┘
```

#### State 3 — Đang sửa

```text
+-----------------------------------------+-------------------------+
| Hủy             Chỉnh ảnh               | Đặt lại                 |
+-----------------------------------------+-------------------------+
|                                         | Chọn vùng cắt           |
|   Ảnh gốc với khung chọn                | or Tách nền             |
|   và đường bao hiện tại                 | Zoom / màu / Độ nhạy    |
|                                         | Kết quả hoặc lỗi        |
|   Làm mờ vùng loại bỏ                   | Dùng khung có sẵn       |
|                                         +-------------------------+
|                                         | [ Dùng vùng này ]       |
+-----------------------------------------+-------------------------+
```

Use “Dùng ảnh này” for background removal. Before a result is ready the footer shows progress or an explanation.

#### State 4 — Sẵn sàng tải (Valid Preview — zero clipped buttons!)
```text
┌──────────────────────────────────────────────────────────────────────┐
│ ← INUT · Móc khóa mica                   [PA A | PA B]   [Thêm ▾]   │
├────────────────────────────────────────────┬─────────────────────────┤
│       [ Trước | Nghiêng | Sau ]  [ 2D|3D ] │  [Ảnh][Cắt][Khoen][Sau] │  ← five tabs
│                                            │  [Mica]                 │     wrap if needed
│                                            │                         │
│                  ┌────┐                    │  Kiểu cắt               │
│                  │ ○  │                    │  [Khung sẵn] [Theo ảnh] │
│                ┌─┴────┴─┐                  │  Kích thước (cm)        │
│                │ artwork │                 │  [3][4][5][6][7][8][10] │
│                └────────┘                  │  Viền cắt       2.0 mm  │
│                                            │  ━━━━●━━━━━━━━━━━━━━━━  │
│                                            │                         │
│        [↺] [↻] [+] [-] (hover/compact)     │  ▸ Chỉnh nâng cao       │
├────────────────────────────────────────────┼─────────────────────────┤
│                                            │  [ Tải bản xem trước ]  │  ← sticky footer (always
└────────────────────────────────────────────┴─────────────────────────┘     visible at 768px!)
```

> Clicking **`Tải bản xem trước`** opens a clean two-option chooser (`ExportChoiceSheet`):
> 1. **Tải ảnh PNG giới thiệu** (opens existing `ExportDialog`, including share link disclosure)
> 2. **Tải bản duyệt 2 mặt** (opens existing `CustomerProofDialog`, local-only)
>
> Clicking **`Thêm ▾`** reveals:
> - **So sánh A/B** (`+ So sánh A/B` / `Đối chiếu` / `Xóa phương án`)
> - **Nền sân khấu** (`Tối` / `Trung tính` / `Sáng`)
> - **Kỹ thuật (nháp)** (opens existing `TechnicalInspectionPanel` — internal card only when both the rollout gate and query allow it)
> - **Làm mới thiết kế** (Reset)

## Decisions

### 1. P0 states and ownership

Derive the visible action from existing loading, editor, source, geometry and `getExportBlocker` values in the builder. Avoid storing a second readiness flag. Give the active editor priority over the old error. Use at most one prominent action and show progress alone when waiting.

| Condition | Primary or status | Secondary behavior |
| --- | --- | --- |
| Loading a shared link | Đang tải thiết kế… | On failure offer retry or an explicit fresh start. Do not overwrite the link with a sample. |
| Editor active | Dùng vùng này / Dùng ảnh này | Confirm only a current acceptable result. Keep cancel, reset and frame fallback. |
| Empty or sample | Chọn ảnh | Label demo and expose paste when supported. Never export sample. |
| New image or new cut pending | Đang tạo viền… or relevant progress | Show the image, suppress stale actions. |
| Needs background review | Tách nền | Only for opaque die-cut, preserve fixed frames. |
| Disconnected | Chọn vùng cắt | Show full context and frame fallback. |
| Empty or missing image | Chọn ảnh / Chọn ảnh mặt sau | Navigate to the affected face. Allow changing back mode. |
| Transient or other failure | Thử lại or relevant correction | One message at the fix location. Preserve edits and retry the failed step. |
| Current design ready | Tải bản xem trước | Choose showcase PNG or local dual-face proof. |
| Export busy or failed | Progress or retry inside active dialog | Keep saved-link fallback and existing revision guards. |

A blocked download becomes the matching remediation. Keep the reason and direct navigation. Re-evaluate readiness between chooser and dialog. Pilot-only failures never block customer actions. Keep the pilot entry inside inspection and enforce both the rollout mode and `?pilot=1`.

### 2. Layout and controls

Use a route-specific layout wrapper in `pages/builder/keychain/index.tsx` to opt out of the regular 72 px header and matching padding. Keep the 48 px compact header and “Thêm” control inside the builder so menu actions share existing handlers. At desktop widths reserve the footer row and let only contextual content scroll. On mobile use available dynamic viewport height, a collapsible sheet, safe-area inset and a reserved action row within the sheet or editor. Check with a virtual keyboard and at the 900 px breakpoint. Preserve the keychain, ring and crop handles above controls.

The sketches abbreviate controls. Keep all 3–10 cm sizes, five tabs and a visible keyboard close/collapse control. Show fixed-frame borders in px and die-cut borders in mm, retaining adjustment notices. Keep the “Ảnh” tab for labeled print alignment. Keep view zoom, orbit and reset separate. Die-cut front pan and print zoom remain locked. A camera preset never changes the editing or export face. On WebGL failure return to 2D with the same backdrop, face and transforms and offer “Thử lại 3D”.

Use existing MUI menu/dialog primitives with one focus owner. Close the chooser before opening the chosen dialog. Restore focus to a visible trigger or the next logical control if a trigger disappears. Keep focus visible, respect reduced motion and support keyboard activation. Fit A/B and “Thêm” without shrinking hit areas. Keep secondary controls visually quieter than the primary action.

### 3. P1 visual details

Use dark text on INUT orange. Calculated contrast is about 6.88 to 1 for `#101116` on `#f47a28`, versus 2.74 to 1 for white. Check rendered text on all backdrops, including focus and overlay surfaces. Preserve labels alongside color. Refine grid, spacing and rounded sheet after usability checks.

## Risks / Trade-offs

An extra chooser step makes the two download outcomes explicit. Keep the existing storage disclosure before showcase confirmation and zero uploads in proof. Replace obsolete panel-order tests with visible behavior checks. Scope rollback to the builder layout and action presentation. Keep intake and recovery available independently.
