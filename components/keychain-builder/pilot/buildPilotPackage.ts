import { DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT } from "@/data/keychain/workshopProfiles";
import { DIE_CUT_ALGORITHM_REVISION } from "../geometry/dieCut";
import {
	PROOF_CANVAS_HEIGHT,
	PROOF_CANVAS_WIDTH,
} from "../render/proofMetadata";
import { renderCustomerProofPng } from "../render/renderProof";
import { buildCutlineSvg, validateCutlineSvg } from "./cutlineSvg";
import {
	evaluatePilotExportEligibility,
	getPlannedPilotFiles,
} from "./eligibility";
import {
	buildPilotManifestV1,
	buildPilotReadmeVi,
	buildPilotZipFilename,
	findForbiddenPilotText,
} from "./manifest";
import {
	dpiToPixelsPerMeter,
	parsePngInfo,
	renderPilotPrintLayers,
} from "./printLayers";
import { computeSha256Hex } from "./sha256";
import {
	PILOT_APPROVAL_STATUS,
	PILOT_FORMAT_ID,
	PILOT_MANIFEST_SCHEMA_VERSION,
	PILOT_RELEASE_STATUS,
	PilotExportError,
	type PilotBuildResult,
	type PilotBuildStage,
	type PilotFileRole,
	type PilotFrozenSnapshot,
	type PilotManifestFileEntry,
	type PilotManifestV1,
	type PilotZipVerificationCheck,
	type PilotZipVerificationResult,
} from "./types";
import { createStoreZip, readStoreZip } from "./zipCodec";

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });

const FILE_ROLE_MAP: Record<string, { role: PilotFileRole; mimeType: string }> = {
	"cut/cutline.svg": { role: "cut-vector", mimeType: "image/svg+xml" },
	"print/front.png": { role: "print-front", mimeType: "image/png" },
	"print/back.png": { role: "print-back", mimeType: "image/png" },
	"print/white-mask.png": { role: "white-mask-front", mimeType: "image/png" },
	"print/white-mask-back.png": { role: "white-mask-back", mimeType: "image/png" },
	"preview/proof.png": { role: "reference-proof", mimeType: "image/png" },
	"readme.txt": { role: "readme", mimeType: "text/plain; charset=utf-8" },
};

/**
 * Programmatic Self-Verification Gate.
 * Re-reads the finalized ZIP archive bytes from EOCD -> Central Directory -> Local Headers,
 * validates exact entry set, CRC-32, PNG IHDR/pHYs/proof dimensions, SVG structure/security,
 * manifest schema/statuses/B01-B13/forbidden strings, and recomputed SHA-256 of every listed file.
 */
export async function verifyPilotZipArchive(
	zipBytes: Uint8Array,
	options?: {
		expectedEntryPaths?: string[];
		expectedOutputDpi?: number;
	},
): Promise<PilotZipVerificationResult> {
	const checks: PilotZipVerificationCheck[] = [];
	const errors: string[] = [];
	const record = (id: string, ok: boolean, detail: string) => {
		checks.push({ id, ok, detail });
		if (!ok) errors.push(`[${id}] ${detail}`);
	};

	let entries: ReturnType<typeof readStoreZip>;
	try {
		entries = readStoreZip(zipBytes);
		record("zip-structure", true, `Đọc thành công ${entries.length} file, CRC-32 hợp lệ.`);
	} catch (reason) {
		const msg = reason instanceof Error ? reason.message : "ZIP không hợp lệ.";
		record("zip-structure", false, msg);
		return { ok: false, errors, checks, entryPaths: [], manifest: null };
	}

	const entryPaths = entries.map((e) => e.path);
	const sortedPaths = [...entryPaths].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
	const isSorted = entryPaths.every((p, idx) => p === sortedPaths[idx]);
	record(
		"zip-order",
		isSorted,
		isSorted ? "Danh sách file trong ZIP được sắp xếp đúng." : "Thứ tự file trong ZIP chưa được sắp xếp.",
	);

	const entryMap = new Map(entries.map((e) => [e.path, e]));

	if (options?.expectedEntryPaths) {
		const expectedSorted = [...options.expectedEntryPaths].sort((a, b) =>
			a < b ? -1 : a > b ? 1 : 0,
		);
		const matchesExact =
			entryPaths.length === expectedSorted.length &&
			entryPaths.every((p, idx) => p === expectedSorted[idx]);
		record(
			"zip-entry-set",
			matchesExact,
			matchesExact
				? `Khớp chính xác ${expectedSorted.length} file dự kiến.`
				: `Danh sách file lệch (thực tế: ${entryPaths.join(", ")} | kỳ vọng: ${expectedSorted.join(", ")}).`,
		);
	}

	// Parse manifest.json
	const manifestEntry = entryMap.get("manifest.json");
	if (!manifestEntry) {
		record("manifest-present", false, "Thiếu manifest.json.");
		return { ok: false, errors, checks, entryPaths, manifest: null };
	}

	let manifestText = "";
	let manifest: PilotManifestV1 | null = null;
	try {
		manifestText = utf8Decoder.decode(manifestEntry.bytes);
		const parsed: unknown = JSON.parse(manifestText);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			record("manifest-json", false, "manifest.json phải là đối tượng JSON.");
			return { ok: false, errors, checks, entryPaths, manifest: null };
		}
		manifest = parsed as PilotManifestV1;
		record("manifest-json", true, "manifest.json phân tích UTF-8 JSON thành công.");
	} catch (reason) {
		record(
			"manifest-json",
			false,
			reason instanceof Error ? reason.message : "manifest.json không phải JSON hợp lệ.",
		);
		return { ok: false, errors, checks, entryPaths, manifest: null };
	}

	const requiredBlockers = DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT.unresolvedBlockers;
	const unresolvedBlockers = Array.isArray(manifest.unresolvedBlockers)
		? manifest.unresolvedBlockers
		: [];
	const hasAllBlockers = requiredBlockers.every((id) => unresolvedBlockers.includes(id));
	const statusValid =
		manifest.schemaVersion === PILOT_MANIFEST_SCHEMA_VERSION &&
		manifest.format === PILOT_FORMAT_ID &&
		manifest.releaseStatus === PILOT_RELEASE_STATUS &&
		manifest.approval === PILOT_APPROVAL_STATUS &&
		manifest.operatorReviewRequired === true &&
		hasAllBlockers;
	record(
		"manifest-status",
		statusValid,
		statusValid
			? "Khớp schema v1, INTERNAL_DRAFT_ONLY, unapproved-draft, và đủ B01–B13."
			: "Thiếu/sai schemaVersion, format, releaseStatus, approval, operatorReviewRequired hoặc B01–B13.",
	);

	// Validate additive rolloutGate consistency when present (schemaVersion 1 backward-compatible).
	if (manifest.rolloutGate !== undefined) {
		const rg: unknown = manifest.rolloutGate;
		const isRgObject = typeof rg === "object" && rg !== null && !Array.isArray(rg);
		if (!isRgObject) {
			record(
				"manifest-rollout-gate",
				false,
				"Khối rolloutGate không hợp lệ (phải là đối tượng JSON, không được là null hoặc mảng).",
			);
		} else {
			const rgRec = rg as Record<string, unknown>;
			const stateOk = typeof rgRec.state === "string" && rgRec.state.trim().length > 0;
			const verifiedCount = rgRec.verifiedBlockerCount;
			const totalCount = rgRec.totalBlockerCount;
			const countsValid =
				typeof verifiedCount === "number" &&
				Number.isInteger(verifiedCount) &&
				typeof totalCount === "number" &&
				Number.isInteger(totalCount) &&
				totalCount === requiredBlockers.length &&
				verifiedCount >= 0 &&
				verifiedCount <= totalCount;
			const prodFlagValid = typeof rgRec.productionExportAllowed === "boolean";
			const configuredModeValid =
				rgRec.configuredMode === undefined ||
				rgRec.configuredMode === "off" ||
				rgRec.configuredMode === "internal-pilot" ||
				rgRec.configuredMode === "approved-profile";
			const effectiveModeValid =
				rgRec.effectiveMode === undefined ||
				rgRec.effectiveMode === "off" ||
				rgRec.effectiveMode === "internal-pilot" ||
				rgRec.effectiveMode === "internal-pilot-locked" ||
				rgRec.effectiveMode === "approved-profile";
			const misconfiguredFlagValid =
				rgRec.misconfiguredEnvFallback === undefined ||
				typeof rgRec.misconfiguredEnvFallback === "boolean";
			const pendingDevicesValid =
				rgRec.pendingPhysicalDevices === undefined ||
				(Array.isArray(rgRec.pendingPhysicalDevices) &&
					rgRec.pendingPhysicalDevices.every(
						(item) => typeof item === "string" && item.trim().length > 0,
					));
			const isDraftApproval = manifest.approval === PILOT_APPROVAL_STATUS;
			const isDraftRelease = manifest.releaseStatus === PILOT_RELEASE_STATUS;
			const isUnapproved =
				isDraftApproval ||
				isDraftRelease ||
				!countsValid ||
				(verifiedCount as number) < (totalCount as number);
			const approvalConsistencyOk =
				countsValid &&
				prodFlagValid &&
				(!isUnapproved ||
					(rgRec.productionExportAllowed === false &&
						rgRec.state !== "APPROVED_PROFILE_ACTIVE")) &&
				(!isDraftApproval || (verifiedCount as number) < (totalCount as number));
			const rolloutValid =
				stateOk &&
				countsValid &&
				prodFlagValid &&
				configuredModeValid &&
				effectiveModeValid &&
				misconfiguredFlagValid &&
				pendingDevicesValid &&
				approvalConsistencyOk;
			record(
				"manifest-rollout-gate",
				rolloutValid,
				rolloutValid
					? `Khối rolloutGate hợp lệ (${String(rgRec.state)}, ${String(verifiedCount)}/${String(totalCount)}, productionExportAllowed=${String(rgRec.productionExportAllowed)}).`
					: "Khối rolloutGate không hợp lệ hoặc mâu thuẫn với trạng thái INTERNAL_DRAFT_ONLY/unapproved-draft.",
			);
		}
	}

	const manifestForbidden = findForbiddenPilotText(manifestText);
	record(
		"manifest-forbidden",
		manifestForbidden.length === 0,
		manifestForbidden.length === 0
			? "manifest.json không chứa cụm duyệt xưởng, URL upload hay PII cấm."
			: manifestForbidden.join(" "),
	);

	// Verify manifest.files[] matches non-manifest archive entries, no duplicates, exact bytes & SHA-256 (no self-hash).
	const nonManifestEntries = entries.filter((e) => e.path !== "manifest.json");
	const manifestFiles = Array.isArray(manifest.files) ? manifest.files : [];
	let hasInvalidManifestEntry = false;
	let hasSelfHash = false;
	const seenManifestPaths = new Set<string>();
	const duplicateManifestPaths: string[] = [];
	for (const f of manifestFiles) {
		if (!f || typeof f !== "object" || Array.isArray(f) || typeof f.path !== "string" || f.path.trim() === "") {
			hasInvalidManifestEntry = true;
			continue;
		}
		if (f.path === "manifest.json") {
			hasSelfHash = true;
		}
		if (seenManifestPaths.has(f.path)) {
			duplicateManifestPaths.push(f.path);
		} else {
			seenManifestPaths.add(f.path);
		}
	}
	const hasDuplicatePaths = duplicateManifestPaths.length > 0;
	const fileCountMatch =
		!hasInvalidManifestEntry &&
		manifestFiles.length === nonManifestEntries.length &&
		!hasSelfHash &&
		!hasDuplicatePaths;
	record(
		"manifest-files-coverage",
		fileCountMatch,
		fileCountMatch
			? `manifest.files[] liệt kê đúng ${manifestFiles.length} file ngoài manifest (không trùng lặp, không tự hash).`
			: hasInvalidManifestEntry
				? "manifest.files[] chứa mục null hoặc sai cấu trúc (thiếu path hợp lệ)."
				: hasDuplicatePaths
					? `manifest.files[] chứa đường dẫn trùng lặp: ${duplicateManifestPaths.join(", ")}.`
					: "manifest.files[] thiếu/thừa file hoặc có tự hash vòng tròn manifest.json.",
	);

	let hashMismatchDetail = "";
	for (const listed of manifestFiles) {
		if (
			!listed ||
			typeof listed !== "object" ||
			Array.isArray(listed) ||
			typeof listed.path !== "string" ||
			listed.path.trim() === ""
		) {
			hashMismatchDetail = "manifest.files[] chứa mục null hoặc thiếu path hợp lệ.";
			break;
		}
		const actual = entryMap.get(listed.path);
		if (!actual) {
			hashMismatchDetail = `Thiếu file đã liệt kê trong manifest: ${listed.path}`;
			break;
		}
		if (actual.bytes.length !== listed.bytes) {
			hashMismatchDetail = `Sai số byte cho ${listed.path} (manifest=${listed.bytes}, thực tế=${actual.bytes.length})`;
			break;
		}
		const digest = await computeSha256Hex(actual.bytes);
		if (digest !== listed.sha256) {
			hashMismatchDetail = `Sai SHA-256 cho ${listed.path} (manifest=${listed.sha256}, thực tế=${digest})`;
			break;
		}
	}
	record(
		"manifest-sha256",
		hashMismatchDetail === "",
		hashMismatchDetail === ""
			? "100% file ngoài manifest khớp byte count và SHA-256."
			: hashMismatchDetail,
	);

	// Verify cut/cutline.svg
	const svgEntry = entryMap.get("cut/cutline.svg");
	if (!svgEntry) {
		record("cutline-svg", false, "Thiếu cut/cutline.svg.");
	} else {
		try {
			const svgText = utf8Decoder.decode(svgEntry.bytes);
			const svgResult = validateCutlineSvg(svgText, manifest.geometry?.finishedBoundsMm);
			record(
				"cutline-svg",
				svgResult.ok,
				svgResult.ok
					? `cut/cutline.svg hợp lệ (${svgResult.widthMm}×${svgResult.heightMm} mm, Ø4 mm).`
					: svgResult.errors.join(" "),
			);
		} catch {
			record("cutline-svg", false, "cut/cutline.svg không phải UTF-8 hợp lệ.");
		}
	}

	// Verify print/*.png IHDR + pHYs + expected pixel dimensions
	const expectedDpi = options?.expectedOutputDpi ?? manifest.raster?.outputDpi ?? 300;
	const expectedPpm = dpiToPixelsPerMeter(expectedDpi);
	const expectedW = manifest.raster?.pixelWidth ?? 0;
	const expectedH = manifest.raster?.pixelHeight ?? 0;
	const printPaths = entryPaths.filter((p) => p.startsWith("print/") && p.endsWith(".png"));
	let printError = "";
	for (const p of printPaths) {
		const pngEntry = entryMap.get(p);
		if (!pngEntry) {
			printError = `${p}: không tìm thấy dữ liệu entry trong ZIP.`;
			break;
		}
		const info = parsePngInfo(pngEntry.bytes);
		if (!info.valid) {
			printError = `${p}: ${info.error}`;
			break;
		}
		if (info.width !== expectedW || info.height !== expectedH) {
			printError = `${p}: kích thước ${info.width}×${info.height} px khác manifest ${expectedW}×${expectedH} px.`;
			break;
		}
		if (
			!info.phys ||
			info.phys.unitSpecifier !== 1 ||
			Math.abs(info.phys.pixelsPerUnitX - expectedPpm) > 1 ||
			Math.abs(info.phys.pixelsPerUnitY - expectedPpm) > 1
		) {
			printError = `${p}: thiếu hoặc sai metadata pHYs ${expectedDpi} DPI (${expectedPpm} px/m).`;
			break;
		}
	}
	record(
		"print-pngs",
		printPaths.length >= 2 && printError === "",
		printError || `Đã xác thực ${printPaths.length} ảnh in/mask PNG (${expectedW}×${expectedH} px, pHYs ${expectedDpi} DPI).`,
	);

	// Verify preview/proof.png (1600x1080)
	const proofEntry = entryMap.get("preview/proof.png");
	if (!proofEntry) {
		record("proof-png", false, "Thiếu preview/proof.png.");
	} else {
		const info = parsePngInfo(proofEntry.bytes);
		const ok = info.valid && info.width === PROOF_CANVAS_WIDTH && info.height === PROOF_CANVAS_HEIGHT;
		record(
			"proof-png",
			ok,
			ok
				? `preview/proof.png hợp lệ (${info.width}×${info.height} px).`
				: `preview/proof.png không hợp lệ (${info.error || `${info.width}×${info.height} px`}, kỳ vọng ${PROOF_CANVAS_WIDTH}×${PROOF_CANVAS_HEIGHT}).`,
		);
	}

	// Verify readme.txt
	const readmeEntry = entryMap.get("readme.txt");
	if (!readmeEntry) {
		record("readme-txt", false, "Thiếu readme.txt.");
	} else {
		try {
			const readmeText = utf8Decoder.decode(readmeEntry.bytes);
			const forbidden = findForbiddenPilotText(readmeText);
			const hasStatus = readmeText.includes(PILOT_RELEASE_STATUS);
			const ok = readmeText.trim().length > 0 && hasStatus && forbidden.length === 0;
			record(
				"readme-txt",
				ok,
				ok
					? "readme.txt hợp lệ, UTF-8, nêu rõ INTERNAL_DRAFT_ONLY và không chứa cụm cấm."
					: [!hasStatus ? "Thiếu INTERNAL_DRAFT_ONLY." : "", ...forbidden].filter(Boolean).join(" "),
			);
		} catch {
			record("readme-txt", false, "readme.txt không phải UTF-8 hợp lệ.");
		}
	}

	return {
		ok: errors.length === 0,
		errors,
		checks,
		entryPaths,
		manifest,
	};
}

/**
 * Assemble, hash, zip, and self-verify an INTERNAL_DRAFT_ONLY pilot package
 * strictly from an immutable frozen revision snapshot.
 */
export async function buildPilotPackage(options: {
	snapshot: PilotFrozenSnapshot;
	signal?: AbortSignal;
	isCurrent?: () => boolean;
	onProgress?: (stage: PilotBuildStage, labelVi: string) => void;
}): Promise<PilotBuildResult> {
	const { snapshot, signal, isCurrent, onProgress } = options;

	const assertCurrent = () => {
		if (signal?.aborted) {
			throw new PilotExportError("CANCELLED", "Đã hủy tạo gói pilot nội bộ.");
		}
		if (isCurrent && !isCurrent()) {
			throw new PilotExportError(
				"STALE_REVISION",
				"Thiết kế hoặc phương án A/B đã thay đổi. Đã hủy bản đóng gói cũ.",
			);
		}
	};

	assertCurrent();
	onProgress?.("validating", "Đang kiểm tra điều kiện xuất gói pilot…");

	const eligibility = evaluatePilotExportEligibility({
		config: snapshot.config,
		profile: snapshot.profile,
		isDemoSample: snapshot.isDemoSample,
		frame: snapshot.frame,
		dieCutStatus: snapshot.dieCutStatus,
		dieCutReady: snapshot.dieCutReady,
		dieCutSourceStatus: snapshot.dieCutSourceStatus,
		dieCutError: snapshot.dieCutError,
		frontDpi: snapshot.frontDpi,
		backDpi: snapshot.backDpi,
		whiteMask: snapshot.whiteMask,
		preflight: snapshot.preflight,
		dimensions: snapshot.dimensions,
		frontAlphaKind: snapshot.frontAlphaKind,
		decodeError:
			snapshot.config.front.url && !snapshot.frontImage
				? "Không giải mã được ảnh mặt trước."
				: snapshot.config.acrylicId === "clear" &&
					  snapshot.config.backMode === "custom" &&
					  snapshot.config.backCustom?.url &&
					  !snapshot.backImage
					? "Không giải mã được ảnh mặt sau riêng."
					: null,
	});

	if (!eligibility.eligible) {
		throw new PilotExportError("ELIGIBILITY_BLOCKED", eligibility.summaryVi, {
			eligibility,
		});
	}
	if (!snapshot.frame || !snapshot.frontImage) {
		throw new PilotExportError(
			"ELIGIBILITY_BLOCKED",
			"Thiếu khung hình học hoặc ảnh mặt trước đã giải mã.",
			{ eligibility },
		);
	}

	assertCurrent();
	onProgress?.("cutline", "Đang tạo vector đường cắt mm phẳng (cut/cutline.svg)…");
	const cutline = buildCutlineSvg(snapshot.frame, snapshot.config.sizeCm);
	const cutlineBytes = utf8Encoder.encode(cutline.svg);

	assertCurrent();
	onProgress?.("print-layers", "Đang dựng các lớp in và mask mực trắng 300 DPI…");
	const printLayers = await renderPilotPrintLayers({
		frame: snapshot.frame,
		config: snapshot.config,
		profile: snapshot.profile,
		frontImage: snapshot.frontImage,
		backImage: snapshot.backImage,
		assertCurrent,
	});

	assertCurrent();
	onProgress?.("proof", "Đang tái dùng bản duyệt khách 2 mặt (preview/proof.png)…");
	const proof = await renderCustomerProofPng({
		frame: snapshot.frame,
		config: snapshot.config,
		frontImage: snapshot.frontImage,
		backImage: snapshot.backImage,
		activeVariantLabel: snapshot.activeVariantLabel,
		createdAt: snapshot.createdAt ?? new Date(),
	});
	assertCurrent();
	const proofBytes = new Uint8Array(await proof.blob.arrayBuffer());

	assertCurrent();
	onProgress?.("manifest", "Đang tính mã băm SHA-256, tạo manifest.json và readme.txt…");
	const plannedFiles = getPlannedPilotFiles(snapshot.config.acrylicId, snapshot.config.backMode);
	const frontDpiLabel = snapshot.frontDpi
		? `${snapshot.frontDpi.effectiveDpi} DPI (${snapshot.frontDpi.naturalWidth}×${snapshot.frontDpi.naturalHeight} px)`
		: "Chưa rõ";
	const backDpiLabel = snapshot.backDpi
		? `${snapshot.backDpi.effectiveDpi} DPI (${snapshot.backDpi.naturalWidth}×${snapshot.backDpi.naturalHeight} px)`
		: undefined;

	const readmeText = buildPilotReadmeVi({
		designRef: proof.metadata.localReference,
		revisions: {
			designRevision: snapshot.guard.designRevision,
			geometryRevision: snapshot.guard.geometryRevision,
			activeVariantId: snapshot.guard.activeVariantId,
			...(snapshot.activeVariantLabel ? { activeVariantLabel: snapshot.activeVariantLabel } : {}),
			geometryAlgorithmRevision:
				snapshot.config.shape.type === "die-cut" ? DIE_CUT_ALGORITHM_REVISION : "frame-svg-normalized-v1",
		},
		widthMm: cutline.widthMm,
		heightMm: cutline.heightMm,
		holeDiameterMm: cutline.holeRadiusMm * 2,
		pixelWidth: printLayers.pixelWidth,
		pixelHeight: printLayers.pixelHeight,
		outputDpi: printLayers.outputDpi,
		effectiveBackMode: proof.metadata.effectiveBackMode,
		whiteMaskFrontMode: printLayers.whiteMaskFrontStats.mode,
		frontDpiLabel,
		backDpiLabel,
		warnings: eligibility.warnings,
		filePaths: plannedFiles,
		blockers: snapshot.profile.unresolvedBlockers,
	});
	const readmeBytes = utf8Encoder.encode(readmeText);

	const payloadEntries: Array<{ path: string; bytes: Uint8Array }> = [
		{ path: "cut/cutline.svg", bytes: cutlineBytes },
		{ path: "preview/proof.png", bytes: proofBytes },
		{ path: "print/front.png", bytes: printLayers.frontPng },
		{ path: "print/white-mask.png", bytes: printLayers.whiteMaskFrontPng },
		{ path: "readme.txt", bytes: readmeBytes },
	];
	if (printLayers.backPng) {
		payloadEntries.push({ path: "print/back.png", bytes: printLayers.backPng });
	}
	if (printLayers.whiteMaskBackPng) {
		payloadEntries.push({ path: "print/white-mask-back.png", bytes: printLayers.whiteMaskBackPng });
	}

	const manifestFiles: PilotManifestFileEntry[] = [];
	for (const entry of payloadEntries) {
		assertCurrent();
		const roleMeta = FILE_ROLE_MAP[entry.path];
		const sha256 = await computeSha256Hex(entry.bytes);
		manifestFiles.push({
			role: roleMeta.role,
			path: entry.path,
			mimeType: roleMeta.mimeType,
			bytes: entry.bytes.length,
			sha256,
		});
	}

	const manifest = buildPilotManifestV1({
		snapshot,
		eligibility,
		cutline,
		raster: {
			outputDpi: printLayers.outputDpi,
			pixelWidth: printLayers.pixelWidth,
			pixelHeight: printLayers.pixelHeight,
			pixelsPerMeter: printLayers.pixelsPerMeter,
		},
		whiteMaskFrontStats: printLayers.whiteMaskFrontStats,
		whiteMaskBackStats: printLayers.whiteMaskBackStats,
		files: manifestFiles,
		generatedAtIso: (snapshot.createdAt ?? new Date()).toISOString(),
	});
	const manifestBytes = utf8Encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`);

	assertCurrent();
	onProgress?.("zipping", "Đang đóng gói ZIP cục bộ (STORE, zero-dependency)…");
	const zipBytes = createStoreZip([
		...payloadEntries,
		{ path: "manifest.json", bytes: manifestBytes },
	]);

	assertCurrent();
	onProgress?.("verifying", "Đang đọc ngược và tự kiểm định toàn vẹn gói ZIP…");
	const verification = await verifyPilotZipArchive(zipBytes, {
		expectedEntryPaths: plannedFiles,
		expectedOutputDpi: printLayers.outputDpi,
	});
	assertCurrent();

	if (!verification.ok) {
		throw new PilotExportError(
			"SELF_VERIFICATION_FAILED",
			`Gói ZIP không vượt qua tự kiểm định: ${verification.errors.join(" ")}`,
			{ eligibility, verification },
		);
	}

	const filename = buildPilotZipFilename(manifest.designRef, snapshot.guard.designRevision);
	onProgress?.("done", "Gói ZIP pilot nội bộ đã vượt qua tự kiểm định.");

	return {
		filename,
		zipBytes,
		manifest,
		verification,
		eligibility,
		guard: snapshot.guard,
	};
}
