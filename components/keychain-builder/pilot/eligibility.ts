import { DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT } from "@/data/keychain/workshopProfiles";
import {
	PILOT_MAX_RASTER_PIXELS,
	PILOT_MAX_RASTER_SIDE_PX,
	type PilotEligibilityInput,
	type PilotEligibilityIssue,
	type PilotEligibilityResult,
} from "./types";
import type { BackMode } from "../types";

export function resolvePilotEffectiveBackMode(
	acrylicId: string,
	backMode: BackMode,
): BackMode {
	return acrylicId !== "clear" ? "material" : backMode;
}

/**
 * Pure helper computing planned file paths for a given material/backMode configuration.
 * Always sorted lexicographically to match ZIP archive order and manifest.files[].
 */
export function getPlannedPilotFiles(
	acrylicId: string,
	backMode: BackMode,
): string[] {
	const effectiveBackMode = resolvePilotEffectiveBackMode(acrylicId, backMode);
	const files = [
		"cut/cutline.svg",
		"manifest.json",
		"preview/proof.png",
		"print/front.png",
		"print/white-mask.png",
		"readme.txt",
	];
	if (effectiveBackMode === "mirror-front" || effectiveBackMode === "custom") {
		files.push("print/back.png");
	}
	if (effectiveBackMode === "custom" && acrylicId === "clear") {
		files.push("print/white-mask-back.png");
	}
	return files.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function computeExpectedPilotPixelSize(
	finishedWidthMm: number,
	finishedHeightMm: number,
	dpi = DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT.printTargetDpi,
): { pixelWidth: number; pixelHeight: number; withinLimits: boolean; reason?: string } {
	if (
		!Number.isFinite(finishedWidthMm) ||
		!Number.isFinite(finishedHeightMm) ||
		finishedWidthMm <= 0 ||
		finishedHeightMm <= 0 ||
		!Number.isFinite(dpi) ||
		dpi <= 0
	) {
		return {
			pixelWidth: 0,
			pixelHeight: 0,
			withinLimits: false,
			reason: "Kích thước vật lý mm không hợp lệ để tính độ phân giải xuất 300 DPI.",
		};
	}
	const pixelWidth = Math.round((finishedWidthMm * dpi) / 25.4);
	const pixelHeight = Math.round((finishedHeightMm * dpi) / 25.4);
	if (pixelWidth <= 0 || pixelHeight <= 0) {
		return {
			pixelWidth,
			pixelHeight,
			withinLimits: false,
			reason: "Kích thước pixel xuất 300 DPI bằng 0.",
		};
	}
	if (Math.max(pixelWidth, pixelHeight) > PILOT_MAX_RASTER_SIDE_PX) {
		return {
			pixelWidth,
			pixelHeight,
			withinLimits: false,
			reason: `Kích thước ảnh in (${pixelWidth}×${pixelHeight} px) vượt giới hạn an toàn ${PILOT_MAX_RASTER_SIDE_PX} px.`,
		};
	}
	if (pixelWidth * pixelHeight > PILOT_MAX_RASTER_PIXELS) {
		return {
			pixelWidth,
			pixelHeight,
			withinLimits: false,
			reason: `Tổng số pixel (${(pixelWidth * pixelHeight).toLocaleString("vi-VN")}) vượt trần bộ nhớ ${PILOT_MAX_RASTER_PIXELS.toLocaleString("vi-VN")} px.`,
		};
	}
	return { pixelWidth, pixelHeight, withinLimits: true };
}

function hasValidFrameGeometry(frame: PilotEligibilityInput["frame"]): boolean {
	if (!frame) return false;
	const [minX, minY, w, h] = frame.viewBox;
	if (![minX, minY, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return false;
	const outerPath = frame.holeAlreadyInPath ? frame.printPath : frame.cutPath;
	if (typeof outerPath !== "string" || outerPath.trim().length === 0) return false;
	if (
		!Number.isFinite(frame.hole.cx) ||
		!Number.isFinite(frame.hole.cy) ||
		!Number.isFinite(frame.hole.radiusMm) ||
		frame.hole.radiusMm <= 0
	) {
		return false;
	}
	return true;
}

/**
 * Separate, pure internal pilot eligibility gate for Phase 5.
 * Never alters Phase 4 preflight severities and never touches customer getExportBlocker.
 */
export function evaluatePilotExportEligibility(
	input: PilotEligibilityInput,
): PilotEligibilityResult {
	const profile = input.profile ?? DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT;
	const { config } = input;
	const effectiveBackMode = resolvePilotEffectiveBackMode(config.acrylicId, config.backMode);
	const needsCustomBack = config.acrylicId === "clear" && effectiveBackMode === "custom";
	const hasFrontArt = Boolean(config.front.url);
	const hasBackArt = Boolean(config.backCustom?.url);
	const plannedFiles = getPlannedPilotFiles(config.acrylicId, config.backMode);

	const hardBlocks: PilotEligibilityIssue[] = [];
	const warnings: PilotEligibilityIssue[] = [];
	const infos: PilotEligibilityIssue[] = [];

	// 1. DEMO_SAMPLE_ACTIVE (hard block)
	if (input.isDemoSample) {
		hardBlocks.push({
			code: "DEMO_SAMPLE_ACTIVE",
			severity: "block",
			targetFace: "front",
			messageVi: "Không xuất gói pilot từ ảnh mẫu cục bộ.",
			remediationVi: "Tải lên artwork thật (PNG/JPEG/WebP) trước khi tạo gói ZIP pilot nội bộ.",
			actual: "Ảnh mẫu cục bộ",
			blockerRef: "B05",
		});
	}

	// 2. ART_MISSING (hard block)
	if (!hasFrontArt) {
		hardBlocks.push({
			code: "ART_MISSING",
			severity: "block",
			targetFace: "front",
			messageVi: "Thiếu ảnh mặt trước để tạo gói pilot.",
			remediationVi: "Chọn ảnh PNG, JPEG hoặc WebP cho mặt trước.",
		});
	}
	if (needsCustomBack && !hasBackArt) {
		hardBlocks.push({
			code: "ART_MISSING",
			severity: "block",
			targetFace: "back",
			messageVi: "Đang chọn mặt sau ảnh riêng nhưng chưa có ảnh mặt sau.",
			remediationVi: "Chọn ảnh mặt sau hoặc đổi sang chế độ mặt sau khác.",
		});
	}

	// 3. GEOMETRY_PENDING & 4. CONTOUR_DEGENERATE (hard block)
	if (config.shape.type === "die-cut") {
		const dieCutErrored =
			input.dieCutSourceStatus === "error" || input.dieCutStatus === "error";
		const dieCutPending =
			!dieCutErrored &&
			(input.dieCutSourceStatus === "processing" ||
				input.dieCutStatus === "processing" ||
				input.dieCutReady === false ||
				!input.frame);
		if (dieCutErrored) {
			hardBlocks.push({
				code: "CONTOUR_DEGENERATE",
				severity: "block",
				targetFace: "front",
				messageVi:
					input.dieCutError ||
					"Đường cắt theo ảnh bị lỗi hoặc suy biến (biên rỗng / rời mảnh).",
				remediationVi: "Dùng ảnh liền khối nền trong suốt rõ ràng hoặc chuyển sang khung cố định.",
			});
		} else if (dieCutPending) {
			hardBlocks.push({
				code: "GEOMETRY_PENDING",
				severity: "block",
				targetFace: "front",
				messageVi: "Đang tạo đường cắt theo ảnh mới nhất, chưa thể đóng gói pilot.",
				remediationVi: "Chờ dựng xong đường cắt theo ảnh rồi bấm kiểm tra lại.",
			});
		} else if (!hasValidFrameGeometry(input.frame)) {
			hardBlocks.push({
				code: "CONTOUR_DEGENERATE",
				severity: "block",
				targetFace: "front",
				messageVi: "Hình học đường cắt hoặc viewBox/lỗ treo không hợp lệ.",
				remediationVi: "Tải lại ảnh hoặc chọn khung cố định hợp lệ.",
			});
		}
	} else {
		if (!input.frame) {
			hardBlocks.push({
				code: "GEOMETRY_PENDING",
				severity: "block",
				targetFace: "both",
				messageVi: "Đang tải hình học khung cố định.",
				remediationVi: "Chờ tải xong khung rồi thử lại.",
			});
		} else if (!hasValidFrameGeometry(input.frame)) {
			hardBlocks.push({
				code: "CONTOUR_DEGENERATE",
				severity: "block",
				targetFace: "both",
				messageVi: "Dữ liệu khung cố định bị thiếu đường cắt, lỗ treo hoặc viewBox không hợp lệ.",
				remediationVi: "Chọn khung khác hoặc tải lại trang.",
			});
		}
	}

	// 5. SOURCE_DPI_LOW (error severity < 150 DPI hard-blocks; warning 150-249 allowed with disclosure)
	const evaluateDpi = (
		report: PilotEligibilityInput["frontDpi"],
		targetFace: "front" | "back",
	) => {
		if (!report || report.status === "ok") return;
		const faceLabel = targetFace === "back" ? "mặt sau" : "mặt trước";
		if (report.status === "error") {
			hardBlocks.push({
				code: "SOURCE_DPI_LOW",
				severity: "block",
				targetFace,
				messageVi: `Độ phân giải nguồn ${faceLabel} quá thấp (${report.effectiveDpi} DPI < ${profile.errorSourceDpi} DPI). Chặn xuất gói pilot để tránh in mờ.`,
				remediationVi: `Dùng ảnh ${faceLabel} độ phân giải cao hơn (tham khảo >= ${profile.printTargetDpi} DPI) hoặc giảm cỡ móc khóa / scale ảnh. Luồng xuất PNG & bản duyệt khách vẫn dùng bình thường.`,
				actual: `${report.effectiveDpi} DPI (${report.naturalWidth}×${report.naturalHeight} px)`,
				threshold: `>= ${profile.errorSourceDpi} DPI`,
				blockerRef: "B05",
			});
		} else {
			warnings.push({
				code: "SOURCE_DPI_LOW",
				severity: "warning",
				targetFace,
				messageVi: `Độ phân giải nguồn ${faceLabel} ở mức cảnh báo nháp (${report.effectiveDpi} DPI, khoảng ${profile.errorSourceDpi}–${profile.warnSourceDpi - 1} DPI).`,
				remediationVi: `Có thể xuất gói pilot nội bộ để test RIP, nhưng nên thay ảnh sắc nét hơn (>= ${profile.warnSourceDpi} DPI) trước khi sản xuất thật.`,
				actual: `${report.effectiveDpi} DPI`,
				threshold: `>= ${profile.warnSourceDpi} DPI (khuyến nghị nháp)`,
				blockerRef: "B05",
			});
		}
	};
	evaluateDpi(input.frontDpi, "front");
	if (needsCustomBack) {
		evaluateDpi(input.backDpi, "back");
	}

	// 6. WHITE_MASK_EMPTY (check when front analysis is present; buildPilotPackage also checks full-res 300 DPI front mask!)
	if (
		input.whiteMask &&
		input.whiteMask.side === "front" &&
		input.whiteMask.mode !== "no-ink" &&
		input.whiteMask.isEmpty &&
		hasFrontArt
	) {
		hardBlocks.push({
			code: "WHITE_MASK_EMPTY",
			severity: "block",
			targetFace: "front",
			messageVi: "Mask mực trắng mặt trước trống (0 pixel phủ trong vùng in, trừ lỗ treo Ø4 mm).",
			remediationVi: "Kiểm tra lại alpha ảnh nguồn hoặc vị trí artwork có nằm ngoài đường cắt không.",
			actual: "0% phủ mask",
			threshold: "> 0% vùng in",
			blockerRef: "B06",
		});
	}

	// 7. Decode & Memory safety limits (hard block)
	if (input.decodeError) {
		hardBlocks.push({
			code: "SOURCE_DECODE_OR_MEMORY",
			severity: "block",
			targetFace: "both",
			messageVi: `Lỗi giải mã ảnh nguồn cục bộ: ${input.decodeError}`,
			remediationVi: "Kiểm tra lại file ảnh nguồn (hoặc tải lại nếu là ảnh từ liên kết ?design=).",
		});
	}
	if (input.memoryLimitError) {
		hardBlocks.push({
			code: "SOURCE_DECODE_OR_MEMORY",
			severity: "block",
			targetFace: "both",
			messageVi: input.memoryLimitError,
			remediationVi: "Giảm kích thước móc khóa xuống trong phạm vi hỗ trợ 3–10 cm rồi thử lại.",
		});
	} else if (input.frame && hasValidFrameGeometry(input.frame)) {
		const [, , sw, sh] = input.frame.viewBox;
		const mmPerUnit = (config.sizeCm * 10) / Math.max(sw, sh);
		const pxCheck = computeExpectedPilotPixelSize(
			sw * mmPerUnit,
			sh * mmPerUnit,
			profile.printTargetDpi,
		);
		if (!pxCheck.withinLimits) {
			hardBlocks.push({
				code: "SOURCE_DECODE_OR_MEMORY",
				severity: "block",
				targetFace: "both",
				messageVi: pxCheck.reason || "Kích thước raster 300 DPI vượt giới hạn bộ nhớ trình duyệt.",
				remediationVi: "Giảm kích thước móc khóa xuống trong phạm vi an toàn rồi thử lại.",
			});
		}
	}

	// Collect allowed draft/informational issues from Phase 4 preflight without altering their meaning.
	const seenWarningKeys = new Set(
		warnings.map((item) => `${item.code}|${item.targetFace ?? "both"}`),
	);
	const seenInfoKeys = new Set<string>();

	const pushWarning = (item: PilotEligibilityIssue) => {
		const key = `${item.code}|${item.targetFace ?? "both"}`;
		if (seenWarningKeys.has(key)) return;
		seenWarningKeys.add(key);
		warnings.push(item);
	};
	const pushInfo = (item: PilotEligibilityIssue) => {
		const key = `${item.code}|${item.targetFace ?? "both"}`;
		if (seenInfoKeys.has(key)) return;
		seenInfoKeys.add(key);
		infos.push(item);
	};

	if (input.preflight) {
		for (const issue of input.preflight.issues) {
			if (
				issue.code === "DEMO_SAMPLE_ACTIVE" ||
				issue.code === "ART_MISSING" ||
				issue.code === "GEOMETRY_PENDING" ||
				issue.code === "CONTOUR_DEGENERATE" ||
				issue.code === "WHITE_MASK_EMPTY"
			) {
				continue;
			}
			if (issue.code === "SOURCE_DPI_LOW") {
				if (issue.severity === "warning") {
					pushWarning({
						code: issue.code,
						severity: "warning",
						targetFace: issue.targetFace,
						messageVi: issue.messageVi,
						remediationVi: issue.remediationVi,
						actual: issue.actual,
						threshold: issue.threshold,
						blockerRef: issue.blockerRef,
					});
				}
				continue;
			}
			if (issue.severity === "warning") {
				pushWarning({
					code: issue.code,
					severity: "warning",
					targetFace: issue.targetFace,
					messageVi: issue.messageVi,
					remediationVi: issue.remediationVi,
					actual: issue.actual,
					threshold: issue.threshold,
					blockerRef: issue.blockerRef,
				});
			} else {
				pushInfo({
					code: issue.code,
					severity: "info",
					targetFace: issue.targetFace,
					messageVi: issue.messageVi,
					remediationVi: issue.remediationVi,
					actual: issue.actual,
					threshold: issue.threshold,
					blockerRef: issue.blockerRef,
				});
			}
		}
	} else {
		// Ensure PROFILE_UNAPPROVED disclosure is always present even when called standalone.
		pushInfo({
			code: "PROFILE_UNAPPROVED",
			severity: "info",
			targetFace: "both",
			messageVi: `Hồ sơ nháp ${profile.revision} (${profile.approval}) — chưa chốt B01–B13 với xưởng.`,
			remediationVi: "Chỉ dùng test nhập RIP/laser nội bộ, không dùng sản xuất hàng loạt.",
			actual: profile.approval,
			blockerRef: "B01–B13",
		});
	}

	const eligible = hardBlocks.length === 0;
	const summaryVi = !eligible
		? `Chặn xuất gói pilot nội bộ (${hardBlocks.length} lỗi cứng). Luồng khách hàng (PNG & bản duyệt 2 mặt) vẫn hoạt động bình thường.`
		: warnings.length > 0
			? `Đủ điều kiện xuất gói pilot nháp INTERNAL_DRAFT_ONLY kèm ${warnings.length} cảnh báo và ${infos.length} lưu ý cần rà soát.`
			: `Đủ điều kiện xuất gói pilot nháp INTERNAL_DRAFT_ONLY (${infos.length} lưu ý hồ sơ chưa duyệt xưởng).`;

	return {
		eligible,
		hardBlocks,
		warnings,
		infos,
		allIssues: [...hardBlocks, ...warnings, ...infos],
		plannedFiles,
		summaryVi,
	};
}
