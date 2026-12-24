import type {
	KeychainWorkshopProfile,
	WorkshopBlockerId,
} from "@/data/keychain/workshopProfiles";
import type {
	ProductionRolloutEffectiveMode,
	ProductionRolloutGateResult,
	ProductionRolloutMode,
	ProductionRolloutState,
} from "@/data/keychain/workshopRollout";
import type { FrameSvgData } from "../geometry/frameSvg";
import type { DieCutStatus } from "../hooks/useDieCutGeometry";
import type { ImageAlphaKind } from "../image/inputSelection";
import type { VariantSlotId } from "../image/variantComparison";
import type {
	EffectiveSourceDpiReport,
	PhysicalDimensionsReport,
} from "../inspection/dimensions";
import type { TechnicalPreflightReport } from "../inspection/preflight";
import type { WhiteMaskAnalysisResult } from "../inspection/whiteMask";
import type { RenderSide } from "../render/render2d";
import type { AcrylicId, BackMode, KeychainConfig } from "../types";

export const PILOT_MANIFEST_SCHEMA_VERSION = 1 as const;
export const PILOT_FORMAT_ID = "inut-keychain-workshop-pilot" as const;
export const PILOT_RELEASE_STATUS = "INTERNAL_DRAFT_ONLY" as const;
export const PILOT_APPROVAL_STATUS = "unapproved-draft" as const;
export const PILOT_MAX_RASTER_SIDE_PX = 2048;
export const PILOT_MAX_RASTER_PIXELS = 4_194_304; // 2048 * 2048
export const PILOT_DETERMINISTIC_DOS_DATE = 0x5c21; // 2026-01-01
export const PILOT_DETERMINISTIC_DOS_TIME = 0x0000; // 00:00:00
export const PILOT_CUT_STROKE_MM = 0.1;
export const PILOT_CUT_STROKE_COLOR = "#000000";

export type PilotHardBlockCode =
	| "DEMO_SAMPLE_ACTIVE"
	| "ART_MISSING"
	| "GEOMETRY_PENDING"
	| "CONTOUR_DEGENERATE"
	| "SOURCE_DPI_LOW"
	| "WHITE_MASK_EMPTY"
	| "SOURCE_DECODE_OR_MEMORY";

export type PilotEligibilityIssue = {
	code: string;
	severity: "block" | "warning" | "info";
	targetFace?: "front" | "back" | "both";
	messageVi: string;
	remediationVi: string;
	actual?: string;
	threshold?: string;
	blockerRef?: string;
};

export type PilotEligibilityInput = {
	config: KeychainConfig;
	profile?: KeychainWorkshopProfile;
	isDemoSample?: boolean;
	frame?: FrameSvgData | null;
	dieCutStatus?: DieCutStatus;
	dieCutReady?: boolean;
	dieCutSourceStatus?: "ready" | "processing" | "error";
	dieCutError?: string;
	frontDpi?: EffectiveSourceDpiReport | null;
	backDpi?: EffectiveSourceDpiReport | null;
	whiteMask?: WhiteMaskAnalysisResult | null;
	preflight?: TechnicalPreflightReport | null;
	dimensions?: PhysicalDimensionsReport | null;
	decodeError?: string | null;
	memoryLimitError?: string | null;
	frontAlphaKind?: ImageAlphaKind;
};

export type PilotEligibilityResult = {
	eligible: boolean;
	hardBlocks: PilotEligibilityIssue[];
	warnings: PilotEligibilityIssue[];
	infos: PilotEligibilityIssue[];
	allIssues: PilotEligibilityIssue[];
	plannedFiles: string[];
	summaryVi: string;
};

export type PilotFileRole =
	| "cut-vector"
	| "print-front"
	| "print-back"
	| "white-mask-front"
	| "white-mask-back"
	| "reference-proof"
	| "readme";

export type PilotManifestFileEntry = {
	role: PilotFileRole;
	path: string;
	mimeType: string;
	bytes: number;
	sha256: string;
};

export type PilotBoundsMm = {
	widthMm: number;
	heightMm: number;
};

export type PilotWhiteMaskStats = {
	mode: "artwork-alpha" | "solid-fill-backing-draft";
	alphaThreshold: number;
	holeExcluded: true;
	colorSpace: "rgba-white-on-transparent";
	coveredPixelCount: number;
	opaqueWhitePixelCount: number;
	semiTransparentPixelCount: number;
	coveragePercent: number;
	holeArtCollision: boolean;
	holeCollisionPixelCount: number;
	noteVi: string;
};

export type PilotRolloutGateSummary = {
	state: ProductionRolloutState;
	configuredMode: ProductionRolloutMode;
	effectiveMode: ProductionRolloutEffectiveMode;
	misconfiguredEnvFallback: boolean;
	verifiedBlockerCount: number;
	totalBlockerCount: number;
	productionExportAllowed: boolean;
	pendingPhysicalDevices: readonly string[];
};

export type PilotManifestV1 = {
	schemaVersion: typeof PILOT_MANIFEST_SCHEMA_VERSION;
	format: typeof PILOT_FORMAT_ID;
	releaseStatus: typeof PILOT_RELEASE_STATUS;
	approval: typeof PILOT_APPROVAL_STATUS;
	operatorReviewRequired: true;
	unresolvedBlockers: readonly WorkshopBlockerId[];
	generatedAtIso: string;
	designRef: string;
	revisions: {
		designRevision: number;
		geometryRevision: number;
		activeVariantId: VariantSlotId;
		activeVariantLabel?: string;
		geometryAlgorithmRevision: string;
	};
	profile: {
		id: string;
		revision: string;
		approval: typeof PILOT_APPROVAL_STATUS;
		printTargetDpi: number;
		warnSourceDpi: number;
		errorSourceDpi: number;
		whiteMaskAlphaThreshold: number;
	};
	units: "mm";
	sizeSemantic: {
		selectedSizeCm: number;
		includesLug: true;
		noteVi: string;
	};
	geometry: {
		shapeType: "frame" | "die-cut";
		shapeId: string;
		finishedBoundsMm: PilotBoundsMm;
		printableBoundsMm: PilotBoundsMm;
		placedFaceBoundsMm: {
			front: PilotBoundsMm | null;
			backCustom: PilotBoundsMm | null;
		};
		canvasBoundsMm: {
			originX: 0;
			originY: 0;
			widthMm: number;
			heightMm: number;
		};
		hole: {
			cxMm: number;
			cyMm: number;
			diameterMm: number;
		};
		border: {
			kind: "die-cut-mm" | "frame-scale-px";
			cutBorderPx: number;
			borderMm?: number;
			printScale?: number;
			noteVi: string;
		};
		vectorFile: "cut/cutline.svg";
		cutStrokeConvention: {
			strokeColor: string;
			strokeWidthMm: number;
			kerfCompensationApplied: false;
			noteVi: string;
		};
	};
	material: {
		acrylicId: AcrylicId;
		thicknessMm: number;
		ringId: string;
		hardwareIncludedInPrintFiles: false;
	};
	raster: {
		outputDpi: number;
		pixelWidth: number;
		pixelHeight: number;
		originMm: { x: 0; y: 0 };
		rounding: "Math.round(mm * dpi / 25.4)";
		physChunkWritten: true;
		pixelsPerMeter: number;
		sourceDpi: {
			front: EffectiveSourceDpiReport | null;
			backCustom: EffectiveSourceDpiReport | null;
		};
	};
	faces: {
		effectiveBackMode: BackMode;
		printSides: 1 | 2;
		front: {
			file: "print/front.png";
			orientation: "front-viewed-draft";
			mirrorApplied: false;
		};
		back: {
			file: "print/back.png" | null;
			orientation: "mirrored-front-draft" | "custom-back-draft" | "not-printed";
			mirrorApplied: boolean;
			noteVi: string;
		};
	};
	ink: {
		whiteMaskFront: PilotWhiteMaskStats & { file: "print/white-mask.png" };
		whiteMaskBack: (PilotWhiteMaskStats & { file: "print/white-mask-back.png" }) | null;
	};
	preflight: {
		report: TechnicalPreflightReport | null;
		pilotEligibility: {
			eligible: boolean;
			hardBlockCount: number;
			warningCount: number;
			infoCount: number;
			warnings: PilotEligibilityIssue[];
			infos: PilotEligibilityIssue[];
		};
	};
	rolloutGate?: PilotRolloutGateSummary;
	files: PilotManifestFileEntry[];
};

export type PilotRevisionGuard = {
	requestId: number;
	designRevision: number;
	geometryRevision: number;
	activeVariantId: VariantSlotId;
};

export type PilotFrozenSnapshot = {
	guard: PilotRevisionGuard;
	config: KeychainConfig;
	frame: FrameSvgData | null;
	frontImage?: CanvasImageSource & { width: number; height: number };
	backImage?: CanvasImageSource & { width: number; height: number };
	activeVariantLabel?: string;
	activeView: RenderSide;
	isDemoSample: boolean;
	frontAlphaKind?: ImageAlphaKind;
	dieCutStatus?: DieCutStatus;
	dieCutReady?: boolean;
	dieCutSourceStatus?: "ready" | "processing" | "error";
	dieCutError?: string;
	dimensions: PhysicalDimensionsReport | null;
	frontDpi: EffectiveSourceDpiReport | null;
	backDpi: EffectiveSourceDpiReport | null;
	whiteMask: WhiteMaskAnalysisResult | null;
	preflight: TechnicalPreflightReport | null;
	profile: KeychainWorkshopProfile;
	rolloutGate?: ProductionRolloutGateResult;
	createdAt?: Date;
};

export type PilotZipVerificationCheck = {
	id: string;
	ok: boolean;
	detail: string;
};

export type PilotZipVerificationResult = {
	ok: boolean;
	errors: string[];
	checks: PilotZipVerificationCheck[];
	entryPaths: string[];
	manifest: PilotManifestV1 | null;
};

export type PilotBuildStage =
	| "validating"
	| "cutline"
	| "print-layers"
	| "proof"
	| "manifest"
	| "zipping"
	| "verifying"
	| "done";

export type PilotBuildResult = {
	filename: string;
	zipBytes: Uint8Array;
	manifest: PilotManifestV1;
	verification: PilotZipVerificationResult;
	eligibility: PilotEligibilityResult;
	guard: PilotRevisionGuard;
};

export class PilotExportError extends Error {
	readonly code: string;
	readonly eligibility?: PilotEligibilityResult;
	readonly verification?: PilotZipVerificationResult;

	constructor(
		code: string,
		message: string,
		options?: {
			eligibility?: PilotEligibilityResult;
			verification?: PilotZipVerificationResult;
		},
	) {
		super(message);
		this.name = "PilotExportError";
		this.code = code;
		this.eligibility = options?.eligibility;
		this.verification = options?.verification;
	}
}
