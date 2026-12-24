import { FRAMES, RINGS } from "@/data/keychain/catalog";
import {
	DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
	type KeychainWorkshopProfile,
} from "@/data/keychain/workshopProfiles";
import type { FrameSvgData } from "../geometry/frameSvg";
import type { DieCutStatus } from "../hooks/useDieCutGeometry";
import type { ImageAlphaKind } from "../image/inputSelection";
import type { VariantSlotId } from "../image/variantComparison";
import type { RenderSide } from "../render/render2d";
import type { KeychainConfig } from "../types";
import type { EffectiveSourceDpiReport, PhysicalDimensionsReport } from "./dimensions";
import type { WhiteMaskAnalysisResult } from "./whiteMask";

export type TechnicalPreflightSeverity = "error" | "warning" | "info";

/** Strictly the 12 evidence-backed core preflight codes for Phase 4. */
export type TechnicalPreflightCode =
	| "PROFILE_UNAPPROVED"
	| "UNAPPROVED_CATALOG_VARIANT"
	| "DEMO_SAMPLE_ACTIVE"
	| "ART_MISSING"
	| "GEOMETRY_PENDING"
	| "CONTOUR_DEGENERATE"
	| "ART_OPAQUE_DIECUT"
	| "SOURCE_DPI_LOW"
	| "HOLE_CLEARANCE"
	| "HOLE_ART_COLLISION"
	| "BACK_ORIENTATION_UNCONFIRMED"
	| "WHITE_MASK_EMPTY";

export type TechnicalPreflightIssue = {
	code: TechnicalPreflightCode;
	severity: TechnicalPreflightSeverity;
	targetFace?: "front" | "back" | "both";
	messageVi: string;
	remediationVi: string;
	actual?: string;
	threshold?: string;
	blockerRef?: string;
};

export type TechnicalPreflightStatus =
	| "draft-errors"
	| "draft-warnings"
	| "draft-ok-unapproved";

export type TechnicalPreflightReport = {
	profileId: string;
	profileRevision: string;
	approval: KeychainWorkshopProfile["approval"];
	designRevision: number;
	geometryRevision: number;
	activeVariantId: VariantSlotId;
	activeView: RenderSide;
	status: TechnicalPreflightStatus;
	counts: { error: number; warning: number; info: number };
	issues: TechnicalPreflightIssue[];
};

export type TechnicalPreflightInput = {
	config: KeychainConfig;
	profile?: KeychainWorkshopProfile;
	designRevision: number;
	geometryRevision: number;
	activeVariantId: VariantSlotId;
	activeView: RenderSide;
	isDemoSample?: boolean;
	frontAlphaKind?: ImageAlphaKind;
	frame?: FrameSvgData | null;
	dieCutStatus?: DieCutStatus;
	dieCutReady?: boolean;
	dieCutSourceStatus?: "ready" | "processing" | "error";
	dieCutError?: string;
	dimensions?: PhysicalDimensionsReport | null;
	frontDpi?: EffectiveSourceDpiReport | null;
	backDpi?: EffectiveSourceDpiReport | null;
	whiteMask?: WhiteMaskAnalysisResult | null;
};

const SEVERITY_ORDER: Record<TechnicalPreflightSeverity, number> = {
	error: 0,
	warning: 1,
	info: 2,
};

/**
 * Pure, deterministic, revision-bound technical preflight engine for Phase 4.
 * Completely decoupled from getExportBlocker — never blocks customer preview,
 * showcase PNG export, dual-face customer proof, share links, or A/B comparison.
 */
export function evaluateTechnicalPreflight(
	input: TechnicalPreflightInput,
): TechnicalPreflightReport {
	const profile = input.profile ?? DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT;
	const { config } = input;
	const issues: TechnicalPreflightIssue[] = [];

	// 1. PROFILE_UNAPPROVED — always present while workshop profile is unapproved-draft.
	issues.push({
		code: "PROFILE_UNAPPROVED",
		severity: "info",
		targetFace: "both",
		messageVi: `Đang kiểm tra theo ${profile.labelVi} (${profile.revision}). Kết quả chỉ dùng tham khảo nội bộ.`,
		remediationVi: "Đối chiếu và ký duyệt thông số B01–B13 với xưởng trước khi dùng cho file sản xuất.",
		actual: profile.approval,
		threshold: "Chờ duyệt xưởng",
		blockerRef: "B01–B13",
	});

	// 2. UNAPPROVED_CATALOG_VARIANT — demo catalog frame/ring metadata.
	const activeShape = config.shape;
	const frameRecord =
		activeShape.type === "frame"
			? FRAMES.find((item) => item.id === activeShape.frameId)
			: undefined;
	const ringRecord = RINGS.find((item) => item.id === config.ringId);
	if (frameRecord?.approval === "unapproved-demo" || ringRecord?.approval === "unapproved-demo") {
		const parts: string[] = [];
		if (frameRecord?.approval === "unapproved-demo") parts.push(`khung ${frameRecord.label}`);
		if (ringRecord?.approval === "unapproved-demo") parts.push(`móc ${ringRecord.label}`);
		issues.push({
			code: "UNAPPROVED_CATALOG_VARIANT",
			severity: "info",
			targetFace: "both",
			messageVi: `Mẫu danh mục (${parts.join(", ")}) đang gắn nhãn unapproved-demo.`,
			remediationVi: "Xác nhận lại kích thước thực tế và tồn kho phụ kiện với xưởng trước khi sản xuất.",
			actual: "unapproved-demo",
			blockerRef: "B01",
		});
	}

	// 3. DEMO_SAMPLE_ACTIVE
	if (input.isDemoSample) {
		issues.push({
			code: "DEMO_SAMPLE_ACTIVE",
			severity: "warning",
			targetFace: "front",
			messageVi: "Đang sử dụng ảnh mẫu cục bộ để xem trước.",
			remediationVi: "Chọn ảnh thật của khách để kiểm tra đúng độ phân giải và vùng in.",
			actual: "Ảnh mẫu cục bộ",
			blockerRef: "B05",
		});
	}

	// 4. ART_MISSING
	const hasFrontArt = Boolean(config.front.url);
	const needsCustomBack = config.acrylicId === "clear" && config.backMode === "custom";
	const hasBackArt = Boolean(config.backCustom?.url);
	if (!hasFrontArt) {
		issues.push({
			code: "ART_MISSING",
			severity: "error",
			targetFace: "front",
			messageVi: "Thiếu ảnh mặt trước để kiểm tra độ phân giải và mask mực trắng.",
			remediationVi: "Tải ảnh PNG, JPEG hoặc WebP cho mặt trước.",
		});
	}
	if (needsCustomBack && !hasBackArt) {
		issues.push({
			code: "ART_MISSING",
			severity: "error",
			targetFace: "back",
			messageVi: "Đang chọn mặt sau ảnh riêng nhưng chưa có ảnh mặt sau.",
			remediationVi: "Tải ảnh mặt sau hoặc chuyển sang chế độ mặt sau khác.",
		});
	}

	// 5. GEOMETRY_PENDING & 6. CONTOUR_DEGENERATE (die-cut)
	if (config.shape.type === "die-cut" && hasFrontArt) {
		const dieCutErrored =
			input.dieCutSourceStatus === "error" || input.dieCutStatus === "error";
		const dieCutPending =
			!dieCutErrored &&
			(input.dieCutSourceStatus === "processing" ||
				input.dieCutStatus === "processing" ||
				input.dieCutReady === false ||
				!input.frame);
		if (dieCutErrored) {
			issues.push({
				code: "CONTOUR_DEGENERATE",
				severity: "error",
				targetFace: "front",
				messageVi: input.dieCutError || "Không tạo được đường cắt theo ảnh hợp lệ (biên cắt rỗng hoặc nhiều mảnh rời).",
				remediationVi: "Dùng ảnh liền khối có nền trong suốt rõ ràng hoặc chuyển sang khung cố định.",
			});
		} else if (dieCutPending) {
			issues.push({
				code: "GEOMETRY_PENDING",
				severity: "warning",
				targetFace: "front",
				messageVi: "Đang tạo đường cắt theo ảnh mới nhất.",
				remediationVi: "Chờ hoàn tất tạo đường cắt để xem số đo mm và mask mực trắng chính xác.",
			});
		}
	}

	// 7. ART_OPAQUE_DIECUT
	if (config.shape.type === "die-cut" && hasFrontArt && input.frontAlphaKind === "opaque") {
		issues.push({
			code: "ART_OPAQUE_DIECUT",
			severity: "warning",
			targetFace: "front",
			messageVi: "Ảnh mặt trước có nền đặc nên đường cắt theo ảnh có thể bám sát viền chữ nhật.",
			remediationVi: "Dùng ảnh PNG đã tách nền hoặc chuyển sang khung cố định để viền cân đối hơn.",
			actual: "Nền đặc (opaque)",
			threshold: "PNG nền trong suốt",
		});
	}

	// 8. SOURCE_DPI_LOW (independent front & custom back)
	const pushDpiIssue = (report: EffectiveSourceDpiReport | null | undefined, targetFace: "front" | "back") => {
		if (!report || report.status === "ok") return;
		const faceLabel = targetFace === "back" ? "mặt sau" : "mặt trước";
		const severity: TechnicalPreflightSeverity = report.status === "error" ? "error" : "warning";
		const thresholdLabel =
			report.status === "error"
				? `< ${profile.errorSourceDpi} DPI (lỗi nháp)`
				: `${profile.errorSourceDpi}–${profile.warnSourceDpi - 1} DPI (cảnh báo nháp)`;
		issues.push({
			code: "SOURCE_DPI_LOW",
			severity,
			targetFace,
			messageVi: `Độ phân giải nguồn ${faceLabel} thấp (~${report.effectiveDpi} DPI ở kích thước in ${report.drawnWidthMm.toFixed(1)}×${report.drawnHeightMm.toFixed(1)} mm). Phóng lớn file xuất không làm ảnh gốc nét hơn.`,
			remediationVi: `Cung cấp ảnh ${faceLabel} độ phân giải cao hơn (mục tiêu tham khảo ${profile.printTargetDpi} DPI) hoặc giảm kích thước móc khóa / scale ảnh.`,
			actual: `${report.effectiveDpi} DPI (${report.naturalWidth}×${report.naturalHeight} px)`,
			threshold: thresholdLabel,
			blockerRef: "B05",
		});
	};
	pushDpiIssue(input.frontDpi, "front");
	if (needsCustomBack) {
		pushDpiIssue(input.backDpi, "back");
	}

	// 9. HOLE_CLEARANCE (truthful contrast against SOP 8 mm target & min ligament 1.5 mm)
	if (input.dimensions) {
		const { holeMetrics } = input.dimensions;
		if (!holeMetrics.lugMatchesSopTarget || !holeMetrics.ligamentMeetsDraftMin) {
			issues.push({
				code: "HOLE_CLEARANCE",
				severity: "warning",
				targetFace: "both",
				messageVi: holeMetrics.ligamentMeetsDraftMin
					? `Tai treo hiện tại (~${holeMetrics.outerLugWidthMm.toFixed(1)} mm) chênh lệch với SOP dự kiến ${holeMetrics.sopTargetOuterLugWidthMm} mm.`
					: `Thành tai quanh lỗ treo (~${holeMetrics.ligamentMm.toFixed(1)} mm) nhỏ hơn mức tối thiểu nháp ${profile.minLigamentMm} mm.`,
				remediationVi: "Giữ nguyên hình học hiện tại và chờ xưởng chốt kích thước tai/lỗ chính thức (B04/B12).",
				actual: `Tai ~${holeMetrics.outerLugWidthMm.toFixed(1)} mm · Lỗ Ø${holeMetrics.diameterMm.toFixed(1)} mm`,
				threshold: `SOP dự kiến ${holeMetrics.sopTargetOuterLugWidthMm} mm · Thành tai >= ${profile.minLigamentMm} mm`,
				blockerRef: "B04/B12",
			});
		}
	}

	// 10. HOLE_ART_COLLISION (from pre-punch alpha buffer)
	if (input.whiteMask?.holeArtCollision) {
		const pct = (input.whiteMask.holeCollisionPixelRatio * 100).toFixed(1);
		issues.push({
			code: "HOLE_ART_COLLISION",
			severity: "warning",
			targetFace: input.whiteMask.side,
			messageVi: `Artwork đang lấn vào vùng lỗ treo Ø${profile.holeDiameterMm} mm (${pct}% điểm ảnh trong lỗ có alpha >= ${profile.whiteMaskAlphaThreshold}).`,
			remediationVi: "Kéo/thu nhỏ artwork xuống dưới hoặc kiểm tra xem chi tiết đó có được phép bị đục lỗ không.",
			actual: `${input.whiteMask.holeCollisionPixelCount} px (${pct}%)`,
			threshold: "0 px trong lỗ Ø4 mm",
			blockerRef: "B04",
		});
	}

	// 11. BACK_ORIENTATION_UNCONFIRMED
	if (
		config.acrylicId === "clear" &&
		(config.backMode === "through-acrylic" ||
			config.backMode === "mirror-front" ||
			config.backMode === "custom")
	) {
		issues.push({
			code: "BACK_ORIENTATION_UNCONFIRMED",
			severity: "info",
			targetFace: "back",
			messageVi: "Chiều lật mặt sau và lớp mực mặt sau đang theo quy ước mô phỏng, chưa chốt chuẩn máy in xưởng.",
			remediationVi: "Xác nhận mẫu in thử 2 mặt (đặc biệt khi có chữ bất đối xứng) trước khi sản xuất hàng loạt.",
			actual: config.backMode,
			blockerRef: "B07/B09",
		});
	}

	// 12. WHITE_MASK_EMPTY
	const activeHasArtwork =
		input.whiteMask?.side === "back" && needsCustomBack ? hasBackArt : hasFrontArt;
	if (
		input.whiteMask &&
		input.whiteMask.mode !== "no-ink" &&
		input.whiteMask.isEmpty &&
		(activeHasArtwork || input.whiteMask.mode === "solid-fill")
	) {
		issues.push({
			code: "WHITE_MASK_EMPTY",
			severity: "warning",
			targetFace: input.whiteMask.side,
			messageVi: "Không phát hiện pixel mực trắng nháp nằm trong vùng in (loại trừ lỗ treo).",
			remediationVi: "Kiểm tra lại độ trong suốt ảnh nguồn hoặc vị trí artwork có bị kéo ra ngoài khung cắt không.",
			actual: "0% phủ mask",
			threshold: "> 0% vùng in",
			blockerRef: "B06",
		});
	}

	issues.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

	const counts = { error: 0, warning: 0, info: 0 };
	for (const issue of issues) counts[issue.severity] += 1;

	const status: TechnicalPreflightStatus =
		counts.error > 0
			? "draft-errors"
			: counts.warning > 0
				? "draft-warnings"
				: "draft-ok-unapproved";

	return {
		profileId: profile.id,
		profileRevision: profile.revision,
		approval: profile.approval,
		designRevision: input.designRevision,
		geometryRevision: input.geometryRevision,
		activeVariantId: input.activeVariantId,
		activeView: input.activeView,
		status,
		counts,
		issues,
	};
}
