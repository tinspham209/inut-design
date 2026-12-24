# Proposal

## Why

Khách hàng và sales trao đổi mẫu móc khóa qua Zalo, Facebook hoặc email hiện chỉ tải được ảnh PNG từng mặt đơn lẻ từ `/builder/keychain`, khiến người nhận phải hỏi lại về mặt sau, kích thước, chất liệu, độ dày và khoen móc trước khi chốt mẫu. Bổ sung **Bản duyệt mẫu 2 mặt INUT (Customer Proof Sheet)** cho phép tải nhanh một ảnh duyệt mẫu hoàn chỉnh, trung thực, dễ đọc trên màn hình chat di động mà vẫn giữ nguyên toàn bộ 6 biến thể PNG showcase và liên kết `?design=<id>` cũ.

## What Changes

- Bổ sung hành động **"Tải bản duyệt 2 mặt"** tại Panel `05 · Xuất file` trên desktop và vùng Export tự nhiên trên mobile (mở modal xem trước Bản duyệt 2 mặt trước khi tải), bảo toàn thứ tự 5 panel desktop, `60vh` mobile preview, `<= 48vh` Bottom Sheet, không sticky footer và touch target `>= 44×44 CSS px`.
- Tạo bộ dựng ảnh **Customer Proof Sheet** 2D thuần (offscreen `<canvas>`, `0` phụ thuộc WebGL `<Canvas>`) xuất định dạng **PNG** (kích thước cố định ~`1600×1060` px hoặc `1600×1120` px) trên nền sáng trung tính `#eef1f5`:
  - Luôn hiển thị **Mặt trước và Mặt sau cạnh nhau cùng tỷ lệ** cho đủ 5 chế độ mặt sau (`through-acrylic`, `mirror-front`, `custom`, `white`, opaque `material`).
  - Hiển thị bảng thông số trung thực chỉ lấy từ `KeychainConfig` và `data/keychain/catalog.ts`: tên phương án khi bật A/B (`Phương án A` / `Phương án B`), dáng/khung hoặc `Cắt theo ảnh`, `sizeCm` ghi nhãn trung thực là cỡ chọn tham khảo (`tham khảo, chưa chốt chuẩn thành phẩm B02`), chất liệu mica và độ dày, khoen móc ghi nhãn minh họa, chế độ mặt sau tiếng Việt rõ ràng, và mã tham chiếu cục bộ/thời điểm tạo — **không** giá, **không** MOQ, **không** hứa hẹn sản xuất, **không** URL chứa quyền truy cập hay PII.
  - Gắn header gọn `INUT Design · Bản duyệt mẫu 2 mặt` và nhãn nổi bật `ẢNH MÔ PHỎNG TRAO ĐỔI MẪU — KHÔNG DÙNG LÀM FILE IN / CẮT MÁY` bên ngoài artwork (không đóng watermark đè lên artwork).
- Áp dụng **thuần local-only** khi tải bản duyệt (`0` upload media, `0` lưu snapshot `?design=<id>` tự động), giữ nguyên luồng `"Xuất PNG"` cho người dùng cần link chia sẻ `?design=<id>`.
- Áp dụng `exportBlocker` hiện hành cho mẫu demo cục bộ (`isDemoSample`), thiếu ảnh mặt trước, thiếu ảnh `backCustom` hoặc đang `dieCutPending`, kèm điều hướng khắc phục trực tiếp và `0` analytics/server write cho mẫu demo.
- Bảo đảm an toàn bất đồng bộ với `designRevision` + `requestId` guard (hủy/bỏ kết quả cũ nếu đổi cấu hình hoặc chuyển `A ↔ B` trong lúc render), chỉ render/tải cho phương án đang chọn khi bật so sánh A/B, và ghi nhận telemetry không PII qua `trackKeychainAction("keychain_export", { variant: "customer-proof", result })` chỉ sau khi tải thực tế thành công hoặc lỗi.
- Thực hiện 2 hạng mục polish nhỏ chuyển tiếp từ Phase 2B (`P3-1` và `P3-2`): chuyển tạo geometry/material của `BallChainModel3D.tsx` sang vòng đời an toàn dưới `reactStrictMode: true` với fixed max capacity cho `InstancedMesh`, và đồng bộ header metadata cùng tiêu đề §4 trong `docs/keychain-3d-asset-provenance.md`.

## Capabilities

### New Capabilities
- None

### Modified Capabilities
- `keychain-preview-experience`: Bổ sung yêu cầu xuất Bản duyệt mẫu 2 mặt local-only (bố cục hai mặt cùng tỷ lệ bằng renderer 2D thuần, thông số trung thực chưa chốt B02, nhãn mô phỏng không watermark đè artwork, chặn mẫu demo/thiếu ảnh, revision/requestId guard, tích hợp active variant A/B, bảo toàn layout mobile/desktop và analytics allowlist).

## Impact

- **UI & Render (frontend-only):** `components/keychain-builder/KeychainBuilder.tsx`, `components/keychain-builder/render/` (pure metadata/layout helpers + offscreen proof renderer), và component modal xem trước bản duyệt mới (ví dụ `CustomerProofDialog.tsx`).
- **Phase 2B carry-over polish:** `components/keychain-builder/preview/BallChainModel3D.tsx` và `docs/keychain-3d-asset-provenance.md`.
- **Tests & QA:** `scripts/tests/keychain-*.test.mjs` và `scripts/test-keychain-browser.mjs`.
- **Preserved contracts (zero breaking changes):** `KeychainConfig` v1 (`components/keychain-builder/types.ts`), `renderShowcasePng` (6 biến thể PNG showcase cũ), `?design=<id>`, `utils/keychain/requestFingerprint.ts`, `utils/keychain/snapshotConfig.ts`, `api-client/keychain.ts`, `data/keychain/catalog.ts`, `utils/keychainAnalytics.ts`, `store/` (`inut-lighters-cart`), và `public/keychain/3d/*` (SHA-256 unchanged). Không deploy Cloudflare.
