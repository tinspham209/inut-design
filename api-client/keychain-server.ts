import { createClient } from "@sanity/client";
import { createKeychainRequestFingerprint } from "@/utils/keychain/requestFingerprint";
import type { SnapshotRepository } from "@/utils/keychain/snapshotLifecycle";
import { requireServerEnv } from "@/utils/server-env";

export function getKeychainServerClient() {
	if (typeof window !== "undefined") throw new Error("Server-only Keychain adapter");
	return createClient({
		projectId: requireServerEnv("NEXT_PUBLIC_SANITY_PROJECT_ID"),
		dataset: requireServerEnv("NEXT_PUBLIC_SANITY_DATASET"),
		token: requireServerEnv("SANITY_TOKEN"),
		apiVersion: "2022-09-19",
		useCdn: false,
	});
}

export function fingerprint(value: unknown) {
	return createKeychainRequestFingerprint(value);
}
export const keychainSnapshotRepository: SnapshotRepository = {
	readDirect: async (id) => getKeychainServerClient().getDocument(id),
	createIfAbsent: async (id, config, exported = true, exportDetails) => {
		const doc = {
			_id: id,
			_type: "keychainDesign",
			config,
			exported,
			...(exportDetails ? { exportDetails } : {}),
		};
		await getKeychainServerClient().mutate([{ createIfNotExists: doc }], { returnDocuments: false, visibility: "sync" });
	},
	markExported: async (id, config, exportDetails) => {
		await getKeychainServerClient()
			.patch(id)
			.set({
				config,
				exported: true,
				...(exportDetails ? { exportDetails } : {}),
			})
			.commit({ returnDocuments: false, visibility: "sync" });
	},
};
