# Proposal

## Why

Kỹ thuật viên, sales và artist sử dụng `/builder/keychain` hiện đã có bản xem trước 2D/3D, so sánh A/B và Bản duyệt mẫu 2 mặt cho khách, nhưng chưa có công cụ kiểm tra nhanh các thông số kỹ thuật cốt lõi (kích thước `mm` theo ngữ nghĩa tọa độ rõ ràng, độ phân giải nguồn thực `effective DPI`, đường cắt, lỗ treo/tai treo, hướng mặt sau, độ phủ mask mực trắng nháp và danh sách preflight nội bộ). Bổ sung chế độ **Kiểm tra kỹ thuật nháp (`add-keychain-technical-inspection-draft`)** dựa trên một `workshopProfile` có version gắn nhãn tường minh `approval: "unapproved-draft"` giúp phát hiện sớm rủi ro file/hình học ngay trên trình duyệt mà **tuyệt đối không** cản trở luồng khách xem thử 2D/3D, xuất 6 PNG showcase, tải Bản duyệt 2 mặt hay lưu link `?design=<id>`, và **không** bịa xác nhận thông số máy/xưởng (B01–B13).

## What Changes

- **Versioned `workshopProfile` nháp (`approval: "unapproved-draft"`):** Định nghĩa một cấu trúc pure TypeScript tĩnh có version (`DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT`: `id: "inut-acrylic-standard-draft"`, `revision: "draft-v1"`, `approval: "unapproved-draft"`) tách biệt hoàn toàn khỏi `KeychainConfig` v1, snapshot CMS và `data/keychain/catalog.ts` (giữ nguyên `approval: "unapproved-demo"`). Liệt kê rõ các ngưỡng nháp có nguồn gốc (SOP 11/2026 & v2 §5/§8.3) cùng danh sách blocker `B01–B13` chưa chốt xưởng. Mọi bề mặt kiểm tra kỹ thuật hiển thị rõ trạng thái **`Bản kiểm tra nháp (chưa chốt chuẩn xưởng)`** và không bao giờ dùng nhãn `"Sẵn sàng in"` hay `"Đạt chuẩn máy cắt"`.
- **Đo kích thước `mm` tường minh & tính Effective Source DPI (`R02`, `R03`, §5.1):**
  - Giữ nguyên 100% hình học hiện hành (`earRadiusMm = 5` trong `dieCut.ts`, `viewBox` của 18 `frame-*.svg`, lỗ treo `Ø4 mm`).
  - Tính pure-function tách bạch: kích thước biên cắt miếng mica gồm tai treo (`finishedBoundsMm`, chú thích chưa chốt B02), kích thước vùng in artwork thực (`artworkBoundsMm`), thông số lỗ treo & tai treo (`holeDiameterMm = 4`, tâm `(cx, cy) mm`, đường kính ngoài tai hiện hành & bề dày thành tai ước lượng kèm đối chiếu trung thực với SOP dự kiến `8 mm` — chờ chốt B04/B12), độ dày mica (`material.thicknessMm`), và thông số viền cắt (die-cut báo `borderMm` thực; frame báo trung thực `cutBorderPx` theo `printScale` mà không suy đoán `20 px = 2 mm`).
  - Tính **Effective Source DPI** độc lập cho Mặt trước và Mặt sau (khi `acrylicId === "clear"` và `backMode === "custom"`) từ kích thước pixel gốc thực (`naturalWidth × naturalHeight`) và vùng in thực theo `mm` sau `transform.scale`, áp dụng ngưỡng nháp (`>= 250 DPI` chấp nhận mức tham khảo nháp / `150–249 DPI` cảnh báo / `< 150 DPI` lỗi kỹ thuật nháp) và nêu rõ upsampling không làm tăng chất lượng ảnh nguồn.
- **Lớp kiểm tra kỹ thuật 2D cô lập (`Layer Inspection`, `R14`) & phân tích Mask mực trắng nháp (`R07`):**
  - Tách read-only pure layout helper từ `render2d.ts` để chia sẻ đúng phép chiếu `(frameX, frameY, pxPerUnit, mmPerUnit, holeX, holeY)` mà không làm thay đổi một pixel nào của `renderKeychain2d`, `renderShowcasePng` (6 PNG showcase), `renderCustomerProofPng` (Bản duyệt 2 mặt) hay `render3dTexture`.
  - Vẽ 4 lớp overlay bật/tắt độc lập trên một `<canvas>` overlay 2D tách biệt (chỉ kích hoạt khi bật chế độ kiểm tra kỹ thuật, mặc định **TẮT** lúc vào trang): **Đường cắt (`cutPath`)**, **Lỗ treo & tai (`hole`)**, **Mask mực trắng nháp (`whiteMask`)**, và **Hướng mặt (`orientation`)**. Mọi trạng thái bật/tắt lớp là transient UI state, không mutate `KeychainConfig` v1 và không bump fingerprint/revision.
  - Phân tích `whiteMask` bằng offscreen Canvas 2D giới hạn kích thước (`<= 512 px`) theo alpha thực của artwork: tôn trọng vùng trong suốt có chủ ý (`alpha = 0`), phân biệt pixel màu trắng đục (`#ffffff, alpha = 255`) với vùng rỗng, thống kê pixel bán trong suốt (`1 <= alpha <= 249`), loại trừ lỗ treo `Ø4 mm`, tôn trọng đủ 5 `backMode`, và tái dùng chính buffer alpha đã chiếu để kiểm tra va chạm lỗ treo với artwork (`HOLE_ART_COLLISION`).
- **Pure Preflight Engine gắn Revision & Ranh giới không chặn luồng khách (`R08`, §10):**
  - Xây pure engine `evaluateTechnicalPreflight` gắn `(profileId, profileRevision, approval: "unapproved-draft", designRevision, geometryRevision, activeVariantId)` xuất 12 mã cốt lõi có dữ liệu thực ở Phase 4: `PROFILE_UNAPPROVED`, `UNAPPROVED_CATALOG_VARIANT`, `DEMO_SAMPLE_ACTIVE`, `ART_MISSING`, `GEOMETRY_PENDING`, `CONTOUR_DEGENERATE`, `ART_OPAQUE_DIECUT`, `SOURCE_DPI_LOW`, `HOLE_CLEARANCE`, `HOLE_ART_COLLISION`, `BACK_ORIENTATION_UNCONFIRMED`, `WHITE_MASK_EMPTY`.
  - Tách biệt 100% khỏi `getExportBlocker`: mọi `error`/`warning`/`info` của preflight Phase 4 **tuyệt đối không chặn** xem 2D/3D, `Xuất PNG`, `Tải bản duyệt 2 mặt`, lưu link `?design=<id>`, hay so sánh A/B.
  - Khi so sánh A/B đang bật, giữ trạng thái mở kiểm tra kỹ thuật khi đổi `A ↔ B` và cập nhật tức thì thông số/overlay cho phương án đang chọn kèm guard `(requestId, designRevision, geometryRevision, activeVariantId, activeView)` để hủy kết quả async cũ; giữ `VariantCompareDialog` sạch (không dính overlay kỹ thuật, `0` WebGL canvas).
- **Lối vào Progressive Disclosure, Mobile Ergonomics & WCAG AA (`>= 4.5:1`):**
  - Thêm nút bật/tắt gọn **`"Kỹ thuật (nháp)"`** (mặc định TẮT) trên thanh utility phía trên sân khấu (cùng hàng `VariantCompareBar`), mở khu vực kiểm tra collapsible trên desktop và Bottom Sheet `<= 48vh` có nút `Đóng` + restore focus trên mobile, bảo toàn 5 panels desktop (`01..05`), `60vh` mobile preview, 4 nút launcher mobile, không fixed sticky footer, `>= 44×44` CSS px touch targets và `0` horizontal overflow trên `360×800` & `390×844`.
  - Hỗ trợ mở bảng kiểm tra ngay khi đang ở 3D kèm nút chuyển 1-click sang 2D để xem lớp overlay; vẽ nét kép có halo tương phản + chip tối `>= 4.5:1` trên cả 3 nền (`Dark` / `Neutral` / `Light`), tránh trục dọc trên cùng của khoen/dây móc và không chỉ dựa vào màu sắc.
- **Non-goals giữ cho Phase 5–6:** Không xuất gói xưởng ZIP / laser SVG / print-ready PNG / PSD / manifest; không đổi hình học `earRadiusMm = 5` hay cho kéo di chuyển lỗ treo; không làm full bleed / gloss / AI cutout ONNX / pricing / MOQ / checkout; không thêm dependency mới hay analytics event mới; không sửa các file Customer Proof Phase 3 (`proofMetadata.ts`, `renderProof.ts`, `CustomerProofDialog.tsx`); không deploy Cloudflare.

## Capabilities

### New Capabilities
- None

### Modified Capabilities
- `keychain-preview-experience`: Bổ sung các yêu cầu Kiểm tra kỹ thuật nháp dùng `workshopProfile` gắn nhãn `unapproved-draft` (đo kích thước mm tách bạch tọa độ + Effective Source DPI, lớp overlay 2D cô lập + phân tích white mask theo alpha thực, preflight engine 12 mã cốt lõi gắn revision không chặn luồng khách, đồng bộ A/B + revision guard, và lối vào Progressive Disclosure đạt WCAG AA trên cả 3 backdrop và desktop/mobile).

## Impact

- **Domain & Pure Utilities mới (frontend-only, zero new dependencies):**
  - `data/keychain/workshopProfiles.ts` (versioned `KeychainWorkshopProfile` draft)
  - `components/keychain-builder/inspection/` (pure modules: `dimensions.ts`, `whiteMask.ts`, `preflight.ts`, `overlay2d.ts`, `useTechnicalInspection.ts`, và UI components `TechnicalInspectionPanel.tsx` / `TechnicalOverlayCanvas.tsx`)
- **Minimal scoped integration edits:**
  - `components/keychain-builder/render/render2d.ts` (chỉ tách read-only pure layout helper `computeKeychain2dLayout` để dùng chung tọa độ; giữ nguyên 100% chữ ký và pixel render của `renderKeychain2d`)
  - `components/keychain-builder/preview/Preview2D.tsx` (mount optional `<TechnicalOverlayCanvas>` chỉ khi bật chế độ kỹ thuật)
  - `components/keychain-builder/controls/VariantCompareBar.tsx` (bổ sung nút bật/tắt gọn `"Kỹ thuật (nháp)"` tách biệt trên thanh utility)
  - `components/keychain-builder/KeychainBuilder.tsx` (nối transient state kiểm tra kỹ thuật, collapsible desktop panel, mobile Bottom Sheet `<= 48vh`, A/B + revision guard)
- **Tests & QA:** `scripts/tests/keychain-technical-inspection.test.mjs`, cập nhật kiểm định trong `scripts/test-keychain-browser.mjs`, và bộ 4 fixture tổng hợp sắc nét phục vụ kiểm định ảnh thật trên Chromium.
- **Preserved contracts (zero breaking changes):** `components/keychain-builder/types.ts` (`KeychainConfig` v1), `utils/keychain/requestFingerprint.ts`, `utils/keychain/snapshotConfig.ts`, `api-client/keychain.ts`, `data/keychain/catalog.ts`, `components/keychain-builder/render/renderPng.ts`, `components/keychain-builder/render/renderProof.ts`, `components/keychain-builder/render/proofMetadata.ts`, `components/keychain-builder/CustomerProofDialog.tsx`, `utils/keychainAnalytics.ts`, `store/` (`inut-lighters-cart`), và `public/keychain/3d/*` (SHA-256 unchanged). Không deploy Cloudflare.
