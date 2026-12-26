# Checklist & Runbook Nghiệm Thu Vật Lý Xưởng Móc Khóa Mica — INUT Design

**Trạng thái hiện hành:** `READY_FOR_PHYSICAL_FACTORY_SIGN_OFF`  
**Hồ sơ rollout mặc định:** `DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT` (`approval: "unapproved-draft"`, `releaseStatus: "INTERNAL_DRAFT_ONLY"`)  
**Tiến độ bằng chứng vật lý:** **`0/13` mục `B01–B13` đã xác nhận (`pending`, `evidence: null`)**  
**Thiết bị di động vật lý chờ kiểm chứng:** **`PENDING` — `iOS Safari`, `Android Chrome`**

> [!IMPORTANT]
> Tuyệt đối không nâng `approval` từ `"unapproved-draft"` lên `"approved"` hoặc bật mở xuất sản xuất đại trà khi chưa có đủ **13/13** bằng chứng vật lý thật, hợp lệ, không chứa placeholder/PII/URL công khai và đủ chữ ký **Operator + Owner**.

---

## 1. Sinh gói Test-Pack 5 kịch bản (chỉ xuất dưới `test-results/`)

Chạy lệnh sau để tạo lặp lại 5 gói ZIP chuẩn tổng hợp INUT và tự kiểm định bằng `verifyPilotZipArchive` + `unzip -t`:

```bash
node scripts/generate-keychain-workshop-test-pack.mjs
```

Thư mục đầu ra mặc định (đã gitignore, **không bao giờ** ghi vào `public/` hay commit vào git):
`test-results/keychain-workshop-test-pack/`

Gồm 5 gói ZIP + `test-pack-summary.json` + `test-pack-checklist.md` (lưu ý: các ca die-cut trong test-pack tổng hợp dùng đường path dựng tay `synthetic-hand-authored-test-pack-v1` để kiểm định pipeline RIP/ZIP, tách biệt hoàn toàn với đường cắt thật do worker trình duyệt `die-cut-offset-cubic-r4-v2` sinh ra):
1. `case-01-diecut-alpha-white-semi` — Die-cut ảnh PNG có kênh alpha, vùng trắng đục & bán trong suốt.
2. `case-02-frame-heart-custom-back` — Khung `heart` (`viewBox` gốc khác `(0, 0)`) + mặt sau `custom` bất đối xứng.
3. `case-03-frame-white-backing` — Khung chuẩn chế độ `backMode: "white"` (`solid-fill-backing-draft`).
4. `case-04-diecut-mirror-front` — Die-cut chế độ `backMode: "mirror-front"` in 2 mặt.
5. `case-05-variant-b-comparison` — Biến thể B trong đối chiếu A/B (`designRevision` khác A).

---

## 2. Quy trình kiểm tra vector cắt Laser (`cut/cutline.svg` — `B04`, `B08`, `B12`)

1. Nhập `cut/cutline.svg` vào **RDWorks / LightBurn / CorelDRAW** (chọn đúng đơn vị `mm`, **tắt tự động co giãn khi nhập**).
2. Xác nhận:
   - Kích thước bao tổng khớp `manifest.json → geometry.finishedBoundsMm` (sai số nhập phần mềm `<= 0.05 mm`).
   - Nhóm `<g id="cut-outer">` chỉ có **1 đường biên ngoài** (không cắt đúp lỗ treo).
   - Nhóm `<g id="cut-hole">` có đúng **1 lỗ tròn `Ø4.0 mm`** tại tâm khớp `geometry.hole`.
   - Quy ước nét hiện hành là nét đen `#000000`, `0.1 mm`, **chưa bù kerf** (`kerfCompensationApplied: false`). Chốt màu/stroke/kerf chuẩn máy cắt của xưởng (**B08**).
   - Đo thành tai treo giữa mép ngoài tai và mép lỗ `Ø4 mm` (**B04**, **B12**: xác nhận tai nháp danh nghĩa `Ø8 mm` / `earRadiusMm = 4` với thành tai `~2 mm` và khoảng hở mép lỗ tới hình in `>= 0.50 mm` trên bản `die-cut-offset-cubic-r4-v2` — vẫn `unapproved-draft` chờ duyệt xưởng).

---

## 3. Quy trình kiểm tra Raster & Mực trắng RIP UV (`print/*.png` — `B05`, `B06`, `B10`)

1. Nhập `print/front.png`, `print/white-mask.png` (và `print/back.png`, `print/white-mask-back.png` nếu in 2 mặt) vào phần mềm RIP UV.
2. **Không dùng** `preview/proof.png` làm lớp in RIP (chỉ để đối chiếu trực quan).
3. Xác nhận:
   - Độ phân giải nhúng `pHYs` = `300 DPI` (`11811 px/m`), kích thước px khớp `manifest.json → raster.pixelWidth × pixelHeight`.
   - Gốc `(0, 0)` của raster chồng khít lên gốc `(0, 0)` của `cut/cutline.svg`.
   - **B05**: Xác nhận ngưỡng DPI nguồn tối thiểu cho từng kích thước (nháp: `>= 250` đạt tham khảo, `150–249` cảnh báo, `< 150` chặn pilot).
   - **B06**: Xác nhận cực tính `white-mask*.png` (`#ffffff` đặc trên nền trong suốt), ngưỡng alpha `16`, xử lý vùng bán trong suốt, chế độ `backMode: "white"` (phủ kín biên cắt trừ lỗ), và dùng chung hay tách mask cho in 2 mặt.
   - **B10**: So sánh sai màu in thử trên phôi mica thực tế so với bản duyệt khách.

---

## 4. Quy trình đo thước cặp, lắp khoen & hướng chữ (`B01`, `B02`, `B03`, `B07`, `B09`)

1. In & cắt tối thiểu 1 bộ mẫu cho đủ các nhóm: mica trong `3/4/5 mm`, khung có sẵn, die-cut, `backMode: "white"`, `mirror-front` và `custom`.
2. Dùng thước cặp điện tử đo:
   - **B01**: Độ dày phôi mica thực tế so với danh nghĩa `3 / 4 / 5 mm`.
   - **B02**: Cạnh dài gồm tai treo so với `sizeCm * 10` mm (chốt chuẩn kích thước công bố bán hàng).
   - **B03**: Độ rộng viền trong/viền cắt thực tế sau khi bù kerf.
   - **B07**: Chiều lật mặt sau khi nhìn xuyên qua mica (`mirror-front` và `custom` có chữ `INUT F→` / `BACK B→`).
   - **B09**: Lắp thử khoen/móc treo (`ring-01`..`ring-10`), đảm bảo khoen xoay tự do không kẹt thành tai treo.

---

## 5. Bảng ký duyệt `B01–B13` (khớp schema `WorkshopBlockerEvidence`)

Mỗi mục khi chuyển từ `pending` → `verified` trong `data/keychain/workshopRollout.ts` bắt buộc có đủ 6 trường hợp lệ (ngày ISO `YYYY-MM-DD`, **không** placeholder `TBD`/`TODO`/`mock`/`fake`/`pending`, **không** email/số điện thoại cá nhân, **không** URL công khai hoặc `?design=`):

| Mã | Nhóm | Nội dung nghiệm thu | Trạng thái hiện tại | Ngày ISO | Operator | Owner | Phần mềm & Phiên bản | Tóm tắt số đo | Mã lưu trữ nội bộ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B01 | geometry | Độ dày phôi mica thực tế (3/4/5 mm) | `pending` | — | — | — | — | — | — |
| B02 | geometry | Chuẩn đo kích thước bán hàng (gồm/không gồm tai) | `pending` | — | — | — | — | — | — |
| B03 | geometry | Biên an toàn & viền trong/ngoài đường cắt | `pending` | — | — | — | — | — | — |
| B04 | geometry | Kích thước tai treo & khoảng hở lỗ Ø4 mm | `pending` | — | — | — | — | — | — |
| B05 | raster-ink | Ngưỡng DPI nguồn in UV thực tế | `pending` | — | — | — | — | — | — |
| B06 | raster-ink | Cực tính mask mực trắng & bán trong suốt | `pending` | — | — | — | — | — | — |
| B07 | raster-ink | Chiều lật mặt sau (mirror-front/custom) | `pending` | — | — | — | — | — | — |
| B08 | cutter-format | Màu/độ dày nét & bù kerf máy cắt laser | `pending` | — | — | — | — | — | — |
| B09 | raster-ink | Hướng gắn khoen & đọc chữ trên phôi mica | `pending` | — | — | — | — | — | — |
| B10 | cutter-format | Chuẩn nhập SVG/PNG & sai màu RIP UV | `pending` | — | — | — | — | — | — |
| B11 | rollout-signoff | Quyền phát hành & quy trình lưu trữ nội bộ | `pending` | — | — | — | — | — | — |
| B12 | geometry | Nghiệm thu tai treo nháp `Ø8 mm` (`earRadiusMm = 4`, `die-cut-offset-cubic-r4-v2`) với chuẩn xưởng | `pending` | — | — | — | — | — | — |
| B13 | rollout-signoff | Nghiệm thu in/cắt thực tế & chữ ký xưởng | `pending` | — | — | — | — | — | — |

### Kiểm chứng thiết bị di động vật lý

| Thiết bị / Trình duyệt | Nội dung kiểm tra | Trạng thái | Ghi chú |
| --- | --- | --- | --- |
| iOS Safari (thiết bị thật) | Tải ảnh, 2D/3D, Bottom Sheet `<= 48vh`, tải proof/ZIP pilot `?pilot=1` | **`PENDING`** | Chưa có biên bản kiểm thử thiết bị thật |
| Android Chrome (thiết bị thật) | Tải ảnh, 2D/3D, Bottom Sheet `<= 48vh`, tải proof/ZIP pilot `?pilot=1` | **`PENDING`** | Chưa có biên bản kiểm thử thiết bị thật |

---

## 6. Runbook Rollback / Kill-Switch 1 bước

Biến môi trường điều khiển duy nhất: `NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE` (`off | internal-pilot | approved-profile`).

- **Tắt khẩn cấp (Kill-Switch 1 bước):**
  1. Đặt `NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE=off`.
  2. Build lại / khởi động lại deployment theo quy trình vận hành được Owner phê duyệt.
  3. Xác nhận cả `/builder/keychain` lẫn `/builder/keychain?pilot=1` đều **ẩn 100%** UI pilot/rollout (`0 KB` chunk `pilot/*`), trong khi 2D/3D preview, 6 PNG showcase, Customer Proof 2 mặt, `?design=<id>`, `?legacy3d=1`, A/B comparison và giỏ hàng `inut-lighters-cart` hoạt động bình thường.
- **Bảo vệ fail-closed:**
  - Giá trị env sai chính tả hoặc không xác định tự động khóa về `"off"`.
  - Đặt `"approved-profile"` khi hồ sơ còn `"unapproved-draft"` hoặc thiếu bất kỳ mục `B01–B13` hợp lệ nào sẽ tự động khóa cứng (`LOCKED_PENDING_FACTORY_SIGN_OFF`, `productionExportAllowed: false`).
  - Không có query param hay biến môi trường nào được phép vượt qua cổng `B01–B13`.
