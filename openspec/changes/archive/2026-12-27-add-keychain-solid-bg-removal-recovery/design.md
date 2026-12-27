# Design — Solid-color recovery

## Context

The [handoff](../../idea/builder-keychain/INUT-Keychain-Builder-27-12-2026.handoff.md) identifies `15462.webp`, received under a JPG label, and a re-encoded JPEG control. The earlier proposal also reports a JPEG with a yellow perimeter near RGB (251, 240, 26). Verify the bytes of each available file separately. Synthetic RGBA tests reproduced rejection of yellow and successful black/white removal. Original customer files were unavailable during this review.

## Goals / Non-Goals

Extend the existing 4-connected fill for an opaque die-cut front. Keep transparent originals intact, including padding and white ink. Preserve local processing with the AI flag off. Keep the independent custom-back workflow unchanged.

## Decisions

### 1. Detect and preview without committing

Replace automatic assignment in the source effect in `KeychainBuilder.tsx`. Already-transparent art, demo samples and explicit original/processed choices bypass removal. Handle unknown alpha on hydrated designs through source inspection. Only a new opaque die-cut front needs the decision. Fixed frames keep their background.

Use the perimeter median and the share of samples within RGB distance 36. Begin with a suggestion at 80% agreement. Lower agreement, contact with the border or uncertain coverage prompts inspection or frame fallback. A manual-only picker adds a step on easy images, so provide a suggested swatch with an override. No need for three confidence tiers. Let the guest review even black and white results before applying. This costs one confirmation and avoids silent changes.

### 2. Sample color anywhere, seed only from the perimeter

Map a tap to a small local median on the original image. Use it only as the color reference. Start fill exclusively at matching perimeter pixels, never at the tapped interior point. Reuse the existing queue and 4-neighbor traversal. Preserve enclosed yellow flowers and the halo behind a closed black outline.

Start “Độ nhạy” at 48 distance units with a trial range of 10–90. Show the numeric value without a percent sign. Tune using fixtures. Keep the feather transition near the subject and verify the **resulting alpha**, since a visited pixel may still be visible. For example, the earlier proposed 0.55 × 48 ramp leaves alpha about 43 at distance 30, above the tracing threshold of 16. A synthetic one-pixel remnant along a distant edge already caused a disconnected contour. Test noisy perimeter pixels, thin dark strokes, open outlines and yellow fringes. Avoid global color removal and automatic deletion of islands.

Compute removed coverage from output pixels below the foreground threshold. Warn below 2% or above 96%, allow manual review of nonempty results and block empty or unchanged output. Offer “Giữ nền trong khung” throughout. A result retaining the background rectangle needs adjustment. A meaningful cutout with separate details can continue to crop after approval, with export blocked until valid.

### 3. Local editor and final image

Show original and cutout on checkerboard, light or dark backgrounds, with zoom for collar and flowers, a color swatch, keyboard-accessible sampling, sensitivity, “Đặt lại”, “Huỷ”, frame fallback and “Dùng ảnh này”. Keep controls at least 44 × 44 CSS px on mobile. Escape restores focus. Disable stale confirmations when settings change. Coalesce updates on a bounded preview and verify final output at up to 2048 px with the same settings and source orientation. Recheck coverage and contour on that output before presenting success.

Encode a local PNG retaining the canvas extent and alignment. The contour already uses tight alpha bounds. Avoid destructive automatic trimming, arbitrary extra padding or lossy WebP fallback. Reuse intake's bounded export preparation. Use the correct filename and MIME.

### 4. Commit and Undo

Keep `face.url` and any valid original reference. On confirmation clear stale `processedImage`, register a fresh `processedUrl` and set `useProcessed`. Invalidate source status, geometry, comparison and export by effective URL and revision, including changes where `front.url` stays constant. “Dùng ảnh gốc” restores the original without automatically applying removal again. Re-edit from the original. A frame fallback keeps the original. Cancel preserves the previously committed face.

For active removal, showcase upload retains original plus processed assets under `keychain-media-uploads`. A rejected local result is omitted. If a subsequent crop is confirmed, apply the crop contract instead. Undo crop returns to the cutout, then choosing original restores the full opaque image. Use shared variant retention and late-result guards.

## Risks / Trade-offs

A near-identical subject touching the edge can leak through a weak outline. Show a warning and preserve a safe escape. A small preview can hide a gap. Verify final pixels before applying. Reverting restores the old detector and source trigger together without schema changes.
