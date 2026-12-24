import {
	DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
	type KeychainWorkshopProfile,
	type WorkshopBlockerId,
} from "@/data/keychain/workshopProfiles";
import type { AcrylicId, BackMode, KeychainConfig } from "@/components/keychain-builder/types";

export const PRODUCTION_ROLLOUT_ENV_KEY = "NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE" as const;

export const WORKSHOP_BLOCKER_IDS: readonly WorkshopBlockerId[] = Object.freeze([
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
] as const);

export const PENDING_PHYSICAL_DEVICES_DEFAULT: readonly string[] = Object.freeze([
	"iOS Safari",
	"Android Chrome",
] as const);

export type WorkshopBlockerGroup = "geometry" | "raster-ink" | "cutter-format" | "rollout-signoff";

export const WORKSHOP_BLOCKER_GROUP_META: readonly Readonly<{
	id: WorkshopBlockerGroup;
	labelVi: string;
	ids: readonly WorkshopBlockerId[];
}>[] = Object.freeze([
	Object.freeze({
		id: "geometry",
		labelVi: "Hình học & Tai treo",
		ids: Object.freeze(["B01", "B02", "B03", "B04", "B12"] as const),
	}),
	Object.freeze({
		id: "raster-ink",
		labelVi: "Raster & Mực trắng",
		ids: Object.freeze(["B05", "B06", "B07", "B09"] as const),
	}),
	Object.freeze({
		id: "cutter-format",
		labelVi: "Vector & Định dạng máy",
		ids: Object.freeze(["B08", "B10"] as const),
	}),
	Object.freeze({
		id: "rollout-signoff",
		labelVi: "Quyền phát hành & Nghiệm thu",
		ids: Object.freeze(["B11", "B13"] as const),
	}),
]);

export type WorkshopBlockerEvidence = {
	readonly verifiedAtIso: string;
	readonly operatorSignOff: string;
	readonly ownerSignOff: string;
	readonly softwareAndVersion: string;
	readonly measurementSummary: string;
	readonly evidenceRef: string;
};

export type WorkshopBlockerRecord = {
	readonly id: WorkshopBlockerId;
	readonly group: WorkshopBlockerGroup;
	readonly titleVi: string;
	readonly status: "pending" | "verified";
	readonly evidence: WorkshopBlockerEvidence | null;
};

export type WorkshopApprovedVariants = {
	readonly acrylicIds: readonly AcrylicId[];
	readonly thicknessMm: readonly number[];
	readonly shapeTypes: readonly ("frame" | "die-cut")[];
	readonly frameIds: readonly string[];
	readonly ringIds: readonly string[];
	readonly backModes: readonly BackMode[];
	readonly sizeRangeMm: Readonly<{ min: number; max: number }> | null;
	readonly requiresApprovedCatalogEntries: boolean;
};

export type WorkshopRolloutProfileApproval = "unapproved-draft" | "approved";

export type WorkshopRolloutProfile = {
	readonly id: string;
	readonly revision: string;
	readonly approval: WorkshopRolloutProfileApproval;
	readonly baseProfile: KeychainWorkshopProfile;
	readonly unresolvedBlockers: readonly WorkshopBlockerId[];
	readonly blockers: readonly WorkshopBlockerRecord[];
	readonly approvedVariants: WorkshopApprovedVariants;
	readonly pendingPhysicalDevices: readonly string[];
};

export type ProductionRolloutMode = "off" | "internal-pilot" | "approved-profile";

export type ProductionRolloutEffectiveMode =
	| "off"
	| "internal-pilot"
	| "internal-pilot-locked"
	| "approved-profile";

export type ProductionRolloutState =
	| "DISABLED_OFF"
	| "READY_FOR_PHYSICAL_FACTORY_SIGN_OFF"
	| "INTERNAL_PILOT_ONLY"
	| "LOCKED_PENDING_FACTORY_SIGN_OFF"
	| "APPROVED_PROFILE_ACTIVE";

export type ResolvedProductionRolloutMode = {
	readonly configuredMode: ProductionRolloutMode;
	readonly rawValue: string | null;
	readonly invalidEnvFallback: boolean;
	readonly isDefaultUnset: boolean;
};

export type EvidenceValidationResult = {
	readonly ok: boolean;
	readonly reasons: readonly string[];
};

export type ProductionRolloutGateResult = {
	readonly configuredMode: ProductionRolloutMode;
	readonly effectiveMode: ProductionRolloutEffectiveMode;
	readonly state: ProductionRolloutState;
	readonly invalidEnvFallback: boolean;
	readonly misconfiguredEnvFallback: boolean;
	readonly isDefaultUnset: boolean;
	readonly pilotUiAllowed: boolean;
	readonly productionExportAllowed: boolean;
	readonly verifiedBlockerCount: number;
	readonly totalBlockerCount: number;
	readonly verifiedBlockers: readonly WorkshopBlockerId[];
	readonly pendingBlockers: readonly WorkshopBlockerId[];
	readonly invalidEvidenceBlockers: readonly WorkshopBlockerId[];
	readonly duplicateBlockerIds: readonly WorkshopBlockerId[];
	readonly missingBlockerIds: readonly WorkshopBlockerId[];
	readonly blockedBy: readonly WorkshopBlockerId[];
	readonly pendingPhysicalDevices: readonly string[];
	readonly blockers: readonly WorkshopBlockerRecord[];
	readonly stateLabelVi: string;
	readonly summaryVi: string;
};

export type VariantRolloutEligibilityResult = {
	readonly productionAllowed: boolean;
	readonly fallbackMode: "approved-production" | "proof-only";
	readonly reasonsVi: readonly string[];
};

const DRAFT_BLOCKER_DEFINITIONS: readonly Readonly<{
	id: WorkshopBlockerId;
	group: WorkshopBlockerGroup;
	titleVi: string;
}>[] = Object.freeze([
	Object.freeze({ id: "B01", group: "geometry", titleVi: "Độ dày phôi mica thực tế (3/4/5 mm)" }),
	Object.freeze({ id: "B02", group: "geometry", titleVi: "Chuẩn đo kích thước bán hàng (gồm/không gồm tai)" }),
	Object.freeze({ id: "B03", group: "geometry", titleVi: "Biên an toàn & viền trong/ngoài đường cắt" }),
	Object.freeze({ id: "B04", group: "geometry", titleVi: "Kích thước tai treo & khoảng hở lỗ Ø4 mm" }),
	Object.freeze({ id: "B05", group: "raster-ink", titleVi: "Ngưỡng DPI nguồn in UV thực tế" }),
	Object.freeze({ id: "B06", group: "raster-ink", titleVi: "Cực tính mask mực trắng & bán trong suốt" }),
	Object.freeze({ id: "B07", group: "raster-ink", titleVi: "Chiều lật mặt sau (mirror-front/custom)" }),
	Object.freeze({ id: "B08", group: "cutter-format", titleVi: "Màu/độ dày nét & bù kerf máy cắt laser" }),
	Object.freeze({ id: "B09", group: "raster-ink", titleVi: "Hướng gắn khoen & đọc chữ trên phôi mica" }),
	Object.freeze({ id: "B10", group: "cutter-format", titleVi: "Chuẩn nhập SVG/PNG & sai màu RIP UV" }),
	Object.freeze({ id: "B11", group: "rollout-signoff", titleVi: "Quyền phát hành & quy trình lưu trữ nội bộ" }),
	Object.freeze({ id: "B12", group: "geometry", titleVi: "Chốt earRadiusMm = 5 so với tai SOP 8 mm" }),
	Object.freeze({ id: "B13", group: "rollout-signoff", titleVi: "Nghiệm thu in/cắt thực tế & chữ ký xưởng" }),
]);

/**
 * Shipped default rollout profile.
 * Strictly unapproved-draft with 0/13 B01–B13 physical factory evidence.
 * Never fabricate measurements, RIP/laser versions, or operator/owner signatures here.
 */
export const DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT: WorkshopRolloutProfile = Object.freeze({
	id: "inut-acrylic-rollout-draft",
	revision: "draft-v1",
	approval: "unapproved-draft",
	baseProfile: DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT,
	unresolvedBlockers: WORKSHOP_BLOCKER_IDS,
	blockers: Object.freeze(
		DRAFT_BLOCKER_DEFINITIONS.map((def) =>
			Object.freeze({
				id: def.id,
				group: def.group,
				titleVi: def.titleVi,
				status: "pending" as const,
				evidence: null,
			}),
		),
	),
	approvedVariants: Object.freeze({
		acrylicIds: Object.freeze([] as AcrylicId[]),
		thicknessMm: Object.freeze([] as number[]),
		shapeTypes: Object.freeze([] as ("frame" | "die-cut")[]),
		frameIds: Object.freeze([] as string[]),
		ringIds: Object.freeze([] as string[]),
		backModes: Object.freeze([] as BackMode[]),
		sizeRangeMm: null,
		requiresApprovedCatalogEntries: true,
	}),
	pendingPhysicalDevices: PENDING_PHYSICAL_DEVICES_DEFAULT,
});

const PLACEHOLDER_PATTERN = /\b(tbd|todo|mock|fake|pending|placeholder|example|test-only)\b/i;
const ISO_DATE_PREFIX_PATTERN = /^\d{4}-\d{2}-\d{2}(?:[T\s].*)?$/;
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_PATTERN = /(?<![\d-])(?:\+84[\s().-]*\d|0[235789]\d|\+?\d{1,3}[\s().-]+\d{2,4}[\s().-]+\d{3,4})[\d\s().-]{5,11}\b/;
const PUBLIC_URL_PATTERN = /(?:https?:\/\/|cdn\.sanity\.io|\?design=)/i;

function validateTextField(
	label: string,
	value: unknown,
	options?: { skipPhoneCheck?: boolean },
): string[] {
	const reasons: string[] = [];
	if (typeof value !== "string" || value.trim().length < 2) {
		reasons.push(`${label}: thiếu hoặc quá ngắn.`);
		return reasons;
	}
	const trimmed = value.trim();
	if (PLACEHOLDER_PATTERN.test(trimmed)) {
		reasons.push(`${label}: chứa giá trị giả/placeholder.`);
	}
	if (EMAIL_PATTERN.test(trimmed)) {
		reasons.push(`${label}: không được chứa email cá nhân (PII).`);
	}
	if (!options?.skipPhoneCheck && PHONE_PATTERN.test(trimmed)) {
		reasons.push(`${label}: không được chứa số điện thoại cá nhân (PII).`);
	}
	if (PUBLIC_URL_PATTERN.test(trimmed)) {
		reasons.push(`${label}: không được chứa URL công khai hoặc bearer link.`);
	}
	return reasons;
}

export function validateBlockerEvidence(
	evidence: WorkshopBlockerEvidence | null | undefined,
): EvidenceValidationResult {
	if (!evidence || typeof evidence !== "object") {
		return { ok: false, reasons: ["Thiếu hồ sơ bằng chứng vật lý."] };
	}

	const reasons: string[] = [];
	const iso = typeof evidence.verifiedAtIso === "string" ? evidence.verifiedAtIso.trim() : "";
	if (!iso || !ISO_DATE_PREFIX_PATTERN.test(iso) || Number.isNaN(Date.parse(iso))) {
		reasons.push("verifiedAtIso: ngày kiểm chứng ISO không hợp lệ.");
	} else {
		reasons.push(...validateTextField("verifiedAtIso", iso, { skipPhoneCheck: true }));
	}

	reasons.push(...validateTextField("operatorSignOff", evidence.operatorSignOff));
	reasons.push(...validateTextField("ownerSignOff", evidence.ownerSignOff));
	reasons.push(...validateTextField("softwareAndVersion", evidence.softwareAndVersion));
	reasons.push(...validateTextField("measurementSummary", evidence.measurementSummary));
	reasons.push(...validateTextField("evidenceRef", evidence.evidenceRef));

	return { ok: reasons.length === 0, reasons };
}

/**
 * Resolves NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE strictly.
 * - Unset/empty defaults to "internal-pilot" (preserving Phase 5 ?pilot=1 behavior while keeping customer routes clean).
 * - Unknown/malformed values fail closed to "off".
 */
export function resolveProductionRolloutMode(
	env?: Readonly<Record<string, string | undefined>>,
): ResolvedProductionRolloutMode {
	const raw = env?.[PRODUCTION_ROLLOUT_ENV_KEY];
	if (raw === undefined || raw === null || raw.trim() === "") {
		return {
			configuredMode: "internal-pilot",
			rawValue: null,
			invalidEnvFallback: false,
			isDefaultUnset: true,
		};
	}

	const normalized = raw.trim();
	if (
		normalized === "off" ||
		normalized === "internal-pilot" ||
		normalized === "approved-profile"
	) {
		return {
			configuredMode: normalized,
			rawValue: normalized,
			invalidEnvFallback: false,
			isDefaultUnset: false,
		};
	}

	return {
		configuredMode: "off",
		rawValue: normalized,
		invalidEnvFallback: true,
		isDefaultUnset: false,
	};
}

/**
 * Five-layer fail-closed rollout gate evaluator.
 * Production export is allowed ONLY when:
 * 1) env mode is explicitly "approved-profile"
 * 2) all 13/13 unique B01–B13 records exist with status "verified"
 * 3) every verified record passes strict non-placeholder/non-PII/non-URL evidence validation
 * 4) profile.approval === "approved"
 * 5) profile.unresolvedBlockers.length === 0
 */
export function evaluateProductionRolloutGate(params?: {
	profile?: WorkshopRolloutProfile;
	env?: Readonly<Record<string, string | undefined>>;
}): ProductionRolloutGateResult {
	const profile = params?.profile ?? DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT;
	const resolvedEnv = resolveProductionRolloutMode(params?.env);

	const canonicalSet = new Set<WorkshopBlockerId>(WORKSHOP_BLOCKER_IDS);
	const seen = new Map<WorkshopBlockerId, WorkshopBlockerRecord[]>();
	const duplicateIds = new Set<WorkshopBlockerId>();

	for (const record of Array.isArray(profile.blockers) ? profile.blockers : []) {
		if (!record || !canonicalSet.has(record.id)) continue;
		const list = seen.get(record.id) ?? [];
		list.push(record);
		seen.set(record.id, list);
		if (list.length > 1) {
			duplicateIds.add(record.id);
		}
	}

	const verifiedBlockers: WorkshopBlockerId[] = [];
	const pendingBlockers: WorkshopBlockerId[] = [];
	const invalidEvidenceBlockers: WorkshopBlockerId[] = [];
	const missingBlockerIds: WorkshopBlockerId[] = [];
	const blockedBySet = new Set<WorkshopBlockerId>();

	for (const id of WORKSHOP_BLOCKER_IDS) {
		const records = seen.get(id) ?? [];
		if (records.length === 0) {
			missingBlockerIds.push(id);
			blockedBySet.add(id);
			continue;
		}
		if (records.length > 1) {
			blockedBySet.add(id);
			continue;
		}
		const record = records[0];
		if (record.status !== "verified") {
			pendingBlockers.push(id);
			blockedBySet.add(id);
			continue;
		}
		const validation = validateBlockerEvidence(record.evidence);
		if (!validation.ok) {
			invalidEvidenceBlockers.push(id);
			blockedBySet.add(id);
			continue;
		}
		verifiedBlockers.push(id);
	}

	for (const unresolvedId of Array.isArray(profile.unresolvedBlockers)
		? profile.unresolvedBlockers
		: []) {
		if (canonicalSet.has(unresolvedId)) {
			blockedBySet.add(unresolvedId);
		}
	}

	const blockedBy = WORKSHOP_BLOCKER_IDS.filter((id) => blockedBySet.has(id));
	const duplicateBlockerIds = WORKSHOP_BLOCKER_IDS.filter((id) => duplicateIds.has(id));
	const hasUnresolved =
		Array.isArray(profile.unresolvedBlockers) && profile.unresolvedBlockers.length > 0;
	// Note: Frozen Phase 4 `baseProfile.approval` remains locked at "unapproved-draft";
	// Phase 6 evaluates `profile.approval` + empty `unresolvedBlockers` + 13/13 verified B01–B13 evidence.
	const profileApproved = profile.approval === "approved" && !hasUnresolved;
	const allBlockersVerified =
		verifiedBlockers.length === WORKSHOP_BLOCKER_IDS.length &&
		missingBlockerIds.length === 0 &&
		duplicateBlockerIds.length === 0 &&
		invalidEvidenceBlockers.length === 0 &&
		pendingBlockers.length === 0;
	const pendingPhysicalDevices = [...(profile.pendingPhysicalDevices ?? PENDING_PHYSICAL_DEVICES_DEFAULT)];
	const baseResult = {
		configuredMode: resolvedEnv.configuredMode,
		invalidEnvFallback: resolvedEnv.invalidEnvFallback,
		isDefaultUnset: resolvedEnv.isDefaultUnset,
		verifiedBlockerCount: verifiedBlockers.length,
		totalBlockerCount: WORKSHOP_BLOCKER_IDS.length,
		verifiedBlockers,
		pendingBlockers,
		invalidEvidenceBlockers,
		duplicateBlockerIds,
		missingBlockerIds,
		blockedBy,
		pendingPhysicalDevices,
		blockers: profile.blockers,
	};

	if (resolvedEnv.configuredMode === "off") {
		return {
			...baseResult,
			effectiveMode: "off",
			state: "DISABLED_OFF",
			misconfiguredEnvFallback: false,
			pilotUiAllowed: false,
			productionExportAllowed: false,
			stateLabelVi: "ĐÃ TẮT (kill-switch off)",
			summaryVi: resolvedEnv.invalidEnvFallback
				? "Giá trị biến môi trường rollout không hợp lệ — hệ thống đã tự khóa về chế độ off."
				: "Công tắc phát hành đang ở chế độ off — đã ẩn toàn bộ giao diện pilot và xuất xưởng.",
		};
	}

	if (resolvedEnv.configuredMode === "internal-pilot") {
		const isReadyForSignOff = !profileApproved || !allBlockersVerified;
		return {
			...baseResult,
			effectiveMode: "internal-pilot",
			state: isReadyForSignOff ? "READY_FOR_PHYSICAL_FACTORY_SIGN_OFF" : "INTERNAL_PILOT_ONLY",
			misconfiguredEnvFallback: false,
			pilotUiAllowed: true,
			productionExportAllowed: false,
			stateLabelVi: isReadyForSignOff ? "CHỜ KÝ DUYỆT XƯỞNG" : "CHỈ PILOT NỘI BỘ",
			summaryVi: `${verifiedBlockers.length}/${WORKSHOP_BLOCKER_IDS.length} B01–B13 · Chế độ: internal-pilot · Xuất sản xuất đại trà: ĐANG KHÓA.`,
		};
	}

	// configuredMode === "approved-profile"
	if (!profileApproved || !allBlockersVerified) {
		return {
			...baseResult,
			effectiveMode: "internal-pilot-locked",
			state: "LOCKED_PENDING_FACTORY_SIGN_OFF",
			misconfiguredEnvFallback: true,
			pilotUiAllowed: true,
			productionExportAllowed: false,
			stateLabelVi: "KHÓA FAIL-CLOSED · CHỜ KÝ DUYỆT XƯỞNG",
			summaryVi: `Biến môi trường đặt approved-profile nhưng hồ sơ chưa đủ 13/13 chứng cứ hợp lệ (${verifiedBlockers.length}/${WORKSHOP_BLOCKER_IDS.length} B01–B13). Hệ thống tự khóa fail-closed về pilot nội bộ.`,
		};
	}

	return {
		...baseResult,
		effectiveMode: "approved-profile",
		state: "APPROVED_PROFILE_ACTIVE",
		misconfiguredEnvFallback: false,
		pilotUiAllowed: true,
		productionExportAllowed: true,
		stateLabelVi: "ĐÃ MỞ PROFILE DUYỆT",
		summaryVi: `13/13 B01–B13 đã xác nhận hợp lệ · Chỉ biến thể nằm trong approvedVariants được phép xuất sản xuất.`,
	};
}

/**
 * Evaluates whether a specific customer/internal configuration qualifies for approved production export.
 * Automatically downgrades any unapproved, out-of-scope, or unapproved-demo variant to proof-only.
 */
export function evaluateVariantRolloutEligibility(params: {
	gate: ProductionRolloutGateResult;
	profile?: WorkshopRolloutProfile;
	config: KeychainConfig;
	catalogApproval?: "approved" | "unapproved-demo" | string;
}): VariantRolloutEligibilityResult {
	const { gate, config, catalogApproval } = params;
	const profile = params.profile ?? DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT;
	const reasons: string[] = [];

	if (!gate.productionExportAllowed) {
		reasons.push("Cổng phát hành đang khóa fail-closed (chưa đủ 13/13 bằng chứng B01–B13 được duyệt).");
		return { productionAllowed: false, fallbackMode: "proof-only", reasonsVi: reasons };
	}

	const scope = profile.approvedVariants;
	const effectiveBackMode: BackMode =
		config.acrylicId === "clear" ? config.backMode : "material";
	const sizeMm = config.sizeCm * 10;

	if (scope.requiresApprovedCatalogEntries && catalogApproval === "unapproved-demo") {
		reasons.push("Biến thể đang dùng mục catalog unapproved-demo.");
	}
	if (!scope.acrylicIds.includes(config.acrylicId)) {
		reasons.push(`Chất liệu ${config.acrylicId} chưa nằm trong approvedVariants.`);
	}
	if (!scope.thicknessMm.includes(config.material.thicknessMm)) {
		reasons.push(`Độ dày ${config.material.thicknessMm} mm chưa nằm trong approvedVariants.`);
	}
	if (!scope.shapeTypes.includes(config.shape.type)) {
		reasons.push(`Loại dáng ${config.shape.type} chưa nằm trong approvedVariants.`);
	}
	if (config.shape.type === "frame" && !scope.frameIds.includes(config.shape.frameId)) {
		reasons.push(`Khung ${config.shape.frameId} chưa nằm trong approvedVariants.`);
	}
	if (!scope.ringIds.includes(config.ringId)) {
		reasons.push(`Khoen ${config.ringId} chưa nằm trong approvedVariants.`);
	}
	if (!scope.backModes.includes(effectiveBackMode)) {
		reasons.push(`Chế độ mặt sau ${effectiveBackMode} chưa nằm trong approvedVariants.`);
	}
	if (!scope.sizeRangeMm || sizeMm < scope.sizeRangeMm.min || sizeMm > scope.sizeRangeMm.max) {
		reasons.push(`Kích thước ${sizeMm} mm nằm ngoài khoảng được duyệt.`);
	}

	if (reasons.length > 0) {
		return { productionAllowed: false, fallbackMode: "proof-only", reasonsVi: reasons };
	}

	return {
		productionAllowed: true,
		fallbackMode: "approved-production",
		reasonsVi: [],
	};
}

export function groupWorkshopBlockers(blockers: readonly WorkshopBlockerRecord[]) {
	return WORKSHOP_BLOCKER_GROUP_META.map((meta) => ({
		...meta,
		items: meta.ids
			.map((id) => blockers.find((b) => b.id === id))
			.filter((item): item is WorkshopBlockerRecord => Boolean(item)),
	}));
}
