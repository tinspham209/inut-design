import { createKeychainRequestFingerprint } from "@/utils/keychain/requestFingerprint";
import { toSnapshotConfig } from "@/utils/keychain/snapshotConfig";

export type KeychainExportDetails = {
	format: "png" | "customer-proof";
	faceMode?: "front" | "back" | "both" | "cutline";
	scope?: "full-keychain" | "charm-only";
	scale?: number;
	pxPerCm?: number;
	proofTheme?: "light" | "neutral" | "dark";
	exportedAt?: string;
};

export function sanitizeKeychainExportDetails(raw: unknown): KeychainExportDetails | undefined {
	if (!raw || typeof raw !== "object") return undefined;
	const input = raw as Record<string, unknown>;
	if (input.format !== "png" && input.format !== "customer-proof") return undefined;
	const details: KeychainExportDetails = { format: input.format };
	if (
		input.faceMode === "front" ||
		input.faceMode === "back" ||
		input.faceMode === "both" ||
		input.faceMode === "cutline"
	) {
		details.faceMode = input.faceMode;
	}
	if (input.scope === "full-keychain" || input.scope === "charm-only") {
		details.scope = input.scope;
	}
	if (typeof input.scale === "number" && Number.isFinite(input.scale) && input.scale >= 1 && input.scale <= 10) {
		details.scale = input.scale;
	}
	if (
		typeof input.pxPerCm === "number" &&
		Number.isFinite(input.pxPerCm) &&
		input.pxPerCm >= 50 &&
		input.pxPerCm <= 1200
	) {
		details.pxPerCm = Math.round(input.pxPerCm);
	}
	if (input.proofTheme === "light" || input.proofTheme === "neutral" || input.proofTheme === "dark") {
		details.proofTheme = input.proofTheme;
	}
	if (typeof input.exportedAt === "string" && !Number.isNaN(Date.parse(input.exportedAt))) {
		details.exportedAt = input.exportedAt;
	}
	return details;
}

export type KeychainSnapshot = {
	_id: string;
	config: unknown;
	exported?: boolean;
	exportDetails?: KeychainExportDetails;
};
export type SnapshotRepository = {
	readDirect: (id: string) => Promise<KeychainSnapshot | null>;
	createIfAbsent: (
		id: string,
		config: unknown,
		exported?: boolean,
		exportDetails?: KeychainExportDetails
	) => Promise<void>;
	markExported?: (
		id: string,
		config: unknown,
		exportDetails?: KeychainExportDetails
	) => Promise<void>;
};

export async function saveSnapshotIdempotently(
	requestId: string,
	config: unknown,
	requestFingerprint: string,
	repository: SnapshotRepository,
	options?: { exported?: boolean; exportDetails?: KeychainExportDetails }
) {
	const id = `keychainDesign.${requestId}`;
	const exported = options?.exported ?? true;
	const exportDetails = options?.exportDetails;
	const prior = await repository.readDirect(id);
	if (prior) {
		if (matchesFingerprint(prior, requestFingerprint)) {
			if (exported && (prior.exported === false || exportDetails) && repository.markExported) {
				await repository.markExported(id, config, exportDetails);
				return {
					status: "replay" as const,
					snapshot: { ...prior, config, exported: true, ...(exportDetails ? { exportDetails } : {}) },
				};
			}
			return { status: "replay" as const, snapshot: prior };
		}
		if (exported && prior.exported === false && repository.markExported) {
			await repository.markExported(id, config, exportDetails);
			return {
				status: "replay" as const,
				snapshot: { ...prior, config, exported: true, ...(exportDetails ? { exportDetails } : {}) },
			};
		}
		return { status: "conflict" as const };
	}
	await repository.createIfAbsent(id, config, exported, exportDetails);
	const saved = await repository.readDirect(id);
	if (!saved) throw new Error("Snapshot creation was not visible after write");
	if (!matchesFingerprint(saved, requestFingerprint)) return { status: "conflict" as const };
	return { status: "created" as const, snapshot: saved };
}

function matchesFingerprint(snapshot: KeychainSnapshot, current: string) {
	return createKeychainRequestFingerprint(toSnapshotConfig(snapshot.config as Record<string, unknown>)) === current;
}

export async function readSnapshotById(requestId: string, repository: SnapshotRepository) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return { status: 400 as const };
	const snapshot = await repository.readDirect(`keychainDesign.${requestId}`);
	if (!snapshot) return { status: 404 as const };
	return { status: 200 as const, snapshot };
}
