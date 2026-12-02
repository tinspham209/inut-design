import { createKeychainRequestFingerprint } from "@/utils/keychain/requestFingerprint";
import { toSnapshotConfig } from "@/utils/keychain/snapshotConfig";

export type KeychainSnapshot = { _id: string; config: unknown };
export type SnapshotRepository = {
	readDirect: (id: string) => Promise<KeychainSnapshot | null>;
	createIfAbsent: (id: string, config: unknown) => Promise<void>;
};

export async function saveSnapshotIdempotently(
	requestId: string,
	config: unknown,
	requestFingerprint: string,
	repository: SnapshotRepository
) {
	const id = `keychainDesign.${requestId}`;
	const prior = await repository.readDirect(id);
	if (prior) {
		return matchesFingerprint(prior, requestFingerprint)
			? { status: "replay" as const, snapshot: prior }
			: { status: "conflict" as const };
	}
	await repository.createIfAbsent(id, config);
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
