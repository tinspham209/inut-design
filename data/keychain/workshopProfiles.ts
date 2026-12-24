export type WorkshopProfileApproval = "unapproved-draft";

export type WorkshopBlockerId =
	| "B01"
	| "B02"
	| "B03"
	| "B04"
	| "B05"
	| "B06"
	| "B07"
	| "B08"
	| "B09"
	| "B10"
	| "B11"
	| "B12"
	| "B13";

export type KeychainWorkshopProfile = {
	readonly id: string;
	readonly revision: string;
	readonly approval: WorkshopProfileApproval;
	readonly labelVi: string;
	readonly disclaimerVi: string;
	readonly holeDiameterMm: number;
	readonly sopTargetOuterLugWidthMm: number;
	readonly minLigamentMm: number;
	readonly recommendedClearBorderMm: Readonly<{ min: number; max: number }>;
	readonly supportedSizeRangeMm: Readonly<{ min: number; max: number }>;
	readonly supportedThicknessMm: readonly number[];
	readonly printTargetDpi: number;
	readonly warnSourceDpi: number;
	readonly errorSourceDpi: number;
	readonly silhouetteAlphaThreshold: number;
	readonly whiteMaskAlphaThreshold: number;
	readonly semiTransparentAlphaMax: number;
	readonly whiteMaskMaxAnalysisPx: number;
	readonly unresolvedBlockers: readonly WorkshopBlockerId[];
	readonly thresholdSources: Readonly<{
		holeAndLug: string;
		borderAndLigament: string;
		sizeAndThickness: string;
		sourceDpi: string;
		alphaAndWhiteMask: string;
	}>;
};

export const DRAFT_INSPECTION_LABEL_VI = "Bản kiểm tra nháp (chưa chốt chuẩn xưởng)";

export const DRAFT_INSPECTION_DISCLAIMER_VI =
	"Chỉ dùng kiểm tra nội bộ theo hồ sơ nháp (chưa chốt B01–B13 với xưởng). Không chặn xem trước, xuất PNG hay bản duyệt khách.";

export const DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT: KeychainWorkshopProfile = Object.freeze({
	id: "inut-acrylic-standard-draft",
	revision: "draft-v1",
	approval: "unapproved-draft",
	labelVi: DRAFT_INSPECTION_LABEL_VI,
	disclaimerVi: DRAFT_INSPECTION_DISCLAIMER_VI,
	holeDiameterMm: 4,
	sopTargetOuterLugWidthMm: 8,
	minLigamentMm: 1.5,
	recommendedClearBorderMm: Object.freeze({ min: 1.5, max: 2.0 }),
	supportedSizeRangeMm: Object.freeze({ min: 30, max: 100 }),
	supportedThicknessMm: Object.freeze([3, 4, 5]),
	printTargetDpi: 300,
	warnSourceDpi: 250,
	errorSourceDpi: 150,
	silhouetteAlphaThreshold: 16,
	whiteMaskAlphaThreshold: 16,
	semiTransparentAlphaMax: 249,
	whiteMaskMaxAnalysisPx: 512,
	unresolvedBlockers: Object.freeze([
		"B01",
		"B02",
		"B03",
		"B04",
		"B05",
		"B06",
		"B07",
		"B08",
		"B09",
		"B10",
		"B11",
		"B12",
		"B13",
	] as const),
	thresholdSources: Object.freeze({
		holeAndLug: "SOP 11/2026 & geometry hiện hành (lỗ Ø4 mm; tai SOP dự kiến 8 mm — chờ chốt B04/B12)",
		borderAndLigament: "Keychain Technical Spec v2 §5/§8.3 (viền khuyến nghị 1.5–2.0 mm, thành tai tối thiểu 1.5 mm — chờ chốt B03/B04)",
		sizeAndThickness: "Builder catalog hiện hành (3–10 cm gồm tai treo, mica 3–5 mm — chờ chốt B01/B02)",
		sourceDpi: "SOP nháp (đích in 300 DPI; nguồn >= 250 DPI tham khảo đạt, 150–249 cảnh báo, < 150 lỗi nháp — chờ chốt B05)",
		alphaAndWhiteMask: "Quy ước nháp RIP mực trắng (ngưỡng alpha 16, bán trong suốt 1..249 — chờ chốt B06)",
	}),
});
