import type { NextApiRequest, NextApiResponse } from "next";

export default function handler(
	_req: NextApiRequest,
	res: NextApiResponse<{ success: false; error: string }>,
) {
	res.setHeader("Allow", "");
	return res.status(410).json({
		success: false,
		error: "Browser-supplied order notifications are disabled. Notifications use persisted orders.",
	});
}
