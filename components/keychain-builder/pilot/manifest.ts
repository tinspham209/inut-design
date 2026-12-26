import { DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT } from "@/data/keychain/workshopProfiles";
import {
	DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT,
	evaluateProductionRolloutGate,
} from "@/data/keychain/workshopRollout";
import { DIE_CUT_ALGORITHM_REVISION } from "../geometry/dieCut";
import { buildLocalProofReference } from "../render/proofMetadata";
import { resolvePilotEffectiveBackMode } from "./eligibility";
import {
	PILOT_APPROVAL_STATUS,
	PILOT_CUT_STROKE_COLOR,
	PILOT_CUT_STROKE_MM,
	PILOT_FORMAT_ID,
	PILOT_MANIFEST_SCHEMA_VERSION,
	PILOT_RELEASE_STATUS,
	type PilotEligibilityResult,
	type PilotFrozenSnapshot,
	type PilotManifestFileEntry,
	type PilotManifestV1,
	type PilotWhiteMaskStats,
} from "./types";

const FORBIDDEN_TEXT_PATTERNS: Array<[RegExp, string]> = [
	[/Sẵn sàng in/i, "Chứa cụm cấm 'Sẵn sàng in'."],
	[/Đạt chuẩn máy cắt/i, "Chứa cụm cấm 'Đạt chuẩn máy cắt'."],
	[/cdn\.sanity\.io/i, "Chứa URL upload cdn.sanity.io."],
	[/\?design=/i, "Chứa bearer share link ?design=."],
	[/\/api\/keychain\//i, "Chứa endpoint API nội bộ."],
	[/\bMOQ\b/i, "Chứa thông tin MOQ chưa kiểm chứng."],
	[/inut-lighters-cart/i, "Rò rỉ khóa giỏ hàng cục bộ."],
];

export function findForbiddenPilotText(text: string): string[] {
	const hits: string[] = [];
	for (const [pattern, reason] of FORBIDDEN_TEXT_PATTERNS) {
		if (pattern.test(text)) hits.push(reason);
	}
	return hits;
}

/**
 * Generates a safe ASCII-only ZIP filename strictly from the local config hash and revision.
 * Never includes original uploaded filenames, spaces, diacritics, or PII.
 */
export function buildPilotZipFilename(
	designRef: string,
	designRevision: number,
): string {
	const safeRef = designRef
		.toLowerCase()
		.replace(/[^a-z0-9-]+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "");
	const rev = Number.isInteger(designRevision) && designRevision >= 0 ? designRevision : 0;
	return `INUT-keychain-pilot-${safeRef || "local"}-r${rev}-INTERNAL-DRAFT.zip`;
}

export function buildPilotManifestV1(params: {
	snapshot: PilotFrozenSnapshot;
	eligibility: PilotEligibilityResult;
	cutline: { widthMm: number; heightMm: number; holeCxMm: number; holeCyMm: number; holeRadiusMm: number };
	raster: {
		outputDpi: number;
		pixelWidth: number;
		pixelHeight: number;
		pixelsPerMeter: number;
	};
	whiteMaskFrontStats: PilotWhiteMaskStats;
	whiteMaskBackStats: PilotWhiteMaskStats | null;
	files: PilotManifestFileEntry[];
	generatedAtIso: string;
}): PilotManifestV1 {
	const {
		snapshot,
		eligibility,
		cutline,
		raster,
		whiteMaskFrontStats,
		whiteMaskBackStats,
		files,
		generatedAtIso,
	} = params;
	const profile = snapshot.profile ?? DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT;
	const { config } = snapshot;
	const designRef = buildLocalProofReference(config, snapshot.activeVariantLabel);
	const effectiveBackMode = resolvePilotEffectiveBackMode(config.acrylicId, config.backMode);
	const printSides: 1 | 2 =
		effectiveBackMode === "mirror-front" || effectiveBackMode === "custom" ? 2 : 1;

	const sortedFiles = [...files]
		.filter((item) => item.path !== "manifest.json")
		.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

	const printableBoundsMm = snapshot.dimensions
		? {
				widthMm: Number(snapshot.dimensions.artworkBoundsMm.widthMm.toFixed(3)),
				heightMm: Number(snapshot.dimensions.artworkBoundsMm.heightMm.toFixed(3)),
		  }
		: {
				widthMm: cutline.widthMm,
				heightMm: cutline.heightMm,
		  };

	const placedFaceBoundsMm = {
		front: snapshot.frontDpi
			? {
					widthMm: Number(snapshot.frontDpi.drawnWidthMm.toFixed(3)),
					heightMm: Number(snapshot.frontDpi.drawnHeightMm.toFixed(3)),
			  }
			: null,
		backCustom: snapshot.backDpi
			? {
					widthMm: Number(snapshot.backDpi.drawnWidthMm.toFixed(3)),
					heightMm: Number(snapshot.backDpi.drawnHeightMm.toFixed(3)),
			  }
			: null,
	};

	const border = snapshot.dimensions?.borderMetrics
		? snapshot.dimensions.borderMetrics.kind === "die-cut-mm"
			? {
					kind: "die-cut-mm" as const,
					cutBorderPx: snapshot.dimensions.borderMetrics.cutBorderPx,
					borderMm: Number(snapshot.dimensions.borderMetrics.borderMm.toFixed(3)),
					noteVi: snapshot.dimensions.borderMetrics.noteVi,
			  }
			: {
					kind: "frame-scale-px" as const,
					cutBorderPx: snapshot.dimensions.borderMetrics.cutBorderPx,
					printScale: Number(snapshot.dimensions.borderMetrics.printScale.toFixed(4)),
					noteVi: snapshot.dimensions.borderMetrics.noteVi,
			  }
		: {
				kind: config.shape.type === "die-cut" ? ("die-cut-mm" as const) : ("frame-scale-px" as const),
				cutBorderPx: Math.max(0, Math.min(80, config.cutBorderPx ?? 20)),
				noteVi: "Thông số viền cắt nháp — chờ chốt B03.",
		  };

	const rolloutGate =
		snapshot.rolloutGate ??
		evaluateProductionRolloutGate({ profile: DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT });

	return {
		schemaVersion: PILOT_MANIFEST_SCHEMA_VERSION,
		format: PILOT_FORMAT_ID,
		releaseStatus: PILOT_RELEASE_STATUS,
		approval: PILOT_APPROVAL_STATUS,
		operatorReviewRequired: true,
		unresolvedBlockers: [...profile.unresolvedBlockers],
		generatedAtIso,
		designRef,
		revisions: {
			designRevision: snapshot.guard.designRevision,
			geometryRevision: snapshot.guard.geometryRevision,
			activeVariantId: snapshot.guard.activeVariantId,
			...(snapshot.activeVariantLabel ? { activeVariantLabel: snapshot.activeVariantLabel } : {}),
			geometryAlgorithmRevision:
				config.shape.type === "die-cut" ? DIE_CUT_ALGORITHM_REVISION : "frame-svg-normalized-v1",
		},
		profile: {
			id: profile.id,
			revision: profile.revision,
			approval: PILOT_APPROVAL_STATUS,
			printTargetDpi: profile.printTargetDpi,
			warnSourceDpi: profile.warnSourceDpi,
			errorSourceDpi: profile.errorSourceDpi,
			whiteMaskAlphaThreshold: profile.whiteMaskAlphaThreshold,
		},
		units: "mm",
		sizeSemantic: {
			selectedSizeCm: config.sizeCm,
			includesLug: true,
			noteVi: "Cỡ chọn tính cạnh dài gồm tai treo — chưa chốt chuẩn kích thước bán hàng B02.",
		},
		geometry: {
			shapeType: config.shape.type,
			shapeId: config.shape.type === "frame" ? config.shape.frameId : "die-cut",
			finishedBoundsMm: {
				widthMm: cutline.widthMm,
				heightMm: cutline.heightMm,
			},
			printableBoundsMm,
			placedFaceBoundsMm,
			canvasBoundsMm: {
				originX: 0,
				originY: 0,
				widthMm: cutline.widthMm,
				heightMm: cutline.heightMm,
			},
			hole: {
				cxMm: cutline.holeCxMm,
				cyMm: cutline.holeCyMm,
				diameterMm: Number((cutline.holeRadiusMm * 2).toFixed(3)),
			},
			border,
			vectorFile: "cut/cutline.svg",
			cutStrokeConvention: {
				strokeColor: PILOT_CUT_STROKE_COLOR,
				strokeWidthMm: PILOT_CUT_STROKE_MM,
				kerfCompensationApplied: false,
				noteVi: "Nét đen 0.1 mm chỉ là quy ước nháp (chưa bù kerf, chưa chốt màu/stroke máy cắt B08).",
			},
		},
		material: {
			acrylicId: config.acrylicId,
			thicknessMm: config.material.thicknessMm,
			ringId: config.ringId,
			hardwareIncludedInPrintFiles: false,
		},
		raster: {
			outputDpi: raster.outputDpi,
			pixelWidth: raster.pixelWidth,
			pixelHeight: raster.pixelHeight,
			originMm: { x: 0, y: 0 },
			rounding: "Math.round(mm * dpi / 25.4)",
			physChunkWritten: true,
			pixelsPerMeter: raster.pixelsPerMeter,
			sourceDpi: {
				front: snapshot.frontDpi ?? null,
				backCustom: snapshot.backDpi ?? null,
			},
		},
		faces: {
			effectiveBackMode,
			printSides,
			front: {
				file: "print/front.png",
				orientation: "front-viewed-draft",
				mirrorApplied: false,
			},
			back:
				effectiveBackMode === "mirror-front"
					? {
							file: "print/back.png",
							orientation: "mirrored-front-draft",
							mirrorApplied: true,
							noteVi: "Mặt trước lật ngang theo mô phỏng — bắt buộc kiểm chứng chiều lật mặt sau B07 trước khi chạy máy.",
					  }
					: effectiveBackMode === "custom"
						? {
								file: "print/back.png",
								orientation: "custom-back-draft",
								mirrorApplied: false,
								noteVi: "Ảnh mặt sau riêng chưa lật — bắt buộc kiểm chứng chiều lật mặt sau B07 trước khi chạy máy.",
						  }
						: {
								file: null,
								orientation: "not-printed",
								mirrorApplied: false,
								noteVi: `Chế độ ${effectiveBackMode}: in 1 mặt nên không xuất print/back.png.`,
						  },
		},
		ink: {
			whiteMaskFront: {
				file: "print/white-mask.png",
				...whiteMaskFrontStats,
			},
			whiteMaskBack: whiteMaskBackStats
				? {
						file: "print/white-mask-back.png",
						...whiteMaskBackStats,
				  }
				: null,
		},
		preflight: {
			report: snapshot.preflight ?? null,
			pilotEligibility: {
				eligible: eligibility.eligible,
				hardBlockCount: eligibility.hardBlocks.length,
				warningCount: eligibility.warnings.length,
				infoCount: eligibility.infos.length,
				warnings: eligibility.warnings,
				infos: eligibility.infos,
			},
		},
		rolloutGate: {
			state: rolloutGate.state,
			configuredMode: rolloutGate.configuredMode,
			effectiveMode: rolloutGate.effectiveMode,
			misconfiguredEnvFallback: rolloutGate.misconfiguredEnvFallback,
			verifiedBlockerCount: rolloutGate.verifiedBlockerCount,
			totalBlockerCount: rolloutGate.totalBlockerCount,
			productionExportAllowed: false,
			pendingPhysicalDevices: [...rolloutGate.pendingPhysicalDevices],
		},
		files: sortedFiles,
	};
}

/**
 * Concise UTF-8 Vietnamese operator README strictly labeled INTERNAL_DRAFT_ONLY.
 * Contains zero PII, original filenames, prices, MOQ, delivery promises, or factory-approved claims.
 */
export function buildPilotReadmeVi(params: {
	designRef: string;
	revisions: PilotManifestV1["revisions"];
	widthMm: number;
	heightMm: number;
	holeDiameterMm: number;
	pixelWidth: number;
	pixelHeight: number;
	outputDpi: number;
	effectiveBackMode: PilotManifestV1["faces"]["effectiveBackMode"];
	whiteMaskFrontMode?: PilotWhiteMaskStats["mode"];
	frontDpiLabel: string;
	backDpiLabel?: string;
	warnings: PilotEligibilityResult["warnings"];
	filePaths: string[];
	blockers: readonly string[];
}): string {
	const lines: string[] = [
		"INUT DESIGN — GÓI THỬ NGHIỆM XƯỞNG NỘI BỘ (INTERNAL_DRAFT_ONLY)",
		"TRẠNG THÁI: CHƯA DUYỆT XƯỞNG (unapproved-draft) — BẮT BUỘC KỸ THUẬT VIÊN KIỂM TRA TRƯỚC KHI CHẠY MÁY",
		"",
		`Mã tham chiếu cục bộ: ${params.designRef}`,
		`Phiên bản: designRev=${params.revisions.designRevision}, geometryRev=${params.revisions.geometryRevision}, variant=${params.revisions.activeVariantId}${params.revisions.activeVariantLabel ? ` (${params.revisions.activeVariantLabel})` : ""}`,
		`Kích thước biên cắt (gồm tai treo, chờ chốt B02): ${params.widthMm.toFixed(3)} x ${params.heightMm.toFixed(3)} mm`,
		`Lỗ treo: Ø${params.holeDiameterMm.toFixed(1)} mm (tách riêng trong <g id="cut-hole">, không cắt đúp)`,
		`Khung raster 300 DPI khớp gốc (0, 0): ${params.pixelWidth} x ${params.pixelHeight} px (${params.outputDpi} DPI, có chunk pHYs)`,
		`Chế độ mặt sau hiệu lực: ${params.effectiveBackMode}`,
		`DPI nguồn mặt trước: ${params.frontDpiLabel}`,
	];
	if (params.backDpiLabel) {
		lines.push(`DPI nguồn mặt sau riêng: ${params.backDpiLabel}`);
	}

	lines.push("", "DANH MỤC FILE TRONG GÓI:");
	const roleMap: Record<string, string> = {
		"cut/cutline.svg": "Vector đường cắt phẳng đơn vị mm (nét đen 0.1 mm nháp, chưa bù kerf — chờ B08)",
		"print/front.png": "Lớp màu in mặt trước (không nền mica, không khoen, không viền cắt, trừ lỗ Ø4 mm)",
		"print/back.png": "Lớp màu in mặt sau (chỉ có với mirror-front hoặc custom — kiểm tra chiều lật B07)",
		"print/white-mask.png":
			params.whiteMaskFrontMode === "solid-fill-backing-draft"
				? "Mask mực trắng phủ kín toàn bộ biên cắt trừ lỗ Ø4 mm (chế độ mặt sau phủ trắng — chờ B06)"
				: "Mask mực trắng mặt trước (#ffffff đặc trên nền trong suốt, ngưỡng alpha 16, trừ lỗ Ø4 mm)",
		"print/white-mask-back.png": "Mask mực trắng mặt sau ảnh riêng (#ffffff đặc trên nền trong suốt — chờ B06)",
		"preview/proof.png": "Ảnh đối chiếu khách 1600×1080 (chỉ tham khảo trực quan, KHÔNG dùng làm lớp in RIP)",
		"manifest.json": "Dữ liệu máy đọc schema v1, báo cáo preflight Phase 4 và SHA-256 của các file ngoài manifest",
		"readme.txt": "Tài liệu hướng dẫn kiểm tra nội bộ này",
	};
	for (const p of params.filePaths) {
		lines.push(`- ${p}: ${roleMap[p] ?? "File gói pilot nội bộ"}`);
	}

	lines.push("", `CÁC MỤC CHỜ CHỐT VỚI XƯỞNG (${params.blockers.join(", ")}):`);
	lines.push("- B01/B02: Xác nhận cỡ thực tế (gồm/không gồm tai) và quy chuẩn danh mục khung/móc.");
	lines.push("- B03/B04/B12: Xác nhận viền an toàn (mm), kích thước tai treo nháp Ø8 mm (earRadiusMm=4, thành tai danh nghĩa 2 mm) và khoảng hở lỗ Ø4 mm (>= 0.50 mm tới hình in).");
	lines.push("- B05: Kiểm tra DPI nguồn thực tế trước khi đưa vào hàng đợi in UV.");
	lines.push("- B06: Xác nhận cực tính mask mực trắng, ngưỡng alpha, pixel bán trong suốt và dùng chung hay tách mask 2 mặt.");
	lines.push("- B07/B09: Kiểm tra chiều lật mặt sau (mirror-front/custom) và hướng gắn trên phôi mica.");
	lines.push("- B08: Chuyển màu nét / độ dày nét / bù kerf theo đúng profile máy cắt laser.");
	lines.push("- B10/B11/B13: Kiểm tra độ sai màu, độ dày phôi mica thực tế và quy trình lưu trữ nội bộ.");

	if (params.warnings.length > 0) {
		lines.push("", "CẢNH BÁO NHÁP ĐANG CÓ TRÊN MẪU NÀY:");
		for (const w of params.warnings) {
			lines.push(`- [${w.code}] ${w.messageVi}`);
		}
	}

	lines.push(
		"",
		"LƯU Ý: Gói này được tạo 100% cục bộ trên trình duyệt để thử nghiệm nhập RIP/laser.",
		"Không chứa dữ liệu cá nhân, tên file gốc hay cấu hình đã được xưởng ký duyệt sản xuất.",
		"",
	);

	return lines.join("\n");
}
