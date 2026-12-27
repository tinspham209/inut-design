import {
	createDieCutGeometry,
	getDieCutErrorCode,
	type DieCutErrorCode,
	type DieCutGeometry,
} from "./dieCut";
import type { AlphaSourcePlacement } from "./imageAlpha";

type Request = {
	revision: number;
	width: number;
	height: number;
	alpha: ArrayBuffer;
	sourcePlacement?: AlphaSourcePlacement;
	sizeCm: number;
	tolerancePx: number;
	paddingPx: number;
};

type Response = {
	revision: number;
	geometry?: DieCutGeometry;
	error?: string;
	errorCode?: DieCutErrorCode;
};

self.onmessage = (event: MessageEvent<Request>) => {
	const request = event.data;
	try {
		const alpha = new Uint8Array(request.alpha);
		const geometry = createDieCutGeometry(
			{ width: request.width, height: request.height, alpha, sourcePlacement: request.sourcePlacement },
			request.sizeCm,
			request.tolerancePx,
			request.paddingPx,
			{ sourcePlacement: request.sourcePlacement },
		);
		const response: Response = { revision: request.revision, geometry };
		self.postMessage(response);
	} catch (error) {
		const response: Response = {
			revision: request.revision,
			error: error instanceof Error ? error.message : "Không thể tạo đường cắt.",
			errorCode: getDieCutErrorCode(error),
		};
		self.postMessage(response);
	}
};
