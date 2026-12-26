/**
 * Independent SVG contour measurement oracle for keychain die-cut geometry verification.
 * Evaluates final serialized millimeter SVG paths directly against placed source pixel footprints
 * without sharing any solver or grid code with components/keychain-builder/geometry/dieCut.ts.
 */

const PATH_TOKEN_RE =
	/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;

function cubicTangent(p0, p1, p2, p3, t) {
	const u = 1 - t;
	return {
		x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
		y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
	};
}

function quadTangent(p0, p1, p2, t) {
	const u = 1 - t;
	return {
		x: 2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
		y: 2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y),
	};
}

function pointToLineDist(p, a, b) {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const len = Math.hypot(dx, dy);
	if (len < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
	return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
}

function angleBetweenDeg(v1, v2) {
	const l1 = Math.hypot(v1.x, v1.y);
	const l2 = Math.hypot(v2.x, v2.y);
	if (l1 < 1e-9 || l2 < 1e-9) return 0;
	const dot = Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / (l1 * l2)));
	return (Math.acos(dot) * 180) / Math.PI;
}

/**
 * Convert SVG elliptical arc to center parameterization and sample points.
 */
function sampleSvgArc(p0, rxIn, ryIn, xAxisRotDeg, largeArc, sweep, p1, maxChordMm) {
	let rx = Math.abs(rxIn);
	let ry = Math.abs(ryIn);
	if (rx < 1e-9 || ry < 1e-9 || (Math.hypot(p1.x - p0.x, p1.y - p0.y) < 1e-9)) {
		return [p1];
	}
	const phi = (xAxisRotDeg * Math.PI) / 180;
	const cosPhi = Math.cos(phi);
	const sinPhi = Math.sin(phi);
	const dx2 = (p0.x - p1.x) / 2;
	const dy2 = (p0.y - p1.y) / 2;
	const x1p = cosPhi * dx2 + sinPhi * dy2;
	const y1p = -sinPhi * dx2 + cosPhi * dy2;

	const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
	if (lambda > 1) {
		const s = Math.sqrt(lambda);
		rx *= s;
		ry *= s;
	}
	const rx2 = rx * rx;
	const ry2 = ry * ry;
	const x1p2 = x1p * x1p;
	const y1p2 = y1p * y1p;
	const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
	const den = Math.max(1e-12, rx2 * y1p2 + ry2 * x1p2);
	const coef = (largeArc === sweep ? -1 : 1) * Math.sqrt(num / den);
	const cxp = (coef * rx * y1p) / ry;
	const cyp = (-coef * ry * x1p) / rx;

	const cx = cosPhi * cxp - sinPhi * cyp + (p0.x + p1.x) / 2;
	const cy = sinPhi * cxp + cosPhi * cyp + (p0.y + p1.y) / 2;

	const vecAngle = (ux, uy, vx, vy) => {
		const sign = ux * vy - uy * vx < 0 ? -1 : 1;
		const dot = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / Math.max(1e-12, Math.hypot(ux, uy) * Math.hypot(vx, vy))));
		return sign * Math.acos(dot);
	};
	const ux = (x1p - cxp) / rx;
	const uy = (y1p - cyp) / ry;
	const vx = (-x1p - cxp) / rx;
	const vy = (-y1p - cyp) / ry;
	const theta1 = vecAngle(1, 0, ux, uy);
	let dTheta = vecAngle(ux, uy, vx, vy);
	if (!sweep && dTheta > 0) dTheta -= Math.PI * 2;
	if (sweep && dTheta < 0) dTheta += Math.PI * 2;

	const arcLen = Math.abs(dTheta) * Math.max(rx, ry);
	const steps = Math.max(4, Math.ceil(arcLen / Math.max(0.01, maxChordMm)));
	const pts = [];
	for (let s = 1; s <= steps; s += 1) {
		const th = theta1 + (dTheta * s) / steps;
		const ex = rx * Math.cos(th);
		const ey = ry * Math.sin(th);
		pts.push({
			x: cosPhi * ex - sinPhi * ey + cx,
			y: sinPhi * ex + cosPhi * ey + cy,
		});
	}
	return pts;
}

function sampleCubicAdaptive(p0, p1, p2, p3, maxChordMm, maxFlatnessMm, out, depth = 0) {
	const chord = Math.hypot(p3.x - p0.x, p3.y - p0.y);
	const d1 = pointToLineDist(p1, p0, p3);
	const d2 = pointToLineDist(p2, p0, p3);
	const flatness = Math.max(d1, d2);
	if ((chord <= maxChordMm && flatness <= maxFlatnessMm) || depth >= 10) {
		out.push(p3);
		return;
	}
	const m01 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
	const m12 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
	const m23 = { x: (p2.x + p3.x) / 2, y: (p2.y + p3.y) / 2 };
	const m012 = { x: (m01.x + m12.x) / 2, y: (m01.y + m12.y) / 2 };
	const m123 = { x: (m12.x + m23.x) / 2, y: (m12.y + m23.y) / 2 };
	const mid = { x: (m012.x + m123.x) / 2, y: (m012.y + m123.y) / 2 };
	sampleCubicAdaptive(p0, m01, m012, mid, maxChordMm, maxFlatnessMm, out, depth + 1);
	sampleCubicAdaptive(mid, m123, m23, p3, maxChordMm, maxFlatnessMm, out, depth + 1);
}

function sampleQuadAdaptive(p0, p1, p2, maxChordMm, maxFlatnessMm, out, depth = 0) {
	const chord = Math.hypot(p2.x - p0.x, p2.y - p0.y);
	const flatness = pointToLineDist(p1, p0, p2);
	if ((chord <= maxChordMm && flatness <= maxFlatnessMm) || depth >= 10) {
		out.push(p2);
		return;
	}
	const m01 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
	const m12 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
	const mid = { x: (m01.x + m12.x) / 2, y: (m01.y + m12.y) / 2 };
	sampleQuadAdaptive(p0, m01, mid, maxChordMm, maxFlatnessMm, out, depth + 1);
	sampleQuadAdaptive(mid, m12, p2, maxChordMm, maxFlatnessMm, out, depth + 1);
}

function sampleLine(p0, p1, maxChordMm, out) {
	const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
	if (dist < 1e-12) return;
	const steps = Math.max(1, Math.ceil(dist / Math.max(0.01, maxChordMm)));
	for (let s = 1; s <= steps; s += 1) {
		const t = s / steps;
		out.push({ x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t });
	}
}

/**
 * Parse an SVG path `d` attribute into structured subpaths with adaptive dense sampling
 * and exact segment start/end tangents.
 */
export function parseSvgPathToSubpaths(pathData, options = {}) {
	const maxChordMm = options.maxChordMm ?? 0.02;
	const maxFlatnessMm = options.maxFlatnessMm ?? 0.002;
	const tokens = typeof pathData === "string" ? pathData.match(PATH_TOKEN_RE) : null;
	if (!tokens || tokens.length === 0) return [];

	const isCmd = (tok) => /^[MmLlHhVvCcSsQqTtAaZz]$/.test(tok);
	const subpaths = [];
	let currentSub = null;
	let i = 0;
	let cmd = "";
	let prevCmd = "";
	let cx = 0;
	let cy = 0;
	let sx = 0;
	let sy = 0;
	let lastCtrlX = 0;
	let lastCtrlY = 0;

	const readNum = () => {
		const raw = tokens[i++];
		const num = raw === undefined ? NaN : Number(raw);
		if (!Number.isFinite(num)) throw new Error(`Invalid SVG numeric token near command ${cmd}`);
		return num;
	};

	const ensureSub = () => {
		if (!currentSub) {
			currentSub = {
				points: [{ x: cx, y: cy }],
				segments: [],
				closedByZ: false,
				seamGapMm: 0,
			};
			subpaths.push(currentSub);
		}
		return currentSub;
	};

	while (i < tokens.length) {
		if (isCmd(tokens[i])) {
			cmd = tokens[i++];
		}
		if (!cmd) break;

		if (cmd === "Z" || cmd === "z") {
			const sub = ensureSub();
			sub.closedByZ = true;
			const gap = Math.hypot(cx - sx, cy - sy);
			sub.seamGapMm = gap;
			if (gap > 1e-6) {
				const p0 = { x: cx, y: cy };
				const p1 = { x: sx, y: sy };
				const tan = { x: p1.x - p0.x, y: p1.y - p0.y };
				sub.segments.push({ type: "Z-line", start: p0, end: p1, startTangent: tan, endTangent: tan });
				sampleLine(p0, p1, maxChordMm, sub.points);
			}
			cx = sx;
			cy = sy;
			prevCmd = cmd;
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
			currentSub = {
				points: [{ x: cx, y: cy }],
				segments: [],
				closedByZ: false,
				seamGapMm: 0,
			};
			subpaths.push(currentSub);
			prevCmd = cmd;
			cmd = cmd === "m" ? "l" : "L";
			continue;
		}
		if (cmd === "L" || cmd === "l") {
			const x = readNum();
			const y = readNum();
			const p0 = { x: cx, y: cy };
			cx = cmd === "l" ? cx + x : x;
			cy = cmd === "l" ? cy + y : y;
			const p1 = { x: cx, y: cy };
			const sub = ensureSub();
			if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 1e-9) {
				const tan = { x: p1.x - p0.x, y: p1.y - p0.y };
				sub.segments.push({ type: "L", start: p0, end: p1, startTangent: tan, endTangent: tan });
				sampleLine(p0, p1, maxChordMm, sub.points);
			}
			prevCmd = cmd;
			continue;
		}
		if (cmd === "H" || cmd === "h") {
			const x = readNum();
			const p0 = { x: cx, y: cy };
			cx = cmd === "h" ? cx + x : x;
			const p1 = { x: cx, y: cy };
			const sub = ensureSub();
			if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 1e-9) {
				const tan = { x: p1.x - p0.x, y: p1.y - p0.y };
				sub.segments.push({ type: "L", start: p0, end: p1, startTangent: tan, endTangent: tan });
				sampleLine(p0, p1, maxChordMm, sub.points);
			}
			prevCmd = cmd;
			continue;
		}
		if (cmd === "V" || cmd === "v") {
			const y = readNum();
			const p0 = { x: cx, y: cy };
			cy = cmd === "v" ? cy + y : y;
			const p1 = { x: cx, y: cy };
			const sub = ensureSub();
			if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 1e-9) {
				const tan = { x: p1.x - p0.x, y: p1.y - p0.y };
				sub.segments.push({ type: "L", start: p0, end: p1, startTangent: tan, endTangent: tan });
				sampleLine(p0, p1, maxChordMm, sub.points);
			}
			prevCmd = cmd;
			continue;
		}
		if (cmd === "C" || cmd === "c") {
			const x1 = readNum();
			const y1 = readNum();
			const x2 = readNum();
			const y2 = readNum();
			const x = readNum();
			const y = readNum();
			const p0 = { x: cx, y: cy };
			const p1 = { x: cmd === "c" ? cx + x1 : x1, y: cmd === "c" ? cy + y1 : y1 };
			const p2 = { x: cmd === "c" ? cx + x2 : x2, y: cmd === "c" ? cy + y2 : y2 };
			const p3 = { x: cmd === "c" ? cx + x : x, y: cmd === "c" ? cy + y : y };
			const sub = ensureSub();
			let st = cubicTangent(p0, p1, p2, p3, 0);
			if (Math.hypot(st.x, st.y) < 1e-9) st = cubicTangent(p0, p1, p2, p3, 1e-3);
			let et = cubicTangent(p0, p1, p2, p3, 1);
			if (Math.hypot(et.x, et.y) < 1e-9) et = cubicTangent(p0, p1, p2, p3, 1 - 1e-3);
			sub.segments.push({ type: "C", start: p0, end: p3, c1: p1, c2: p2, startTangent: st, endTangent: et });
			sampleCubicAdaptive(p0, p1, p2, p3, maxChordMm, maxFlatnessMm, sub.points);
			lastCtrlX = p2.x;
			lastCtrlY = p2.y;
			cx = p3.x;
			cy = p3.y;
			prevCmd = cmd;
			continue;
		}
		if (cmd === "S" || cmd === "s") {
			const x2 = readNum();
			const y2 = readNum();
			const x = readNum();
			const y = readNum();
			const p0 = { x: cx, y: cy };
			const reflect = /[CcSs]/.test(prevCmd);
			const p1 = reflect ? { x: 2 * cx - lastCtrlX, y: 2 * cy - lastCtrlY } : { x: cx, y: cy };
			const p2 = { x: cmd === "s" ? cx + x2 : x2, y: cmd === "s" ? cy + y2 : y2 };
			const p3 = { x: cmd === "s" ? cx + x : x, y: cmd === "s" ? cy + y : y };
			const sub = ensureSub();
			let st = cubicTangent(p0, p1, p2, p3, 0);
			if (Math.hypot(st.x, st.y) < 1e-9) st = cubicTangent(p0, p1, p2, p3, 1e-3);
			let et = cubicTangent(p0, p1, p2, p3, 1);
			if (Math.hypot(et.x, et.y) < 1e-9) et = cubicTangent(p0, p1, p2, p3, 1 - 1e-3);
			sub.segments.push({ type: "C", start: p0, end: p3, c1: p1, c2: p2, startTangent: st, endTangent: et });
			sampleCubicAdaptive(p0, p1, p2, p3, maxChordMm, maxFlatnessMm, sub.points);
			lastCtrlX = p2.x;
			lastCtrlY = p2.y;
			cx = p3.x;
			cy = p3.y;
			prevCmd = cmd;
			continue;
		}
		if (cmd === "Q" || cmd === "q") {
			const x1 = readNum();
			const y1 = readNum();
			const x = readNum();
			const y = readNum();
			const p0 = { x: cx, y: cy };
			const p1 = { x: cmd === "q" ? cx + x1 : x1, y: cmd === "q" ? cy + y1 : y1 };
			const p2 = { x: cmd === "q" ? cx + x : x, y: cmd === "q" ? cy + y : y };
			const sub = ensureSub();
			let st = quadTangent(p0, p1, p2, 0);
			if (Math.hypot(st.x, st.y) < 1e-9) st = quadTangent(p0, p1, p2, 1e-3);
			let et = quadTangent(p0, p1, p2, 1);
			if (Math.hypot(et.x, et.y) < 1e-9) et = quadTangent(p0, p1, p2, 1 - 1e-3);
			sub.segments.push({ type: "Q", start: p0, end: p2, c1: p1, startTangent: st, endTangent: et });
			sampleQuadAdaptive(p0, p1, p2, maxChordMm, maxFlatnessMm, sub.points);
			lastCtrlX = p1.x;
			lastCtrlY = p1.y;
			cx = p2.x;
			cy = p2.y;
			prevCmd = cmd;
			continue;
		}
		if (cmd === "T" || cmd === "t") {
			const x = readNum();
			const y = readNum();
			const p0 = { x: cx, y: cy };
			const reflect = /[QqTt]/.test(prevCmd);
			const p1 = reflect ? { x: 2 * cx - lastCtrlX, y: 2 * cy - lastCtrlY } : { x: cx, y: cy };
			const p2 = { x: cmd === "t" ? cx + x : x, y: cmd === "t" ? cy + y : y };
			const sub = ensureSub();
			let st = quadTangent(p0, p1, p2, 0);
			if (Math.hypot(st.x, st.y) < 1e-9) st = quadTangent(p0, p1, p2, 1e-3);
			let et = quadTangent(p0, p1, p2, 1);
			if (Math.hypot(et.x, et.y) < 1e-9) et = quadTangent(p0, p1, p2, 1 - 1e-3);
			sub.segments.push({ type: "Q", start: p0, end: p2, c1: p1, startTangent: st, endTangent: et });
			sampleQuadAdaptive(p0, p1, p2, maxChordMm, maxFlatnessMm, sub.points);
			lastCtrlX = p1.x;
			lastCtrlY = p1.y;
			cx = p2.x;
			cy = p2.y;
			prevCmd = cmd;
			continue;
		}
		if (cmd === "A" || cmd === "a") {
			const rx = readNum();
			const ry = readNum();
			const rot = readNum();
			const largeArc = readNum();
			const sweep = readNum();
			const x = readNum();
			const y = readNum();
			const p0 = { x: cx, y: cy };
			cx = cmd === "a" ? cx + x : x;
			cy = cmd === "a" ? cy + y : y;
			const p1 = { x: cx, y: cy };
			const sub = ensureSub();
			const pts = sampleSvgArc(p0, rx, ry, rot, Boolean(largeArc), Boolean(sweep), p1, maxChordMm);
			const st = pts.length > 0 ? { x: pts[0].x - p0.x, y: pts[0].y - p0.y } : { x: 1, y: 0 };
			const prevP = pts.length >= 2 ? pts[pts.length - 2] : p0;
			const et = { x: p1.x - prevP.x, y: p1.y - prevP.y };
			sub.segments.push({ type: "A", start: p0, end: p1, startTangent: st, endTangent: et });
			for (const pt of pts) sub.points.push(pt);
			prevCmd = cmd;
			continue;
		}
		throw new Error(`Unsupported SVG path command: ${cmd}`);
	}

	// Remove duplicate closing point if coincident with start, keeping closure metadata.
	for (const sub of subpaths) {
		if (sub.points.length >= 2) {
			const first = sub.points[0];
			const last = sub.points[sub.points.length - 1];
			const gap = Math.hypot(last.x - first.x, last.y - first.y);
			if (!sub.closedByZ) {
				sub.seamGapMm = gap;
			}
			if (gap < 1e-6) {
				sub.points.pop();
			}
		}
	}

	return subpaths;
}

/** Exact Euclidean distance from point (px, py) to axis-aligned rectangle [x0, x1] x [y0, y1]. */
export function pointToRectDist(px, py, x0, y0, x1, y1) {
	const dx = px < x0 ? x0 - px : px > x1 ? px - x1 : 0;
	const dy = py < y0 ? y0 - py : py > y1 ? py - y1 : 0;
	return Math.hypot(dx, dy);
}

/** Exact Euclidean distance from point (px, py) to segment AB. */
export function pointToSegmentDist(px, py, ax, ay, bx, by) {
	const abx = bx - ax;
	const aby = by - ay;
	const lenSq = abx * abx + aby * aby;
	if (lenSq < 1e-18) return Math.hypot(px - ax, py - ay);
	const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
	return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
}

/** Exact segment-segment intersection test (proper or touching). */
function segmentsIntersect(a1, a2, b1, b2) {
	const cross = (o, p, q) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
	const onSeg = (p, q, r) =>
		q.x >= Math.min(p.x, r.x) - 1e-9 &&
		q.x <= Math.max(p.x, r.x) + 1e-9 &&
		q.y >= Math.min(p.y, r.y) - 1e-9 &&
		q.y <= Math.max(p.y, r.y) + 1e-9;

	if (
		Math.max(a1.x, a2.x) < Math.min(b1.x, b2.x) - 1e-9 ||
		Math.max(b1.x, b2.x) < Math.min(a1.x, a2.x) - 1e-9 ||
		Math.max(a1.y, a2.y) < Math.min(b1.y, b2.y) - 1e-9 ||
		Math.max(b1.y, b2.y) < Math.min(a1.y, a2.y) - 1e-9
	) {
		return false;
	}
	const d1 = cross(b1, b2, a1);
	const d2 = cross(b1, b2, a2);
	const d3 = cross(a1, a2, b1);
	const d4 = cross(a1, a2, b2);
	if (((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9))) {
		return true;
	}
	if (Math.abs(d1) <= 1e-9 && onSeg(b1, a1, b2)) return true;
	if (Math.abs(d2) <= 1e-9 && onSeg(b1, a2, b2)) return true;
	if (Math.abs(d3) <= 1e-9 && onSeg(a1, b1, a2)) return true;
	if (Math.abs(d4) <= 1e-9 && onSeg(a1, b2, a2)) return true;
	return false;
}

/** Detect self-intersections in a closed polyline using spatial hashing. */
export function findPolylineSelfIntersections(points) {
	const n = points.length;
	if (n < 4) return [];
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const p of points) {
		if (p.x < minX) minX = p.x;
		if (p.y < minY) minY = p.y;
		if (p.x > maxX) maxX = p.x;
		if (p.y > maxY) maxY = p.y;
	}
	const cellSize = Math.max(0.25, Math.max(maxX - minX, maxY - minY) / 64);
	const grid = new Map();
	const addCell = (cx, cy, segIdx) => {
		const k = `${cx},${cy}`;
		let list = grid.get(k);
		if (!list) {
			list = [];
			grid.set(k, list);
		}
		list.push(segIdx);
	};
	for (let i = 0; i < n; i += 1) {
		const a = points[i];
		const b = points[(i + 1) % n];
		const cx0 = Math.floor(Math.min(a.x, b.x) / cellSize);
		const cx1 = Math.floor(Math.max(a.x, b.x) / cellSize);
		const cy0 = Math.floor(Math.min(a.y, b.y) / cellSize);
		const cy1 = Math.floor(Math.max(a.y, b.y) / cellSize);
		for (let cy = cy0; cy <= cy1; cy += 1) {
			for (let cx = cx0; cx <= cx1; cx += 1) {
				addCell(cx, cy, i);
			}
		}
	}

	const hits = [];
	const seenPairs = new Set();
	for (const segs of grid.values()) {
		for (let aIdx = 0; aIdx < segs.length; aIdx += 1) {
			for (let bIdx = aIdx + 1; bIdx < segs.length; bIdx += 1) {
				const i = Math.min(segs[aIdx], segs[bIdx]);
				const j = Math.max(segs[aIdx], segs[bIdx]);
				// Skip adjacent segments (including wrap-around)
				if (j === i + 1 || (i === 0 && j === n - 1)) continue;
				const pairKey = `${i}:${j}`;
				if (seenPairs.has(pairKey)) continue;
				seenPairs.add(pairKey);
				if (segmentsIntersect(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) {
					hits.push({ segA: i, segB: j, pointA: points[i], pointB: points[j] });
					if (hits.length >= 16) return hits;
				}
			}
		}
	}
	return hits;
}

/** Ray-casting point-in-polygon test. */
export function pointInPolygon(x, y, polygon) {
	let inside = false;
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
		const xi = polygon[i].x;
		const yi = polygon[i].y;
		const xj = polygon[j].x;
		const yj = polygon[j].y;
		const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
		if (intersects) inside = !inside;
	}
	return inside;
}

/**
 * Analyze connected components and exterior-exposed boundary pixels of a binary alpha mask.
 * Returns pixel coordinates with pixel-edge rectangles in mm using exact imageBoundsMm.
 */
function analyzePlacedSourceMask(mask, imageBoundsMm) {
	const { width, height, alpha } = mask;
	const scaleX = imageBoundsMm.width / width;
	const scaleY = imageBoundsMm.height / height;
	const ox = imageBoundsMm.x;
	const oy = imageBoundsMm.y;

	// 1. Exterior background flood-fill (4-connected) on padded (width+2)x(height+2) grid
	//    so enclosed interior transparent holes are NOT treated as exterior.
	const pw = width + 2;
	const ph = height + 2;
	const extBg = new Uint8Array(pw * ph);
	const queue = new Int32Array(pw * ph);
	let head = 0;
	let tail = 0;
	extBg[0] = 1;
	queue[tail++] = 0;
	while (head < tail) {
		const idx = queue[head++];
		const px = idx % pw;
		const py = (idx - px) / pw;
		const neighbors = [
			[px - 1, py],
			[px + 1, py],
			[px, py - 1],
			[px, py + 1],
		];
		for (const [nx, ny] of neighbors) {
			if (nx < 0 || ny < 0 || nx >= pw || ny >= ph) continue;
			const nIdx = ny * pw + nx;
			if (extBg[nIdx]) continue;
			const sx = nx - 1;
			const sy = ny - 1;
			const occupied = sx >= 0 && sy >= 0 && sx < width && sy < height && alpha[sy * width + sx] === 1;
			if (!occupied) {
				extBg[nIdx] = 1;
				queue[tail++] = nIdx;
			}
		}
	}

	// 2. Label 8-connected foreground components and extract boundary pixels.
	const compId = new Int32Array(width * height);
	let numComponents = 0;
	const componentSamples = [];
	const allBoundaryPixels = [];
	const exposedBoundaryPixels = [];
	const stack = [];

	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			const idx = y * width + x;
			if (!alpha[idx]) continue;

			if (!compId[idx]) {
				numComponents += 1;
				compId[idx] = numComponents;
				stack.push(idx);
				componentSamples.push({
					id: numComponents,
					cx: ox + (x + 0.5) * scaleX,
					cy: oy + (y + 0.5) * scaleY,
					count: 0,
				});
				while (stack.length > 0) {
					const cur = stack.pop();
					componentSamples[numComponents - 1].count += 1;
					const cx = cur % width;
					const cy = (cur - cx) / width;
					for (let dy = -1; dy <= 1; dy += 1) {
						for (let dx = -1; dx <= 1; dx += 1) {
							if (dx === 0 && dy === 0) continue;
							const nx = cx + dx;
							const ny = cy + dy;
							if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
							const nIdx = ny * width + nx;
							if (alpha[nIdx] && !compId[nIdx]) {
								compId[nIdx] = numComponents;
								stack.push(nIdx);
							}
						}
					}
				}
			}

			// Check 4-neighbors for boundary and exterior exposure
			const nUp = y === 0 || !alpha[(y - 1) * width + x];
			const nDown = y === height - 1 || !alpha[(y + 1) * width + x];
			const nLeft = x === 0 || !alpha[y * width + (x - 1)];
			const nRight = x === width - 1 || !alpha[y * width + (x + 1)];
			if (nUp || nDown || nLeft || nRight) {
				const rect = {
					px: x,
					py: y,
					x0: ox + x * scaleX,
					y0: oy + y * scaleY,
					x1: ox + (x + 1) * scaleX,
					y1: oy + (y + 1) * scaleY,
					cx: ox + (x + 0.5) * scaleX,
					cy: oy + (y + 0.5) * scaleY,
					comp: compId[idx],
				};
				allBoundaryPixels.push(rect);

				const extUp = extBg[y * pw + (x + 1)] === 1;
				const extDown = extBg[(y + 2) * pw + (x + 1)] === 1;
				const extLeft = extBg[(y + 1) * pw + x] === 1;
				const extRight = extBg[(y + 1) * pw + (x + 2)] === 1;
				if (extUp || extDown || extLeft || extRight) {
					// Record outward edge midpoints with unit outward normals for exact reverse distance measurement
					const edges = [];
					if (extUp) edges.push({ x: rect.cx, y: rect.y0, nx: 0, ny: -1 });
					if (extDown) edges.push({ x: rect.cx, y: rect.y1, nx: 0, ny: 1 });
					if (extLeft) edges.push({ x: rect.x0, y: rect.cy, nx: -1, ny: 0 });
					if (extRight) edges.push({ x: rect.x1, y: rect.cy, nx: 1, ny: 0 });
					exposedBoundaryPixels.push({ ...rect, edges });
				}
			}
		}
	}

	return {
		scaleX,
		scaleY,
		numComponents,
		componentSamples,
		allBoundaryPixels,
		exposedBoundaryPixels,
	};
}

/** Build spatial grid over pixel-footprint rectangles for exact nearest-rectangle queries. */
function buildRectSpatialGrid(rects, cellSizeMm) {
	const grid = new Map();
	let minGx = Infinity;
	let minGy = Infinity;
	let maxGx = -Infinity;
	let maxGy = -Infinity;
	for (let i = 0; i < rects.length; i += 1) {
		const r = rects[i];
		const gx0 = Math.floor(r.x0 / cellSizeMm);
		const gx1 = Math.floor(r.x1 / cellSizeMm);
		const gy0 = Math.floor(r.y0 / cellSizeMm);
		const gy1 = Math.floor(r.y1 / cellSizeMm);
		if (gx0 < minGx) minGx = gx0;
		if (gx1 > maxGx) maxGx = gx1;
		if (gy0 < minGy) minGy = gy0;
		if (gy1 > maxGy) maxGy = gy1;
		for (let gy = gy0; gy <= gy1; gy += 1) {
			for (let gx = gx0; gx <= gx1; gx += 1) {
				const k = `${gx},${gy}`;
				let list = grid.get(k);
				if (!list) {
					list = [];
					grid.set(k, list);
				}
				list.push(i);
			}
		}
	}

	const queryNearest = (px, py) => {
		const cgx = Math.floor(px / cellSizeMm);
		const cgy = Math.floor(py / cellSizeMm);
		let best = Infinity;
		const maxRing = Math.max(
			Math.abs(cgx - minGx),
			Math.abs(cgx - maxGx),
			Math.abs(cgy - minGy),
			Math.abs(cgy - maxGy)
		) + 1;

		for (let ring = 0; ring <= maxRing; ring += 1) {
			if (ring > 0) {
				// Minimum possible distance from (px, py) to any cell at Chebyshev distance `ring`
				const ringMinDist = (ring - 1) * cellSizeMm;
				if (ringMinDist >= best) break;
			}
			const gxStart = cgx - ring;
			const gxEnd = cgx + ring;
			const gyStart = cgy - ring;
			const gyEnd = cgy + ring;
			for (let gy = gyStart; gy <= gyEnd; gy += 1) {
				for (let gx = gxStart; gx <= gxEnd; gx += 1) {
					if (ring > 0 && gx > gxStart && gx < gxEnd && gy > gyStart && gy < gyEnd) continue;
					const list = grid.get(`${gx},${gy}`);
					if (!list) continue;
					for (let j = 0; j < list.length; j += 1) {
						const r = rects[list[j]];
						const d = pointToRectDist(px, py, r.x0, r.y0, r.x1, r.y1);
						if (d < best) best = d;
					}
				}
			}
		}
		return best;
	};

	return { queryNearest };
}

/** Exact Euclidean distance and closest point from (px, py) to segment AB. */
function pointToSegmentClosest(px, py, ax, ay, bx, by) {
	const abx = bx - ax;
	const aby = by - ay;
	const lenSq = abx * abx + aby * aby;
	if (lenSq < 1e-18) return { dist: Math.hypot(px - ax, py - ay), x: ax, y: ay };
	const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
	const x = ax + t * abx;
	const y = ay + t * aby;
	return { dist: Math.hypot(px - x, py - y), x, y };
}

/** Build spatial grid over closed polyline segments for exact nearest-curve queries. */
function buildSegmentSpatialGrid(points, cellSizeMm) {
	const n = points.length;
	const grid = new Map();
	let minGx = Infinity;
	let minGy = Infinity;
	let maxGx = -Infinity;
	let maxGy = -Infinity;
	for (let i = 0; i < n; i += 1) {
		const a = points[i];
		const b = points[(i + 1) % n];
		const gx0 = Math.floor(Math.min(a.x, b.x) / cellSizeMm);
		const gx1 = Math.floor(Math.max(a.x, b.x) / cellSizeMm);
		const gy0 = Math.floor(Math.min(a.y, b.y) / cellSizeMm);
		const gy1 = Math.floor(Math.max(a.y, b.y) / cellSizeMm);
		if (gx0 < minGx) minGx = gx0;
		if (gx1 > maxGx) maxGx = gx1;
		if (gy0 < minGy) minGy = gy0;
		if (gy1 > maxGy) maxGy = gy1;
		for (let gy = gy0; gy <= gy1; gy += 1) {
			for (let gx = gx0; gx <= gx1; gx += 1) {
				const k = `${gx},${gy}`;
				let list = grid.get(k);
				if (!list) {
					list = [];
					grid.set(k, list);
				}
				list.push(i);
			}
		}
	}

	const queryNearestWithPoint = (px, py) => {
		const cgx = Math.floor(px / cellSizeMm);
		const cgy = Math.floor(py / cellSizeMm);
		let best = Infinity;
		let bestPt = null;
		const maxRing = Math.max(
			Math.abs(cgx - minGx),
			Math.abs(cgx - maxGx),
			Math.abs(cgy - minGy),
			Math.abs(cgy - maxGy)
		) + 1;

		for (let ring = 0; ring <= maxRing; ring += 1) {
			if (ring > 0) {
				const ringMinDist = (ring - 1) * cellSizeMm;
				if (ringMinDist >= best) break;
			}
			const gxStart = cgx - ring;
			const gxEnd = cgx + ring;
			const gyStart = cgy - ring;
			const gyEnd = cgy + ring;
			for (let gy = gyStart; gy <= gyEnd; gy += 1) {
				for (let gx = gxStart; gx <= gxEnd; gx += 1) {
					if (ring > 0 && gx > gxStart && gx < gxEnd && gy > gyStart && gy < gyEnd) continue;
					const list = grid.get(`${gx},${gy}`);
					if (!list) continue;
					for (let j = 0; j < list.length; j += 1) {
						const idx = list[j];
						const a = points[idx];
						const b = points[(idx + 1) % n];
						const hit = pointToSegmentClosest(px, py, a.x, a.y, b.x, b.y);
						if (hit.dist < best) {
							best = hit.dist;
							bestPt = { x: hit.x, y: hit.y };
						}
					}
				}
			}
		}
		return { dist: best, point: bestPt };
	};

	const queryNearest = (px, py) => queryNearestWithPoint(px, py).dist;

	return { queryNearest, queryNearestWithPoint };
}

function isPointInExceptionZones(pt, exceptionZones) {
	if (!exceptionZones || exceptionZones.length === 0) return false;
	for (const zone of exceptionZones) {
		if (zone.kind === "circle") {
			if (Math.hypot(pt.x - zone.cx, pt.y - zone.cy) <= zone.radiusMm) return true;
		} else if (zone.kind === "box") {
			if (pt.x >= zone.minX && pt.x <= zone.maxX && pt.y >= zone.minY && pt.y <= zone.maxY) return true;
		} else if (zone.kind === "capsule") {
			const d = pointToSegmentDist(pt.x, pt.y, zone.x1, zone.y1, zone.x2, zone.y2);
			if (d <= zone.radiusMm) return true;
		}
	}
	return false;
}

/**
 * Independent full measurement of a serialized millimeter outer SVG path + hole
 * against a placed binary source alpha mask.
 */
export function measureContourAgainstAlpha({
	outerPath,
	hole,
	mask,
	imageBoundsMm,
	expectedBorderMm,
	toleranceMm = 0.10,
	expectedSizeMm = null,
	exceptionZones = [],
	maxChordMm = 0.02,
	maxFlatnessMm = 0.002,
	skipReverseCheck = false,
}) {
	const subpaths = parseSvgPathToSubpaths(outerPath, { maxChordMm, maxFlatnessMm });
	if (subpaths.length === 0) {
		return {
			ok: false,
			reasons: ["Empty SVG path"],
			subpathCount: 0,
		};
	}

	const main = subpaths[0];
	const points = main.points;
	const isClosed = main.closedByZ && main.seamGapMm <= 1e-3;
	const selfIntersections = findPolylineSelfIntersections(points);

	// Bounding box of sampled outer curve
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const p of points) {
		if (p.x < minX) minX = p.x;
		if (p.y < minY) minY = p.y;
		if (p.x > maxX) maxX = p.x;
		if (p.y > maxY) maxY = p.y;
	}
	const widthMm = maxX - minX;
	const heightMm = maxY - minY;
	const longestDimensionMm = Math.max(widthMm, heightMm);

	// Tangent continuity at segment joins and closing seam
	let maxJoinKinkDeg = 0;
	let seamKinkDeg = 0;
	const segs = main.segments;
	if (segs.length >= 2) {
		for (let i = 0; i < segs.length; i += 1) {
			const cur = segs[i];
			const next = segs[(i + 1) % segs.length];
			const kink = angleBetweenDeg(cur.endTangent, next.startTangent);
			if (i === segs.length - 1) {
				seamKinkDeg = kink;
			} else if (kink > maxJoinKinkDeg) {
				maxJoinKinkDeg = kink;
			}
		}
	}

	// Analyze placed source alpha footprints
	const source = analyzePlacedSourceMask(mask, imageBoundsMm);
	const cellSize = Math.max(0.5, Math.min(2.0, expectedBorderMm * 0.5 || 1.0));
	const artGrid = buildRectSpatialGrid(source.allBoundaryPixels, cellSize);

	// 1. Containment of every boundary pixel & connected component
	let clippedPixelCount = 0;
	const clippedExamples = [];
	const enclosedComponents = new Set();
	for (const comp of source.componentSamples) {
		if (pointInPolygon(comp.cx, comp.cy, points)) {
			enclosedComponents.add(comp.id);
		}
	}
	for (const rect of source.allBoundaryPixels) {
		const insideCenter = pointInPolygon(rect.cx, rect.cy, points);
		const insideCorners =
			insideCenter &&
			pointInPolygon(rect.x0 + 1e-6, rect.y0 + 1e-6, points) &&
			pointInPolygon(rect.x1 - 1e-6, rect.y0 + 1e-6, points) &&
			pointInPolygon(rect.x0 + 1e-6, rect.y1 - 1e-6, points) &&
			pointInPolygon(rect.x1 - 1e-6, rect.y1 - 1e-6, points);
		if (!insideCorners) {
			clippedPixelCount += 1;
			if (clippedExamples.length < 5) {
				clippedExamples.push({ px: rect.px, py: rect.py, cx: rect.cx, cy: rect.cy });
			}
		}
	}
	const missingComponentCount = source.numComponents - enclosedComponents.size;

	// 2. Forward distance: every sampled point on outer contour -> nearest placed artwork pixel footprint
	let allMinMm = Infinity;
	let allMaxMm = -Infinity;
	let ordinaryMinMm = Infinity;
	let ordinaryMaxMm = -Infinity;
	let exceptionCount = 0;
	let ordinaryCount = 0;
	let worstInwardPoint = null;
	let worstOutwardPoint = null;
	let worstInwardErrorMm = 0; // positive means too close (distance < expectedBorderMm)
	let worstOutwardErrorMm = 0; // positive means too far on ordinary span (distance > expectedBorderMm)

	for (let i = 0; i < points.length; i += 1) {
		const pt = points[i];
		const dist = artGrid.queryNearest(pt.x, pt.y);
		if (dist < allMinMm) allMinMm = dist;
		if (dist > allMaxMm) allMaxMm = dist;

		const inwardErr = expectedBorderMm - dist;
		if (inwardErr > worstInwardErrorMm) {
			worstInwardErrorMm = inwardErr;
			worstInwardPoint = { ...pt, distMm: dist };
		}

		const inException = isPointInExceptionZones(pt, exceptionZones);
		if (inException) {
			exceptionCount += 1;
		} else {
			ordinaryCount += 1;
			if (dist < ordinaryMinMm) ordinaryMinMm = dist;
			if (dist > ordinaryMaxMm) ordinaryMaxMm = dist;
			const outwardErr = dist - expectedBorderMm;
			if (outwardErr > worstOutwardErrorMm) {
				worstOutwardErrorMm = outwardErr;
				worstOutwardPoint = { ...pt, distMm: dist };
			}
		}
	}

	// 3. Reverse distance: every exposed ordinary source edge with a reachable outward offset -> nearest outer contour segment
	let reverseMinMm = Infinity;
	let reverseMaxMm = -Infinity;
	let reverseWorstPoint = null;
	if (!skipReverseCheck && source.exposedBoundaryPixels.length > 0) {
		const curveGrid = buildSegmentSpatialGrid(points, cellSize);
		for (let i = 0; i < source.exposedBoundaryPixels.length; i += 1) {
			const pix = source.exposedBoundaryPixels[i];
			for (const edgePt of pix.edges) {
				// Check whether this exposed edge has an unoccluded, reachable outward offset at expectedBorderMm
				const probeX = edgePt.x + edgePt.nx * expectedBorderMm;
				const probeY = edgePt.y + edgePt.ny * expectedBorderMm;
				if (expectedBorderMm > 1e-4) {
					const probeDist = artGrid.queryNearest(probeX, probeY);
					if (probeDist < expectedBorderMm - 0.02) continue;
				}
				if (isPointInExceptionZones(edgePt, exceptionZones) || isPointInExceptionZones({ x: probeX, y: probeY }, exceptionZones)) {
					continue;
				}
				const hit = curveGrid.queryNearestWithPoint(edgePt.x, edgePt.y);
				if (hit.point && isPointInExceptionZones(hit.point, exceptionZones)) continue;
				if (hit.dist < reverseMinMm) reverseMinMm = hit.dist;
				if (hit.dist > reverseMaxMm) {
					reverseMaxMm = hit.dist;
					reverseWorstPoint = { x: edgePt.x, y: edgePt.y, distMm: hit.dist };
				}
			}
		}
	}

	// 4. Hole metrics: inside outer contour, distance to art, wall thickness
	let holeInsideOuter = false;
	let holeCenterToArtMm = Infinity;
	let holeEdgeToArtMm = Infinity;
	let holeWallMinMm = Infinity;
	if (hole) {
		holeInsideOuter = pointInPolygon(hole.cx, hole.cy, points);
		holeCenterToArtMm = artGrid.queryNearest(hole.cx, hole.cy);
		holeEdgeToArtMm = holeCenterToArtMm - hole.radiusMm;
		// Check hole perimeter points are strictly inside outer contour and measure min wall
		const curveGrid = buildSegmentSpatialGrid(points, cellSize);
		holeWallMinMm = curveGrid.queryNearest(hole.cx, hole.cy) - hole.radiusMm;
		for (let k = 0; k < 24; k += 1) {
			const ang = (k / 24) * Math.PI * 2;
			const hx = hole.cx + Math.cos(ang) * hole.radiusMm;
			const hy = hole.cy + Math.sin(ang) * hole.radiusMm;
			if (!pointInPolygon(hx, hy, points)) {
				holeInsideOuter = false;
			}
		}
	}

	const reasons = [];
	if (subpaths.length !== 1) reasons.push(`Expected 1 outer subpath, found ${subpaths.length}`);
	if (!isClosed) reasons.push(`Open seam (closedByZ=${main.closedByZ}, seamGapMm=${main.seamGapMm.toFixed(4)})`);
	if (selfIntersections.length > 0) reasons.push(`Self-intersection detected (${selfIntersections.length})`);
	if (missingComponentCount > 0) reasons.push(`Missing artwork components: ${missingComponentCount}`);
	if (clippedPixelCount > 0) reasons.push(`Clipped artwork pixels: ${clippedPixelCount}`);
	if (allMinMm < expectedBorderMm - toleranceMm - 1e-6) {
		reasons.push(`Inward dent below band: min=${allMinMm.toFixed(4)} mm < ${(expectedBorderMm - toleranceMm).toFixed(3)} mm`);
	}
	if (ordinaryCount > 0 && ordinaryMaxMm > expectedBorderMm + toleranceMm + 1e-6) {
		reasons.push(`Outward bulge above band: max=${ordinaryMaxMm.toFixed(4)} mm > ${(expectedBorderMm + toleranceMm).toFixed(3)} mm`);
	}
	if (hole) {
		if (!holeInsideOuter) reasons.push("Hole is not strictly inside outer contour");
		if (holeEdgeToArtMm < 0.5 - 1e-6) {
			reasons.push(`Hole edge too close to artwork: ${holeEdgeToArtMm.toFixed(4)} mm < 0.500 mm`);
		}
	}
	if (expectedSizeMm !== null && Math.abs(longestDimensionMm - expectedSizeMm) > 0.10 + 1e-6) {
		reasons.push(`Longest dimension ${longestDimensionMm.toFixed(3)} mm differs from ${expectedSizeMm} mm by > 0.10 mm`);
	}

	return {
		ok: reasons.length === 0,
		reasons,
		subpathCount: subpaths.length,
		sampleCount: points.length,
		isClosed,
		seamGapMm: main.seamGapMm,
		selfIntersectionCount: selfIntersections.length,
		selfIntersections,
		boundsMm: { minX, minY, maxX, maxY, widthMm, heightMm },
		longestDimensionMm,
		maxJoinKinkDeg,
		seamKinkDeg,
		sourceComponentCount: source.numComponents,
		missingComponentCount,
		clippedPixelCount,
		clippedExamples,
		allMinMm,
		allMaxMm,
		ordinaryMinMm,
		ordinaryMaxMm,
		ordinaryCount,
		exceptionCount,
		worstInwardErrorMm,
		worstOutwardErrorMm,
		worstInwardPoint,
		worstOutwardPoint,
		reverseMinMm,
		reverseMaxMm,
		reverseWorstPoint,
		holeInsideOuter,
		holeCenterToArtMm,
		holeEdgeToArtMm,
		holeWallMinMm,
	};
}

/**
 * Create a repeatable synthetic asymmetric white-edged fixture with transparent padding,
 * curved shoulders, a broad U-notch concavity, straight base edge, and interior transparent void.
 * Returns both an RGBA buffer (for PNG/removeSolidBackground tests) and binary alpha mask (alpha >= 16).
 */
export function createSyntheticAsymmetricWhiteEdgedFixture(width = 320, height = 240) {
	const rgba = new Uint8ClampedArray(width * height * 4);
	const alpha = new Uint8Array(width * height);
	// Asymmetric transparent padding:
	// left margin ~ 52 px, right margin ~ 24 px, top margin ~ 36 px, bottom margin ~ 18 px
	const left = Math.round(width * 0.1625);
	const right = Math.round(width * 0.925);
	const top = Math.round(height * 0.15);
	const bottom = Math.round(height * 0.925);
	const bodyW = right - left;
	const bodyH = bottom - top;

	// Shape: asymmetric curved bowl/noodle silhouette with:
	// - raised left curved shoulder, lower right shoulder
	// - broad U-notch on right/upper side
	// - flat straight bottom edge
	// - small interior transparent void in center
	const insideSilhouette = (x, y) => {
		if (x < left || x > right || y < top || y > bottom) return false;
		const nx = (x - left) / bodyW; // 0..1
		const ny = (y - top) / bodyH; // 0..1

		// Main lower rounded trapezoid / bowl body with straight flat bottom
		const inBowl =
			ny >= 0.42 &&
			ny <= 1.0 &&
			nx >= 0.08 + 0.08 * Math.pow(Math.max(0, ny - 0.55), 2) &&
			nx <= 0.96 - 0.06 * Math.pow(Math.max(0, ny - 0.55), 2);

		// Left curved dome / shoulder
		const dLeft = Math.hypot((nx - 0.30) / 0.28, (ny - 0.42) / 0.40);
		const inLeftShoulder = dLeft <= 1.0;

		// Right tall asymmetric lobe (creates broad U-notch between nx=0.52 and nx=0.72)
		const dRight = Math.hypot((nx - 0.80) / 0.18, (ny - 0.40) / 0.34);
		const inRightLobe = dRight <= 1.0;

		if (!(inBowl || inLeftShoulder || inRightLobe)) return false;

		// Broad U-notch carved between the two top lobes (width ~ 0.24 * bodyW)
		if (nx > 0.52 && nx < 0.70 && ny < 0.44) {
			const notchCenter = 0.61;
			const notchR = 0.09;
			if (ny < 0.34 || Math.hypot(nx - notchCenter, ny - 0.34) < notchR) {
				return false;
			}
		}

		// Interior transparent hole inside the lower body
		if (Math.hypot((nx - 0.48) / 0.07, (ny - 0.72) / 0.09) < 1.0) {
			return false;
		}

		return true;
	};

	const occupied = new Uint8Array(width * height);
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			if (insideSilhouette(x + 0.5, y + 0.5)) {
				occupied[y * width + x] = 1;
			}
		}
	}

	// Paint opaque white outer border (4 px wide) and orange/warm interior content
	const borderWidthPx = Math.max(3, Math.round(Math.min(width, height) * 0.02));
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			const idx = y * width + x;
			if (!occupied[idx]) continue;
			alpha[idx] = 1;
			let nearEdge = false;
			for (let dy = -borderWidthPx; dy <= borderWidthPx && !nearEdge; dy += 1) {
				for (let dx = -borderWidthPx; dx <= borderWidthPx; dx += 1) {
					const nx = x + dx;
					const ny = y + dy;
					if (nx < 0 || ny < 0 || nx >= width || ny >= height || !occupied[ny * width + nx]) {
						nearEdge = true;
						break;
					}
				}
			}
			const off = idx * 4;
			if (nearEdge) {
				// Pure opaque white edging (must be preserved in tracing & rendering!)
				rgba[off] = 255;
				rgba[off + 1] = 255;
				rgba[off + 2] = 255;
				rgba[off + 3] = 255;
			} else {
				// Orange stroke/fill printed artwork content
				rgba[off] = 244;
				rgba[off + 1] = 122;
				rgba[off + 2] = 40;
				rgba[off + 3] = 255;
			}
		}
	}

	return { width, height, rgba, alpha };
}
