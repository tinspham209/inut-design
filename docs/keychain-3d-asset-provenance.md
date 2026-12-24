# Keychain Builder 3D Asset Provenance & Licensing

**Change:** `improve-keychain-3d-visual-fidelity` (Phase 2A-V) & `add-keychain-variant-comparison-and-optional-chain` (Phase 2B)  
**Target route:** `/builder/keychain` (lazy 3D preview only; `0 B` fetched on initial 2D entry)  
**Asset directory:** `public/keychain/3d/`  
**Research archive reference:** `openspec/idea/builder-keychain/daerong-asset-research/` (archive SHA-256 recorded in handoff: `ad486b13df93aef3969c508e9132fd66b6cb11bb30ae8697abbf1ac21347ef84`)  
**Verified date:** 2026-12-24

This document records the upstream provenance, derivation steps, exact byte sizes, SHA-256 checksums, license texts/notices, and illustrative catalog mapping constraints for every third-party 3D asset shipped under `public/keychain/3d/`.

---

## 1. Shipped Assets Inventory

Only **4** static files are shipped in `public/keychain/3d/`: 3 web-LOD MIT hardware part GLBs and 1 CC0-1.0 indoor HDRI.

| Shipped Path | Upstream Source | License | Bytes | SHA-256 | Format / Key Geometry |
| --- | --- | --- | ---: | --- | --- |
| `public/keychain/3d/xbox360-splitring-web.glb` | `ChetasLua/xbox360-keychain-threejs` (derived LOD) | MIT | 88,696 | `7b6aed87e85b40bd1b889c0cd9f17aeb3fad6111c5af8137f37a76232d675d78` | GLB v2, mesh `splitring`, 4,806 tris, 24.52 × 24.52 × 2.76 mm (stored in meters, Y-up) |
| `public/keychain/3d/xbox360-jumpring-web.glb` | `ChetasLua/xbox360-keychain-threejs` (derived LOD) | MIT | 29,100 | `c308f8328698b74d1187f3ab786579d50cf1365210a4eec33e49b2c08717f2e5` | GLB v2, mesh `jumpring`, 1,494 tris, 7.08 × 7.11 × 1.11 mm (stored in meters, Y-up) |
| `public/keychain/3d/xbox360-link-web.glb` | `ChetasLua/xbox360-keychain-threejs` (derived LOD) | MIT | 24,044 | `c9bb0310fb1e1aed8a3dde3d78c3a65773807fd4966210f110a1b28641704f4d` | GLB v2, mesh `link`, 1,276 tris, 3.44 × 6.64 × 0.84 mm (stored in meters, Y-up) |
| `public/keychain/3d/hotel_room_1k.hdr` | Poly Haven `hotel_room` (`1k` HDR) | CC0-1.0 | 1,572,830 | `a9cbe87f526df3a70041edcdbef86c95dda1cde961c5c69b1c84633d2f703fa7` | Radiance RGBE `32-bit_rle_rgbe`, 1024 × 512, MD5 `48b3c2fb3896ead69f570d4e60316ff5` |

- **Hardware part GLBs subtotal (3 files):** `141,840 B` (~138.5 KiB)
- **Total raw 3D static payload (4 files):** `1,714,670 B` (~1.64 MiB)
- **glTF extensions required/used:** `[]` (no Draco, Meshopt, or Quantization required across any of the 3 shipped GLBs)
- **GLB exporter header:** `Khronos glTF Blender I/O v5.2.42`
- **Units & pivot:** All 3 part GLBs are authored in **glTF meters (Y-up)** with attachment pivot centered at `(0, 0, 0)`. INUT applies `scale = 1000` (m → mm) once at the hardware adapter boundary.

### Assets Explicitly NOT Shipped

- Full-resolution derived GLBs (`xbox360-splitring.glb`, `xbox360-jumpring.glb`, `xbox360-link.glb`, `xbox360-hardware-assembly.glb`) — kept in research archive only.
- Monolithic web assembly GLB (`xbox360-hardware-assembly-web.glb`, `157,548 B`, 8,852 tris) — omitted to avoid duplicating the 3 separate part GLBs and to allow configurable alternating chain-link counts.
- `pocketling.glb` (device body only, no chain), ONNX AI models (`u2netp.onnx`, `slimsam-77-uniform`), `hotel_room_2k.hdr`, external CDN fonts/scripts, or any proprietary/competitor runtime asset.
- **No external hotlinking:** All 4 shipped assets are self-hosted from same-origin `/keychain/3d/`.

---

## 2. Upstream Source References & Revision Pinning

### A. 3D Hardware Parts (`xbox360-splitring-web.glb`, `xbox360-jumpring-web.glb`, `xbox360-link-web.glb`)

- **Project:** `ChetasLua/xbox360-keychain-threejs`
- **Repository URL:** `https://github.com/ChetasLua/xbox360-keychain-threejs`
- **Author / Copyright holder:** `ChetasLua` (Copyright © 2026 ChetasLua)
- **License:** MIT
- **Source files executed to generate full-res meshes:**
  - `https://raw.githubusercontent.com/ChetasLua/xbox360-keychain-threejs/main/src/geometry/sdf.js`
    - Archived at: `openspec/idea/builder-keychain/daerong-asset-research/originals/upstream/xbox360-keychain-threejs/src/geometry/sdf.js`
    - Bytes: `20,603` · SHA-256: `44d038417aa7a420dfccf1d70f6faebce21efa9616562086226c774d51e5ffaa`
  - `https://raw.githubusercontent.com/ChetasLua/xbox360-keychain-threejs/main/src/geometry/mesh.js`
    - Archived at: `openspec/idea/builder-keychain/daerong-asset-research/originals/upstream/xbox360-keychain-threejs/src/geometry/mesh.js`
    - Bytes: `6,353` · SHA-256: `cc8861ecdf2a429bac80bc846848ac0d80352b1d8089bbe3fa8abeb2aa8a07c2`
  - Accompanying license file archived at: `openspec/idea/builder-keychain/daerong-asset-research/originals/upstream/xbox360-keychain-threejs/LICENSE`
    - Bytes: `1,066` · SHA-256: `6e1868082b209af518f8dc822ee36bdff79ffde0ce6bc27fd8111ab1dbd74840`
- **Git commit SHA status:** Not pinned in the 2026-12-23 research archive (`main` branch raw URLs were fetched). Exact file integrity is pinned via the SHA-256 hashes recorded above and in `openspec/idea/builder-keychain/daerong-asset-research/SHA256SUMS`.
- **Trademark disclaimer from upstream README:** Xbox / Xbox 360 are trademarks of Microsoft Corporation; the shipped parts are generic metallic split-ring, jump-ring, and oval chain-link primitives containing no Xbox branding, logos, or controller geometry.

### B. Indoor HDRI Environment (`hotel_room_1k.hdr`)

- **Asset name:** `Hotel Room` (`hotel_room`)
- **Source page:** `https://polyhaven.com/a/hotel_room`
- **Direct download URL:** `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/hotel_room_1k.hdr`
- **Author:** Greg Zaal (Poly Haven)
- **License:** CC0-1.0 (Public Domain Dedication)
- **Metadata archive:** `openspec/idea/builder-keychain/daerong-asset-research/originals/upstream/polyhaven-hotel-room/polyhaven-hotel_room-metadata.json`
  - Bytes: `938` · SHA-256: `1e67e3b9efbbd42847dc14a3724da5a48fed91a183a92bfecde0876a18e708e1`
  - Poly Haven `files_hash`: `25f820d7462539e0cce7ec32a4a452b561af938f`
  - Poly Haven `img_version`: `12f1b532`
  - Poly Haven `old_id`: `14` · `date_taken`: `1478618040` · `date_published`: `1506981600`
  - Description: *"Free 16K unclipped HDRI of a hotel room: soft natural window light blended with warm lamps, high-contrast indoor lighting, cozy urban atmosphere with subtle reflections."*
- **Binary verification:** `1,572,830 B` · MD5 `48b3c2fb3896ead69f570d4e60316ff5` (matches Poly Haven download checksum) · SHA-256 `a9cbe87f526df3a70041edcdbef86c95dda1cde961c5c69b1c84633d2f703fa7`.
- **Runtime usage:** Lazily fetched only when 3D preview mounts, converted via `PMREMGenerator` into `scene.environment` only (`scene.background` remains `null` — never displayed directly as a backdrop).

### C. Optional PBR Material Calibration & Static Ball-Chain Architecture Reference (No Shipped Binary)

- **Material calibration reference:** Starting silver chrome PBR calibration values (`color: "#d4d6d9"`, `metalness: 1.0`, `roughness: 0.16`) referenced from MIT-licensed `kevintngo/pocketling` (`https://github.com/kevintngo/pocketling`, `src/device/materials.ts`, Copyright © 2026 Kevin Ngo, SHA-256 `577b1e1239b9b597c476e868b9ac609b04fdc565f7166978e631b785fa219b18`).
- **Procedural ball-chain architecture reference (`ring-06`):** The static procedural instanced silver ball-chain (`components/keychain-builder/preview/BallChainModel3D.tsx` + `buildBallChainLayout` in `hardware3d.ts` — 3 draw calls: `InstancedMesh` spherical beads, `InstancedMesh` wire connector cylinders, and `CapsuleGeometry` top barrel clasp; `0` idle animation frames, zero Verlet/sway physics) is inspired by the bead/wire primitive proportions of MIT-licensed `kevintngo/pocketling` (`src/device/chain.ts`, Copyright © 2026 Kevin Ngo).
- No binary or source file from `pocketling` is shipped in `public/keychain/3d/`.

---

## 3. Derived Geometry & Decimation Notes

The 3 shipped GLBs were derived from upstream pure-JavaScript SDF geometry (`sdf.js`) and Surface Nets polygonizer (`mesh.js`), then decimated in **Blender 5.2.6** and exported with **Khronos glTF Blender I/O v5.2.42** as single-mesh GLB v2 files (meters, Y-up, centered at `(0, 0, 0)`):

1. Execute `sdf.js` + `mesh.js` in Node to emit full-resolution Surface Nets meshes (meters, Y-up).
2. Apply Blender Decimate modifier per part (`blender-decimated-<ratio>` recorded in `manifest.json`) to produce web/mobile LODs.
3. Export standalone part GLBs with no required glTF compression extensions.

| Part | Full-Res Archive File | Full-Res Size / Tris | Decimation Ratio | Shipped Web-LOD File | Shipped Size / Tris | Size Reduction | Bounding Box (mm, from glTF `POSITION` min/max × 1000) |
| --- | --- | ---: | ---: | --- | ---: | ---: | --- |
| `splitring` | `derived/xbox360-splitring.glb` | 3,845,992 B / 160,208 | `0.03` | `xbox360-splitring-web.glb` | 88,696 B / 4,806 | −97.69% | `24.516 × 24.521 × 2.765` |
| `jumpring` | `derived/xbox360-jumpring.glb` | 719,028 B / 29,912 | `0.05` | `xbox360-jumpring-web.glb` | 29,100 B / 1,494 | −95.95% | `7.082 × 7.106 × 1.107` |
| `link` | `derived/xbox360-link.glb` | 512,000 B / 21,288 | `0.06` | `xbox360-link-web.glb` | 24,044 B / 1,276 | −95.30% | `3.437 × 6.637 × 0.842` |

- Note on assembly comparison: A 2-link composition from the 3 part GLBs totals `4,806 + 1,494 + 2 × 1,276 = 8,852` triangles (matching the archived `xbox360-hardware-assembly-web.glb` reference render `previews/xbox360-hardware-assembly-web-preview.png`) while reducing raw transfer from `157,548 B` to `141,840 B` (−15,708 B).
- Exact per-file bounding boxes verified directly from GLB JSON accessors:
  - `xbox360-splitring-web.glb`: `min [-0.01225639, -0.01226252, -0.00138226]`, `max [0.01225932, 0.01225811, 0.00138251]`
  - `xbox360-jumpring-web.glb`: `min [-0.00354340, -0.00355324, -0.00055416]`, `max [0.00353907, 0.00355324, 0.00055286]`
  - `xbox360-link-web.glb`: `min [-0.00171836, -0.00331916, -0.00042006]`, `max [0.00171832, 0.00331769, 0.00042170]`

---

## 4. License Texts & Notices

### MIT License — `ChetasLua/xbox360-keychain-threejs`

Applies to `public/keychain/3d/xbox360-splitring-web.glb`, `public/keychain/3d/xbox360-jumpring-web.glb`, and `public/keychain/3d/xbox360-link-web.glb` (derived from `src/geometry/sdf.js` and `src/geometry/mesh.js`). Verbatim copy of `openspec/idea/builder-keychain/daerong-asset-research/originals/upstream/xbox360-keychain-threejs/LICENSE`:

```text
MIT License

Copyright (c) 2026 ChetasLua

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### CC0-1.0 — Poly Haven `hotel_room`

Applies to `public/keychain/3d/hotel_room_1k.hdr`.

- **Source & Credit (voluntary attribution):** *"Hotel Room"* HDRI by **Greg Zaal**, hosted by **Poly Haven** (`https://polyhaven.com/a/hotel_room`).
- **License:** Creative Commons Zero 1.0 Universal (CC0-1.0) — Public Domain Dedication (`https://creativecommons.org/publicdomain/zero/1.0/`).
- **Notice:** To the extent possible under law, the creator has waived all copyright and related or neighboring rights to this work. It may be copied, modified, distributed, and used for commercial purposes without asking permission and without mandatory attribution (credit retained here for provenance). No warranty is provided.

### MIT License Notice — `kevintngo/pocketling` (Material Preset & Ball-Chain Architecture Reference Only)

Applies solely to referencing silver chrome calibration values (`#d4d6d9`, `metalness: 1.0`, `roughness: 0.16`) from `src/device/materials.ts` and the procedural ball-chain primitive layout architecture (`BallChainModel3D.tsx`) from `src/device/chain.ts`:

```text
MIT License

Copyright (c) 2026 Kevin Ngo

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 5. Illustrative Catalog Mapping Note (`ring-01` & Demo Status)

All catalog rings `ring-01` through `ring-10` in `data/keychain/catalog.ts` remain `approval: "unapproved-demo"`. The 3D asset mapping below is strictly **illustrative visualization** for Phase 2A-V and does **not** certify physical workshop SKUs, dimensions, or manufacturing readiness:

| Catalog Ring ID | 3D Preview Representation | Metal Preset | Notes |
| --- | --- | --- | --- |
| `ring-01` (default) | 3D GLB parts (`jumpring` + `link` + `splitring`) | Silver | **Discrepancy accepted by owner (A1):** 3D silhouette (split ring + chain) differs visually from the existing 2D preview / showcase PNG sprite (`ring-01` carabiner/connector head + chain) so guests immediately see 3D metallic hardware when opening 3D preview. 2D preview (`Preview2D.tsx`) and all 6 showcase PNG outputs (`renderPng.ts`) remain unchanged. |
| `ring-03`, `ring-04` | 3D GLB parts (`jumpring` + `link` + `splitring`) | Silver | Illustrative visualization only; catalog approval unchanged. |
| `ring-07` | 3D GLB parts (`jumpring` + `link` + `splitring`) | Gold | Illustrative visualization only; catalog approval unchanged. |
| `ring-06` | Static procedural 3D ball-chain (`BallChainModel3D`: beads + wire links + barrel clasp) | Silver | Phase 2B illustrative visualization matching `public/keychain/rings/ring-06.png` (`0 B` new binary assets, `0` idle rAF, zero physics loop). Catalog approval remains `unapproved-demo`; `?legacy3d=1` / `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED=false` reverts cleanly to `RingPlane`. |
| `ring-02`, `ring-05`, `ring-08`, `ring-09`, `ring-10` | Existing 2D sprite (`RingPlane`) | — | No GLB or procedural 3D mapping; PBR acrylic edges remain active. |

- **Reversibility / Rollback:** Setting `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED="false"` or opening `/builder/keychain?legacy3d=1` reverts to legacy unlit 3D acrylic + 2D sprite hardware with zero `.glb`/`.hdr` network requests and zero config/snapshot migration.
- **Canonical isolation:** No GLB, HDRI, PBR material, or `?legacy3d=1` flag enters `KeychainConfig`, design fingerprints, snapshot payloads, showcase PNG exports, or analytics events.

---

## 6. Verification Command

Verify all 4 shipped files on disk against the hashes and total byte size documented above:

```bash
shasum -a 256 public/keychain/3d/* && wc -c public/keychain/3d/*
```

Expected total: `1714670` bytes across exactly 4 files (`hotel_room_1k.hdr`, `xbox360-jumpring-web.glb`, `xbox360-link-web.glb`, `xbox360-splitring-web.glb`).
