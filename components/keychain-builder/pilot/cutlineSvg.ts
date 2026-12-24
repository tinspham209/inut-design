import type { FrameSvgData } from "../geometry/frameSvg";
import {
	PILOT_CUT_STROKE_COLOR,
	PILOT_CUT_STROKE_MM,
	type PilotBoundsMm,
} from "./types";

const PATH_TOKEN_RE =
	/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;

function fmtMm(value: number): string {
	if (!Number.isFinite(value)) {
		throw new Error("Tọa độ SVG đường cắt không hữu hạn.");
	}
	const rounded = Math.abs(value) < 1e-9 ? 0 : Number(value.toFixed(3));
	return rounded.toFixed(3);
}

/**
 * Transform an SVG path string into flat absolute millimeter coordinates
 * shifted by (-minX, -minY) and scaled by mmPerUnit.
 * Supports M/m, L/l, H/h, V/v, C/c, S/s, Q/q, T/t, A/a, Z/z.
 */
export function normalizeSvgPathToMm(
	pathData: string,
	minX: number,
	minY: number,
	mmPerUnit: number,
): string {
	if (![minX, minY, mmPerUnit].every(Number.isFinite) || mmPerUnit <= 0) {
		throw new Error("Thông số chuyển đổi tọa độ SVG sang mm không hợp lệ.");
	}
	const tokens = pathData.match(PATH_TOKEN_RE);
	if (!tokens || tokens.length === 0) {
		throw new Error("Đường cắt SVG rỗng.");
	}

	const isCmd = (token: string) => /^[MmLlHhVvCcSsQqTtAaZz]$/.test(token);
	let i = 0;
	let cmd = "";
	let cx = 0;
	let cy = 0;
	let sx = 0;
	let sy = 0;
	let subpathCount = 0;
	let closed = false;
	const out: string[] = [];

	const readNum = () => {
		const raw = tokens[i++];
		const num = raw === undefined ? NaN : Number(raw);
		if (!Number.isFinite(num)) {
			throw new Error(`Lệnh SVG ${cmd || "?"} thiếu hoặc sai tọa độ số.`);
		}
		return num;
	};
	const tx = (x: number) => fmtMm((x - minX) * mmPerUnit);
	const ty = (y: number) => fmtMm((y - minY) * mmPerUnit);
	const ts = (d: number) => fmtMm(Math.abs(d) * mmPerUnit);

	while (i < tokens.length) {
		if (isCmd(tokens[i])) {
			cmd = tokens[i++];
		} else if (!cmd) {
			throw new Error("Đường cắt SVG không bắt đầu bằng lệnh hợp lệ.");
		}

		if (cmd === "Z" || cmd === "z") {
			out.push("Z");
			cx = sx;
			cy = sy;
			closed = true;
			cmd = "";
			continue;
		}
		if (cmd === "M" || cmd === "m") {
			const x = readNum();
			const y = readNum();
			cx = cmd === "m" ? cx + x : x;
			cy = cmd === "m" ? cy + y : y;
			sx = cx;
			sy = cy;
			subpathCount += 1;
			closed = false;
			out.push(`M ${tx(cx)} ${ty(cy)}`);
			cmd = cmd === "m" ? "l" : "L";
			continue;
		}
		if (cmd === "L" || cmd === "l") {
			const x = readNum();
			const y = readNum();
			cx = cmd === "l" ? cx + x : x;
			cy = cmd === "l" ? cy + y : y;
			out.push(`L ${tx(cx)} ${ty(cy)}`);
			continue;
		}
		if (cmd === "H" || cmd === "h") {
			const x = readNum();
			cx = cmd === "h" ? cx + x : x;
			out.push(`H ${tx(cx)}`);
			continue;
		}
		if (cmd === "V" || cmd === "v") {
			const y = readNum();
			cy = cmd === "v" ? cy + y : y;
			out.push(`V ${ty(cy)}`);
			continue;
		}
		if (cmd === "C" || cmd === "c") {
			const x1 = readNum();
			const y1 = readNum();
			const x2 = readNum();
			const y2 = readNum();
			const x = readNum();
			const y = readNum();
			const ax1 = cmd === "c" ? cx + x1 : x1;
			const ay1 = cmd === "c" ? cy + y1 : y1;
			const ax2 = cmd === "c" ? cx + x2 : x2;
			const ay2 = cmd === "c" ? cy + y2 : y2;
			cx = cmd === "c" ? cx + x : x;
			cy = cmd === "c" ? cy + y : y;
			out.push(`C ${tx(ax1)} ${ty(ay1)} ${tx(ax2)} ${ty(ay2)} ${tx(cx)} ${ty(cy)}`);
			continue;
		}
		if (cmd === "S" || cmd === "s") {
			const x2 = readNum();
			const y2 = readNum();
			const x = readNum();
			const y = readNum();
			const ax2 = cmd === "s" ? cx + x2 : x2;
			const ay2 = cmd === "s" ? cy + y2 : y2;
			cx = cmd === "s" ? cx + x : x;
			cy = cmd === "s" ? cy + y : y;
			out.push(`S ${tx(ax2)} ${ty(ay2)} ${tx(cx)} ${ty(cy)}`);
			continue;
		}
		if (cmd === "Q" || cmd === "q") {
			const x1 = readNum();
			const y1 = readNum();
			const x = readNum();
			const y = readNum();
			const ax1 = cmd === "q" ? cx + x1 : x1;
			const ay1 = cmd === "q" ? cy + y1 : y1;
			cx = cmd === "q" ? cx + x : x;
			cy = cmd === "q" ? cy + y : y;
			out.push(`Q ${tx(ax1)} ${ty(ay1)} ${tx(cx)} ${ty(cy)}`);
			continue;
		}
		if (cmd === "T" || cmd === "t") {
			const x = readNum();
			const y = readNum();
			cx = cmd === "t" ? cx + x : x;
			cy = cmd === "t" ? cy + y : y;
			out.push(`T ${tx(cx)} ${ty(cy)}`);
			continue;
		}
		if (cmd === "A" || cmd === "a") {
			const rx = readNum();
			const ry = readNum();
			const xAxisRotation = readNum();
			const largeArcFlag = readNum();
			const sweepFlag = readNum();
			const x = readNum();
			const y = readNum();
			cx = cmd === "a" ? cx + x : x;
			cy = cmd === "a" ? cy + y : y;
			const rotStr = Number.isInteger(xAxisRotation)
				? String(xAxisRotation)
				: Number(xAxisRotation.toFixed(3)).toString();
			out.push(
				`A ${ts(rx)} ${ts(ry)} ${rotStr} ${largeArcFlag ? 1 : 0} ${sweepFlag ? 1 : 0} ${tx(cx)} ${ty(cy)}`,
			);
			continue;
		}
		throw new Error(`Không hỗ trợ lệnh SVG: ${cmd}`);
	}

	if (subpathCount !== 1) {
		throw new Error(
			`Đường cắt ngoài phải là đúng 1 contour kín (phát hiện ${subpathCount} subpath).`,
		);
	}
	if (!closed) {
		throw new Error("Đường cắt ngoài chưa được đóng bằng lệnh Z.");
	}
	return out.join(" ");
}

export type BuiltCutlineSvg = {
	svg: string;
	widthMm: number;
	heightMm: number;
	holeCxMm: number;
	holeCyMm: number;
	holeRadiusMm: number;
	sourcePathKind: "die-cut-outer" | "frame-cut";
	strokeColor: string;
	strokeWidthMm: number;
};

/**
 * Generates a flat, origin-aligned millimeter `cut/cutline.svg`.
 * - For `die-cut` (`holeAlreadyInPath === true`), uses `frame.printPath` (`geometry.outerPath`)
 *   so the embedded hole in `frame.cutPath` is NEVER cut twice.
 * - Normalizes non-zero fixed frame viewBox origins to (0, 0) in mm.
 * - Emits separate `<g id="cut-outer">` and `<g id="cut-hole">` with neutral 0.1 mm draft stroke (pending B08).
 */
export function buildCutlineSvg(
	frame: FrameSvgData,
	sizeCm: number,
): BuiltCutlineSvg {
	const [minX, minY, sourceWidth, sourceHeight] = frame.viewBox;
	if (
		![minX, minY, sourceWidth, sourceHeight, sizeCm].every(Number.isFinite) ||
		sourceWidth <= 0 ||
		sourceHeight <= 0 ||
		sizeCm <= 0
	) {
		throw new Error("Thông số viewBox hoặc sizeCm không hợp lệ để tạo cutline.svg.");
	}

	const maxSource = Math.max(sourceWidth, sourceHeight);
	const mmPerUnit = (sizeCm * 10) / maxSource;
	const widthMm = sourceWidth * mmPerUnit;
	const heightMm = sourceHeight * mmPerUnit;

	const useDieCutOuter = Boolean(frame.holeAlreadyInPath);
	const rawOuterPath = useDieCutOuter ? frame.printPath : frame.cutPath;
	const outerPathMm = normalizeSvgPathToMm(rawOuterPath, minX, minY, mmPerUnit);

	const holeCxMm = (frame.hole.cx - minX) * mmPerUnit;
	const holeCyMm = (frame.hole.cy - minY) * mmPerUnit;
	const holeRadiusMm = frame.hole.radiusMm;
	if (
		!Number.isFinite(holeCxMm) ||
		!Number.isFinite(holeCyMm) ||
		!Number.isFinite(holeRadiusMm) ||
		holeRadiusMm <= 0
	) {
		throw new Error("Tọa độ hoặc bán kính lỗ treo Ø4 mm không hợp lệ.");
	}

	const wStr = fmtMm(widthMm);
	const hStr = fmtMm(heightMm);
	const cxStr = fmtMm(holeCxMm);
	const cyStr = fmtMm(holeCyMm);
	const rStr = fmtMm(holeRadiusMm);

	// Note: xmlns uses the standard SVG XML namespace URI (validated explicitly below).
	const svg = [
		`<?xml version="1.0" encoding="UTF-8"?>`,
		`<svg xmlns="http://www.w3.org/2000/svg" width="${wStr}mm" height="${hStr}mm" viewBox="0 0 ${wStr} ${hStr}">`,
		`  <g id="cut-outer" fill="none" stroke="${PILOT_CUT_STROKE_COLOR}" stroke-width="${PILOT_CUT_STROKE_MM}">`,
		`    <path id="cut-outer-path" d="${outerPathMm}"/>`,
		`  </g>`,
		`  <g id="cut-hole" fill="none" stroke="${PILOT_CUT_STROKE_COLOR}" stroke-width="${PILOT_CUT_STROKE_MM}">`,
		`    <circle id="cut-hole-1" cx="${cxStr}" cy="${cyStr}" r="${rStr}"/>`,
		`  </g>`,
		`</svg>`,
		"",
	].join("\n");

	const result: BuiltCutlineSvg = {
		svg,
		widthMm: Number(wStr),
		heightMm: Number(hStr),
		holeCxMm: Number(cxStr),
		holeCyMm: Number(cyStr),
		holeRadiusMm: Number(rStr),
		sourcePathKind: useDieCutOuter ? "die-cut-outer" : "frame-cut",
		strokeColor: PILOT_CUT_STROKE_COLOR,
		strokeWidthMm: PILOT_CUT_STROKE_MM,
	};

	const validation = validateCutlineSvg(result.svg, {
		widthMm: result.widthMm,
		heightMm: result.heightMm,
	});
	if (!validation.ok) {
		throw new Error(`cutline.svg không vượt qua kiểm định an toàn: ${validation.errors.join("; ")}`);
	}

	return result;
}

export type CutlineValidationResult = {
	ok: boolean;
	errors: string[];
	widthMm?: number;
	heightMm?: number;
	holeRadiusMm?: number;
};

/**
 * Pure structural, geometric, and security validator for `cut/cutline.svg`.
 * Used both inside unit tests and the Self-Verification Gate.
 */
export function validateCutlineSvg(
	svgText: string,
	expectedBoundsMm?: PilotBoundsMm,
): CutlineValidationResult {
	const errors: string[] = [];
	if (typeof svgText !== "string" || svgText.trim().length === 0) {
		return { ok: false, errors: ["Nội dung SVG rỗng."] };
	}

	// Strip only the exact standard SVG namespace before checking external URLs.
	const withoutStdNs = svgText.replaceAll('xmlns="http://www.w3.org/2000/svg"', "");

	const forbiddenChecks: Array<[RegExp, string]> = [
		[/<script\b/i, "Chứa thẻ <script> bị cấm."],
		[/javascript:/i, "Chứa giao thức javascript: bị cấm."],
		[/https?:\/\//i, "Chứa URL ngoài bị cấm."],
		[/xlink:href/i, "Chứa xlink:href bị cấm."],
		[/\bhref\s*=/i, "Chứa thuộc tính href bị cấm."],
		[/<image\b/i, "Chứa thẻ <image> bị cấm."],
		[/<foreignObject\b/i, "Chứa thẻ <foreignObject> bị cấm."],
		[/<style\b/i, "Chứa thẻ <style> bị cấm."],
		[/<text\b/i, "Chứa thẻ <text> bị cấm."],
		[/<filter\b/i, "Chứa thẻ <filter> bị cấm."],
		[/\bon[a-z]+\s*=/i, "Chứa event handler HTML/SVG bị cấm."],
		[/\btransform\s*=/i, "Chứa thuộc tính transform bị cấm (phải dùng tọa độ phẳng mm)."],
		[/\bNaN\b|\bInfinity\b/i, "Chứa giá trị số NaN/Infinity."],
	];
	for (const [pattern, msg] of forbiddenChecks) {
		if (pattern.test(withoutStdNs)) {
			errors.push(msg);
		}
	}

	const svgMatch = svgText.match(
		/<svg[^>]*\bwidth="([0-9.]+)mm"[^>]*\bheight="([0-9.]+)mm"[^>]*\bviewBox="0 0 ([0-9.]+) ([0-9.]+)"/,
	);
	if (!svgMatch) {
		errors.push("Thiếu width/height đơn vị mm hoặc viewBox gốc (0, 0).");
		return { ok: false, errors };
	}

	const widthMm = Number(svgMatch[1]);
	const heightMm = Number(svgMatch[2]);
	const vbW = Number(svgMatch[3]);
	const vbH = Number(svgMatch[4]);
	if (
		![widthMm, heightMm, vbW, vbH].every(Number.isFinite) ||
		widthMm <= 0 ||
		heightMm <= 0 ||
		Math.abs(widthMm - vbW) > 0.002 ||
		Math.abs(heightMm - vbH) > 0.002
	) {
		errors.push("Kích thước width/height mm không khớp viewBox.");
	}

	if (expectedBoundsMm) {
		if (
			Math.abs(widthMm - expectedBoundsMm.widthMm) > 0.02 ||
			Math.abs(heightMm - expectedBoundsMm.heightMm) > 0.02
		) {
			errors.push(
				`Kích thước SVG (${widthMm}×${heightMm} mm) lệch so với manifest (${expectedBoundsMm.widthMm}×${expectedBoundsMm.heightMm} mm).`,
			);
		}
	}

	const outerGroupCount = (svgText.match(/id="cut-outer"/g) || []).length;
	const holeGroupCount = (svgText.match(/id="cut-hole"/g) || []).length;
	if (outerGroupCount !== 1) {
		errors.push(`Phải có đúng 1 nhóm id="cut-outer" (thực tế: ${outerGroupCount}).`);
	}
	if (holeGroupCount !== 1) {
		errors.push(`Phải có đúng 1 nhóm id="cut-hole" (thực tế: ${holeGroupCount}).`);
	}

	const pathMatches = [...svgText.matchAll(/<path\b[^>]*\bd="([^"]+)"[^>]*\/?>/g)];
	if (pathMatches.length !== 1) {
		errors.push(`Phải có đúng 1 <path> đường cắt ngoài (thực tế: ${pathMatches.length}).`);
	} else {
		const d = pathMatches[0][1];
		const mCount = (d.match(/[Mm]/g) || []).length;
		if (mCount !== 1) {
			errors.push(`Đường cắt ngoài không được chứa nhiều subpath/lỗ nhúng (M count=${mCount}).`);
		}
		if (!/[Zz]\s*$/.test(d.trim())) {
			errors.push("Đường cắt ngoài phải kết thúc bằng Z.");
		}
	}

	const circleMatches = [
		...svgText.matchAll(
			/<circle\b[^>]*\bcx="([0-9.-]+)"[^>]*\bcy="([0-9.-]+)"[^>]*\br="([0-9.]+)"[^>]*\/?>/g,
		),
	];
	let holeRadiusMm: number | undefined;
	if (circleMatches.length !== 1) {
		errors.push(`Phải có đúng 1 <circle> lỗ treo (thực tế: ${circleMatches.length}).`);
	} else {
		const cx = Number(circleMatches[0][1]);
		const cy = Number(circleMatches[0][2]);
		holeRadiusMm = Number(circleMatches[0][3]);
		if (Math.abs(holeRadiusMm - 2) > 0.002) {
			errors.push(`Bán kính lỗ treo phải bằng 2 mm (Ø4 mm), thực tế ${holeRadiusMm} mm.`);
		}
		if (
			!Number.isFinite(cx) ||
			!Number.isFinite(cy) ||
			cx <= 0 ||
			cy <= 0 ||
			cx >= widthMm ||
			cy >= heightMm
		) {
			errors.push("Tâm lỗ treo nằm ngoài biên đường cắt mm.");
		}
	}

	return {
		ok: errors.length === 0,
		errors,
		widthMm,
		heightMm,
		holeRadiusMm,
	};
}
