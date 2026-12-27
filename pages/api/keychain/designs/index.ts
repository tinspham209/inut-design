import type { NextApiRequest, NextApiResponse } from "next";
import { fingerprint, keychainSnapshotRepository } from "@/api-client/keychain-server";
import { isKeychainRequestId, validateKeychainServerConfig } from "@/utils/keychain/serverValidation";
import {
	sanitizeKeychainExportDetails,
	saveSnapshotIdempotently,
} from "@/utils/keychain/snapshotLifecycle";
import { toSnapshotConfig } from "@/utils/keychain/snapshotConfig";
import rateLimit, { getRequestRateLimitToken } from "@/utils/rateLimit";
import { validateBrowserJsonRequest } from "@/utils/server/request-guard";

const limiter = rateLimit({ interval: 60_000, uniqueTokenPerInterval: 1000 });
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
	if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
	const requestError = validateBrowserJsonRequest(req);
	if (requestError) return res.status(requestError.status).json({ error: requestError.error });
	try { await limiter.check(res as unknown as Response, 12, getRequestRateLimitToken(req)); }
	catch { return res.status(429).json({ error: "Quá nhiều lượt xuất. Vui lòng thử lại sau." }); }
	const { requestId, config, exported: rawExported, exportDetails: rawExportDetails } = req.body || {};
	if (!isKeychainRequestId(requestId) || !validateKeychainServerConfig(config)) return res.status(400).json({ error: "Cấu hình thiết kế không hợp lệ." });
	const exported = typeof rawExported === "boolean" ? rawExported : true;
	const exportDetails = sanitizeKeychainExportDetails(rawExportDetails);
	const canonicalConfig = toSnapshotConfig(config);
	const digest = fingerprint(canonicalConfig);
	try {
		const result = await saveSnapshotIdempotently(requestId, canonicalConfig, digest, keychainSnapshotRepository, { exported, exportDetails });
		if (result.status === "conflict") return res.status(409).json({ error: "Mã yêu cầu đã được dùng cho thiết kế khác." });
		const status = result.status === "created" ? 201 : 200;
		return res.status(status).json({ id: requestId, url: `/builder/keychain?design=${requestId}` });
	} catch {
		return res.status(500).json({ error: "Không lưu được thiết kế. Vui lòng thử lại." });
	}
}
