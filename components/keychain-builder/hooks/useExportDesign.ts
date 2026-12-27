import { useCallback, useEffect, useRef, useState } from "react";
import { saveKeychainSnapshot, type KeychainSnapshotResponse } from "@/api-client/keychain";
import { createKeychainRequestFingerprint } from "@/utils/keychain/requestFingerprint";
import { toSnapshotConfig } from "@/utils/keychain/snapshotConfig";
import type { KeychainExportDetails } from "@/utils/keychain/snapshotLifecycle";
import type { KeychainConfig } from "../types";

export function createKeychainUuid(): string {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6] & 0x0f) | 0x40;
	bytes[8] = (bytes[8] & 0x3f) | 0x80;
	const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function uuid() {
	return createKeychainUuid();
}

type CachedSnapshotEntry = { id: string; url?: string };

export type SessionExportManager = {
	snapshots: Map<string, CachedSnapshotEntry>;
	seedSnapshot: (id: string, config: KeychainConfig) => void;
	exportDesign: (params: {
		config: KeychainConfig;
		render: () => Promise<Blob>;
		resolveConfig: (draft: KeychainConfig) => Promise<KeychainConfig>;
		saveSnapshot?: (config: unknown, requestId: string) => Promise<KeychainSnapshotResponse>;
		onDownload?: (png: Blob, snapshot: KeychainSnapshotResponse) => void;
		preferredRequestId?: string;
		forceSyncMetadata?: boolean;
	}) => Promise<KeychainSnapshotResponse>;
};

/** Manage session snapshot fingerprint caching, retry idempotency, and render-first export ordering. */
export function createSessionExportManager(): SessionExportManager {
	const snapshots = new Map<string, CachedSnapshotEntry>();

	const seedSnapshot = (id: string, config: KeychainConfig) => {
		const fingerprint = createKeychainRequestFingerprint(toSnapshotConfig(config));
		snapshots.set(fingerprint, { id, url: `/builder/keychain?design=${id}` });
	};

	const saveResolvedSnapshot = async (
		persistedConfig: KeychainConfig,
		saveSnapshot: (config: unknown, requestId: string) => Promise<KeychainSnapshotResponse>,
		preferredRequestId?: string,
		forceSyncMetadata = false
	): Promise<KeychainSnapshotResponse> => {
		const fingerprint = createKeychainRequestFingerprint(toSnapshotConfig(persistedConfig));
		const existing = snapshots.get(fingerprint);
		if (existing?.url && !forceSyncMetadata) {
			return { id: existing.id, url: existing.url };
		}

		const requestId = existing?.id || preferredRequestId || uuid();
		if (!existing) {
			snapshots.set(fingerprint, { id: requestId });
		}

		const saved = await saveSnapshot(persistedConfig, requestId);
		snapshots.set(fingerprint, { id: saved.id, url: saved.url });
		return saved;
	};

	const exportDesign: SessionExportManager["exportDesign"] = async ({
		config,
		render,
		resolveConfig,
		saveSnapshot = saveKeychainSnapshot,
		onDownload,
		preferredRequestId,
		forceSyncMetadata = false,
	}) => {
		const png = await render();
		const persistedConfig = await resolveConfig(config);
		const snapshot = await saveResolvedSnapshot(
			persistedConfig,
			saveSnapshot,
			preferredRequestId,
			forceSyncMetadata
		);
		onDownload?.(png, snapshot);
		return snapshot;
	};

	return { snapshots, seedSnapshot, exportDesign };
}

export type ExportDesignOutcome = { status: "completed"; url: string } | { status: "stale" };

/** Create a revision-safe async export coordinator that ignores superseded responses and errors. */
export function createRevisionExportGuard() {
	let latestRevision = 0;
	let activeExportId = 0;

	return {
		syncRevision(nextRevision: number) {
			if (nextRevision !== latestRevision) {
				latestRevision = nextRevision;
				activeExportId += 1;
				return true;
			}
			return false;
		},
		start() {
			const requestId = ++activeExportId;
			const startedRevision = latestRevision;
			return {
				requestId,
				startedRevision,
				isCurrent: () =>
					requestId === activeExportId && startedRevision === latestRevision,
			};
		},
		getLatestRevision: () => latestRevision,
		getActiveExportId: () => activeExportId,
	};
}

export function useExportDesign(configRevision?: number) {
	const [status, setStatus] = useState<"idle" | "pending" | "error" | "success">("idle");
	const [error, setError] = useState<string | null>(null);
	const [link, setLink] = useState<string | null>(null);
	const managerRef = useRef<SessionExportManager | null>(null);
	if (!managerRef.current) {
		managerRef.current = createSessionExportManager();
	}
	const manager = managerRef.current;
	const guardRef = useRef<ReturnType<typeof createRevisionExportGuard> | null>(null);
	if (!guardRef.current) {
		guardRef.current = createRevisionExportGuard();
	}
	const guard = guardRef.current;

	useEffect(() => {
		guard.syncRevision(configRevision ?? 0);
		setLink(null);
		setError(null);
		setStatus("idle");
	}, [configRevision, guard]);

	const seedSnapshot = useCallback(
		(id: string, config: KeychainConfig) => {
			manager.seedSnapshot(id, config);
		},
		[manager]
	);

	const exportDesign = useCallback(
		async (
			config: KeychainConfig,
			render: () => Promise<Blob>,
			resolveConfig: (draft: KeychainConfig) => Promise<KeychainConfig>,
			preferredRequestId?: string,
			exportDetails?: KeychainExportDetails
		): Promise<ExportDesignOutcome> => {
			const token = guard.start();

			setStatus("pending");
			setError(null);
			try {
				const snapshot = await manager.exportDesign({
					config,
					render,
					resolveConfig,
					preferredRequestId,
					forceSyncMetadata: Boolean(exportDetails),
					saveSnapshot: (persistedConfig, requestId) =>
						saveKeychainSnapshot(persistedConfig, requestId, {
							exported: true,
							exportDetails,
						}),
					onDownload: (png, saved) => {
						if (!token.isCurrent()) return;
						const objectUrl = URL.createObjectURL(png);
						const anchor = document.createElement("a");
						anchor.href = objectUrl;
						anchor.download = `keychain-${saved.id}.png`;
						anchor.click();
						window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
					},
				});
				if (!token.isCurrent()) return { status: "stale" };
				setLink(new URL(snapshot.url, window.location.origin).toString());
				setStatus("success");
				return { status: "completed", url: snapshot.url };
			} catch (reason) {
				if (!token.isCurrent()) return { status: "stale" };
				setStatus("error");
				setError(
					reason instanceof Error ? reason.message : "Không thể xuất thiết kế. Vui lòng thử lại."
				);
				throw reason;
			}
		},
		[guard, manager]
	);

	return { exportDesign, seedSnapshot, status, error, link };
}
