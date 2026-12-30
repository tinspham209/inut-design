# INUT Keychain Builder — Motion Showcase Studio

Isolated Playwright + Remotion production studio for generating automated product showcase videos from real interactions on INUT Design's 3D Keychain Builder (`/builder/keychain`).

Completely decoupled from the Next.js / Vinext production bundle (`motion-studio/` has its own `package.json`, `tsconfig.json`, and `.gitignore`). Analytics and remote Sanity/API writes are blocked/mocked during capture so zero test data touches production.

## Featured Custom Designs

1. **Ăn ngon ngủ kỹ chạy đều** (`assets/designs/anngonnguky1.png` front / `assets/designs/anngonnguky2.png` back) — Gold 3D split ring (`Móc 7`), 2.0 mm die-cut clear acrylic 3 mm, forward-reading Vietnamese lettering on both faces.
2. **Chạy bộ nên người** (`assets/designs/chaybonennguoi1.png` front / `assets/designs/chaybonennguoi2.png` back) — Silver 3D split ring (`Móc 3`), 2.0 mm die-cut clear acrylic 3 mm, forward-reading Vietnamese lettering on both faces.

## Deliverables (`output/`)

| File | Specs | Purpose |
|---|---|---|
| `poc-6s-A-stable.mp4` | 1800×1080, 30 fps, 6.0s, H.264 `yuv420p` faststart | 6s POC Variation A — locked camera, product-focused |
| `poc-6s-B-cinematic.mp4` | 1800×1080, 30 fps, 6.0s, H.264 `yuv420p` faststart | 6s POC Variation B — 1.16× lug zoom on ring switch + gentle Face B settle (selected winner) |
| `inut-keychain-25s-horizontal-1800x1080.mp4` | 1800×1080, 30 fps, 25.0s, H.264 `yuv420p` faststart | Full 25s Threads / desktop showcase |
| `inut-keychain-25s-vertical-1080x1920.mp4` | 1080×1920, 30 fps, 25.0s, H.264 `yuv420p` faststart | Full 25s Reels / mobile showcase (captured natively on mobile viewport `390×694` DPR 2) |
| `*-contact-sheet.png` | Timecoded frame grids | Frame-level QA evidence for every MP4 |
| `captures/desktop/proof-*.png` | Real downloaded dual-face PNG proofs | Verified directly from `Tải bản duyệt 2 mặt` |

## Reproduction Commands

### 1. Start local Builder (analytics disabled)
```bash
NEXT_PUBLIC_GA_ID="" NEXT_PUBLIC_GTM_ID="" NEXT_PUBLIC_UMAMI_WEBSITE_ID="" pnpm exec next dev -p 3000 -H 127.0.0.1
```

### 2. Install studio dependencies (one-time)
```bash
cd motion-studio
pnpm install
pnpm exec playwright install ffmpeg
```

### 3. Capture real Playwright GPU-WebGL takes
```bash
cd motion-studio
pnpm run capture:poc       # 6s POC take (1500x900)
pnpm run capture:desktop   # Full desktop takes + real dual-face proofs (1500x900)
pnpm run capture:mobile    # Native mobile portrait takes (390x694 @ 2x)
```

### 4. Render MP4s + timecoded contact sheets
```bash
cd motion-studio
pnpm run render:poc        # Renders POC A & B
pnpm run render:full       # Renders 25s Horizontal & Vertical
pnpm run render:all        # Renders all 4 compositions
```

### 5. Run automated QA verification (`ffprobe`, faststart, 3D orbit motion check)
```bash
cd motion-studio
pnpm run verify
```

### 6. Interactive timeline editing
Edit any JSON file in `timelines/` (`poc-6s.json`, `full-25s-horizontal.json`, `full-25s-vertical.json`) to adjust cuts, zoom curves, captions, or CTA URL — then re-render directly from cached captures without re-recording, or preview live with:
```bash
cd motion-studio
pnpm run studio
```
