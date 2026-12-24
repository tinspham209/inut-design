import { CanvasTexture, SRGBColorSpace } from "three";
import type { FrameSvgData } from "../geometry/frameSvg";
import type { KeychainConfig } from "../types";
import { get3dBackTextureOrientation } from "../preview/stageView";
import { renderKeychain2d, type RenderSide } from "./render2d";

export async function createDesignTexture(frame: FrameSvgData, config: KeychainConfig, image: CanvasImageSource | undefined, side: RenderSide) {
	const canvas = document.createElement("canvas");
	canvas.width = 512; canvas.height = Math.round(512 * frame.viewBox[3] / frame.viewBox[2]);
	const backOrientation =
		side === "back"
			? get3dBackTextureOrientation(config.acrylicId === "clear" ? config.backMode : "material")
			: undefined;
	await renderKeychain2d(canvas, frame, config, image, side, undefined, undefined, {
		isTexture: true,
		...(backOrientation ? { backOrientation } : {}),
	});
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.flipY = true; texture.needsUpdate = true;
	return texture;
}
