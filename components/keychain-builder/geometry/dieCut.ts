import type { AlphaMask, AlphaSourcePlacement } from "./imageAlpha";
import {
	DIE_CUT_DEFAULT_BORDER_PX,
	normalizeDieCutBorderPx,
	normalizeRotationDeg,
} from "./borderPolicy";

export type Point = { x: number; y: number };
export type ArtBoundsMm = { x: number; y: number; width: number; height: number };
export type FrontPlacementMm = {
	pivotXMm: number;
	pivotYMm: number;
	drawnWidthMm: number;
	drawnHeightMm: number;
	rotation: number;
	flipX: boolean;
};
export type DieCutExceptionZone =
	| { kind: "circle"; reason: "lug-neck"; cx: number; cy: number; radiusMm: number }
	| { kind: "capsule"; reason: "bridge"; x1: number; y1: number; x2: number; y2: number; radiusMm: number }
	| { kind: "box"; reason: "narrow-channel"; minX: number; minY: number; maxX: number; maxY: number };

export type ContourResult = {
	points: Point[];
	areaPx: number;
	bounds: { minX: number; minY: number; maxX: number; maxY: number };
	widthMm: number;
	heightMm: number;
	scale: number;
};

export type DieCutGeometry = ContourResult & {
	hole: { cx: number; cy: number; radiusMm: 2 };
	lugRadiusMm: number;
	outerPath: string;
	path: string;
	artBoundsMm?: ArtBoundsMm;
	imageBoundsMm?: ArtBoundsMm;
	frontPlacementMm?: FrontPlacementMm;
	borderMm?: number;
	exceptionZones?: DieCutExceptionZone[];
	algorithmRevision?: string;
	validation?: {
		ordinaryMinMm: number;
		ordinaryMaxMm: number;
		allMinMm: number;
		holeEdgeToArtMm: number;
		minCrownWallMm: number;
		longestDimensionMm: number;
	};
};

export type DieCutErrorCode =
	| "DISCONNECTED_COMPONENTS"
	| "EMPTY_ARTWORK"
	| "SOURCE_REMOVAL_FAILED"
	| "IMAGE_DECODE_FAILED"
	| "WORKER_TIMEOUT"
	| "WORKER_FAILED"
	| "GENERIC_GEOMETRY_ERROR";

export class DieCutGeometryError extends Error {
	readonly code: DieCutErrorCode;

	constructor(code: DieCutErrorCode, message: string) {
		super(message);
		this.name = "DieCutGeometryError";
		this.code = code;
	}
}

export function getDieCutErrorCode(error: unknown): DieCutErrorCode {
	if (error instanceof DieCutGeometryError) return error.code;
	if (error && typeof error === "object" && "code" in error) {
		const code = (error as { code?: unknown }).code;
		if (
			code === "DISCONNECTED_COMPONENTS" ||
			code === "EMPTY_ARTWORK" ||
			code === "SOURCE_REMOVAL_FAILED" ||
			code === "IMAGE_DECODE_FAILED" ||
			code === "WORKER_TIMEOUT" ||
			code === "WORKER_FAILED" ||
			code === "GENERIC_GEOMETRY_ERROR"
		) {
			return code;
		}
	}
	return "GENERIC_GEOMETRY_ERROR";
}

export const DIE_CUT_ALGORITHM_REVISION = "die-cut-offset-cubic-r4-v2";
export const DIE_CUT_LUG_RADIUS_MM = 4;
export const DIE_CUT_HOLE_RADIUS_MM = 2;
export const DIE_CUT_MIN_HOLE_EDGE_CLEARANCE_MM = 0.5;
export const DIE_CUT_MAX_RESIDUAL_GAP_MM = 1.0;
export const DIE_CUT_CLEARANCE_TOLERANCE_MM = 0.1;

const key = (point: Point) => `${point.x},${point.y}`;
const INF = 1e20;
const MAX_WORKING_CELLS = 960_000;

export function isLatestGeometryRevision(resultRevision: number, currentRevision: number) {
	return (
		Number.isInteger(resultRevision) &&
		resultRevision >= 0 &&
		resultRevision === currentRevision
	);
}

function signedArea(points: Point[]) {
	let area = 0;
	for (let i = 0; i < points.length; i += 1) {
		const a = points[i];
		const b = points[(i + 1) % points.length];
		area += a.x * b.y - b.x * a.y;
	}
	return area / 2;
}

function countComponents(mask: AlphaMask) {
	const seen = new Uint8Array(mask.alpha.length);
	const stack: number[] = [];
	let components = 0;
	for (let index = 0; index < mask.alpha.length; index += 1) {
		if (!mask.alpha[index] || seen[index]) continue;
		components += 1;
		if (components > 1) return components;
		seen[index] = 1;
		stack.push(index);
		while (stack.length) {
			const current = stack.pop();
			if (current === undefined) continue;
			const x = current % mask.width;
			const y = (current - x) / mask.width;
			for (const [nx, ny] of [
				[x - 1, y],
				[x + 1, y],
				[x, y - 1],
				[x, y + 1],
				[x - 1, y - 1],
				[x + 1, y - 1],
				[x - 1, y + 1],
				[x + 1, y + 1],
			]) {
				if (nx < 0 || ny < 0 || nx >= mask.width || ny >= mask.height) continue;
				const next = ny * mask.width + nx;
				if (mask.alpha[next] && !seen[next]) {
					seen[next] = 1;
					stack.push(next);
				}
			}
		}
	}
	return components;
}

/** 1D squared Euclidean distance transform (Felzenszwalb & Huttenlocher), O(n). */
function edt1d(
	f: Float64Array,
	n: number,
	out: Float64Array,
	v: Int32Array,
	z: Float64Array,
) {
	let k = 0;
	v[0] = 0;
	z[0] = -INF;
	z[1] = INF;
	for (let q = 1; q < n; q += 1) {
		let s = 0;
		while (k >= 0) {
			const vk = v[k];
			s = (f[q] + q * q - (f[vk] + vk * vk)) / (2 * q - 2 * vk);
			if (s > z[k]) break;
			k -= 1;
		}
		k += 1;
		v[k] = q;
		z[k] = s;
		z[k + 1] = INF;
	}
	k = 0;
	for (let q = 0; q < n; q += 1) {
		while (z[k + 1] < q) k += 1;
		const d = q - v[k];
		out[q] = d * d + f[v[k]];
	}
}

/** Exact 2D Euclidean distance transform to pixels matching target (0 or 1). */
function computeEdt(grid: Uint8Array, width: number, height: number, target: 0 | 1): Float32Array {
	const size = width * height;
	const work = new Float32Array(size);
	const maxDim = Math.max(width, height);
	const f = new Float64Array(maxDim);
	const out = new Float64Array(maxDim);
	const v = new Int32Array(maxDim);
	const z = new Float64Array(maxDim + 1);

	for (let x = 0; x < width; x += 1) {
		for (let y = 0; y < height; y += 1) {
			f[y] = grid[y * width + x] === target ? 0 : INF;
		}
		edt1d(f, height, out, v, z);
		for (let y = 0; y < height; y += 1) {
			work[y * width + x] = out[y];
		}
	}

	const distances = new Float32Array(size);
	for (let y = 0; y < height; y += 1) {
		const rowOffset = y * width;
		for (let x = 0; x < width; x += 1) {
			f[x] = work[rowOffset + x];
		}
		edt1d(f, width, out, v, z);
		for (let x = 0; x < width; x += 1) {
			distances[rowOffset + x] = Math.sqrt(out[x]);
		}
	}
	return distances;
}

/** Polynomial smooth minimum for outward-only tangent fillets between lug and body. */
function smoothMin(a: number, b: number, k: number): number {
	if (k <= 0) return Math.min(a, b);
	const h = Math.max(k - Math.abs(a - b), 0) / k;
	return Math.min(a, b) - h * h * k * 0.25;
}

/** Fill all enclosed interior 0-regions in a binary grid so interior transparency creates zero cut loops. */
function fillInteriorHoles(grid: Uint8Array, width: number, height: number): void {
	const total = width * height;
	const ext = new Uint8Array(total);
	const queue = new Int32Array(total);
	let head = 0;
	let tail = 0;
	const enqueue = (idx: number) => {
		if (!grid[idx] && !ext[idx]) {
			ext[idx] = 1;
			queue[tail++] = idx;
		}
	};
	for (let x = 0; x < width; x += 1) {
		enqueue(x);
		enqueue((height - 1) * width + x);
	}
	for (let y = 1; y < height - 1; y += 1) {
		enqueue(y * width);
		enqueue(y * width + (width - 1));
	}
	while (head < tail) {
		const idx = queue[head++];
		const x = idx % width;
		const y = (idx - x) / width;
		if (x > 0) enqueue(idx - 1);
		if (x + 1 < width) enqueue(idx + 1);
		if (y > 0) enqueue(idx - width);
		if (y + 1 < height) enqueue(idx + width);
	}
	for (let i = 0; i < total; i += 1) {
		if (!grid[i] && !ext[i]) grid[i] = 1;
	}
}

/** Label 4-connected foreground components (positive-width connectivity; diagonal-only touch is a pinch). */
function labelComponents4(grid: Uint8Array, width: number, height: number) {
	const labels = new Int32Array(width * height);
	const queue = new Int32Array(width * height);
	const boundaries: Array<Array<{ gx: number; gy: number }>> = [];
	let count = 0;

	for (let i = 0; i < grid.length; i += 1) {
		if (!grid[i] || labels[i]) continue;
		count += 1;
		const boundary: Array<{ gx: number; gy: number }> = [];
		let head = 0;
		let tail = 0;
		labels[i] = count;
		queue[tail++] = i;
		while (head < tail) {
			const idx = queue[head++];
			const x = idx % width;
			const y = (idx - x) / width;
			let isEdge = false;
			if (x > 0) {
				if (grid[idx - 1]) {
					if (!labels[idx - 1]) { labels[idx - 1] = count; queue[tail++] = idx - 1; }
				} else isEdge = true;
			} else isEdge = true;
			if (x + 1 < width) {
				if (grid[idx + 1]) {
					if (!labels[idx + 1]) { labels[idx + 1] = count; queue[tail++] = idx + 1; }
				} else isEdge = true;
			} else isEdge = true;
			if (y > 0) {
				if (grid[idx - width]) {
					if (!labels[idx - width]) { labels[idx - width] = count; queue[tail++] = idx - width; }
				} else isEdge = true;
			} else isEdge = true;
			if (y + 1 < height) {
				if (grid[idx + width]) {
					if (!labels[idx + width]) { labels[idx + width] = count; queue[tail++] = idx + width; }
				} else isEdge = true;
			} else isEdge = true;
			if (isEdge) boundary.push({ gx: x, gy: y });
		}
		boundaries.push(boundary);
	}
	return { count, labels, boundaries };
}

function pointToSegmentDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
	const abx = bx - ax;
	const aby = by - ay;
	const lenSq = abx * abx + aby * aby;
	if (lenSq < 1e-18) return Math.hypot(px - ax, py - ay);
	const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
	return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
}

function paintCapsuleOnGrid(
	grid: Uint8Array,
	width: number,
	height: number,
	originXMm: number,
	originYMm: number,
	cellMm: number,
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	radiusMm: number,
) {
	const minGx = Math.max(1, Math.floor((Math.min(x1, x2) - radiusMm - originXMm) / cellMm) - 1);
	const maxGx = Math.min(width - 2, Math.ceil((Math.max(x1, x2) + radiusMm - originXMm) / cellMm) + 1);
	const minGy = Math.max(1, Math.floor((Math.min(y1, y2) - radiusMm - originYMm) / cellMm) - 1);
	const maxGy = Math.min(height - 2, Math.ceil((Math.max(y1, y2) + radiusMm - originYMm) / cellMm) + 1);
	for (let gy = minGy; gy <= maxGy; gy += 1) {
		const py = originYMm + (gy + 0.5) * cellMm;
		const row = gy * width;
		for (let gx = minGx; gx <= maxGx; gx += 1) {
			const px = originXMm + (gx + 0.5) * cellMm;
			if (pointToSegmentDist(px, py, x1, y1, x2, y2) <= radiusMm) {
				grid[row + gx] = 1;
			}
		}
	}
}

/**
 * Resolve Marching Squares zero-isocontour using exact grid-edge keys (zero floating-point seam bugs)
 * and center-value saddle disambiguation. Returns closed loops in physical mm coordinates.
 */
function extractClosedIsocontoursMm(
	field: Float32Array,
	width: number,
	height: number,
	originXMm: number,
	originYMm: number,
	cellMm: number,
): Point[][] {
	const interp = (v1: number, v2: number) => {
		const denom = v2 - v1;
		if (Math.abs(denom) < 1e-9) return 0.5;
		return Math.min(0.999, Math.max(0.001, -v1 / denom));
	};

	type EdgeVertex = { id: string; pt: Point };
	const val = (x: number, y: number) => field[y * width + x];
	const toMmX = (gx: number) => originXMm + (gx + 0.5) * cellMm;
	const toMmY = (gy: number) => originYMm + (gy + 0.5) * cellMm;

	const adjacency = new Map<string, Array<{ from: EdgeVertex; to: EdgeVertex; used: boolean }>>();
	const allEdges: Array<{ from: EdgeVertex; to: EdgeVertex; used: boolean }> = [];

	const addSegment = (a: EdgeVertex, b: EdgeVertex) => {
		const edge = { from: a, to: b, used: false };
		allEdges.push(edge);
		let list = adjacency.get(a.id);
		if (!list) {
			list = [];
			adjacency.set(a.id, list);
		}
		list.push(edge);
	};

	for (let y = 0; y < height - 1; y += 1) {
		for (let x = 0; x < width - 1; x += 1) {
			const v0 = val(x, y);
			const v1 = val(x + 1, y);
			const v2 = val(x + 1, y + 1);
			const v3 = val(x, y + 1);
			const code = (v0 < 0 ? 8 : 0) | (v1 < 0 ? 4 : 0) | (v2 < 0 ? 2 : 0) | (v3 < 0 ? 1 : 0);
			if (code === 0 || code === 15) continue;

			const top = (): EdgeVertex => ({
				id: `H:${x},${y}`,
				pt: { x: toMmX(x + interp(v0, v1)), y: toMmY(y) },
			});
			const right = (): EdgeVertex => ({
				id: `V:${x + 1},${y}`,
				pt: { x: toMmX(x + 1), y: toMmY(y + interp(v1, v2)) },
			});
			const bottom = (): EdgeVertex => ({
				id: `H:${x},${y + 1}`,
				pt: { x: toMmX(x + interp(v3, v2)), y: toMmY(y + 1) },
			});
			const left = (): EdgeVertex => ({
				id: `V:${x},${y}`,
				pt: { x: toMmX(x), y: toMmY(y + interp(v0, v3)) },
			});

			switch (code) {
				case 1: addSegment(left(), bottom()); break;
				case 2: addSegment(bottom(), right()); break;
				case 3: addSegment(left(), right()); break;
				case 4: addSegment(right(), top()); break;
				case 5: {
					const center = (v0 + v1 + v2 + v3) * 0.25;
					if (center < 0) {
						addSegment(left(), top());
						addSegment(right(), bottom());
					} else {
						addSegment(left(), bottom());
						addSegment(right(), top());
					}
					break;
				}
				case 6: addSegment(bottom(), top()); break;
				case 7: addSegment(left(), top()); break;
				case 8: addSegment(top(), left()); break;
				case 9: addSegment(top(), bottom()); break;
				case 10: {
					const center = (v0 + v1 + v2 + v3) * 0.25;
					if (center < 0) {
						addSegment(top(), right());
						addSegment(bottom(), left());
					} else {
						addSegment(top(), left());
						addSegment(bottom(), right());
					}
					break;
				}
				case 11: addSegment(top(), right()); break;
				case 12: addSegment(right(), left()); break;
				case 13: addSegment(right(), bottom()); break;
				case 14: addSegment(bottom(), left()); break;
			}
		}
	}

	const loops: Point[][] = [];
	for (const edge of allEdges) {
		if (edge.used) continue;
		edge.used = true;
		const startId = edge.from.id;
		const pts: Point[] = [edge.from.pt];
		let currentId = edge.to.id;
		let currentPt = edge.to.pt;
		let closed = false;
		let guard = allEdges.length + 2;
		while (guard-- > 0) {
			if (currentId === startId) {
				closed = true;
				break;
			}
			pts.push(currentPt);
			const nextList = adjacency.get(currentId);
			const nextEdge = nextList?.find((candidate) => !candidate.used);
			if (!nextEdge) break;
			nextEdge.used = true;
			currentId = nextEdge.to.id;
			currentPt = nextEdge.to.pt;
		}
		if (!closed) {
			throw new Error("Đường cắt không khép kín tại biên lưới. Hãy thử tăng nhẹ viền cắt hoặc dùng ảnh rõ nét hơn.");
		}
		if (pts.length >= 4) loops.push(pts);
	}
	return loops;
}

type BoundaryPixelRect = {
	px: number;
	py: number;
	x0: number;
	y0: number;
	x1: number;
	y1: number;
	cx: number;
	cy: number;
};

type SourceFootprintIndex = {
	rects: BoundaryPixelRect[];
	componentCenters: Point[];
	queryNearest: (px: number, py: number) => { dist: number; qx: number; qy: number };
};

function buildSourceFootprintIndex(
	boundaryPixels: Array<{ px: number; py: number }>,
	componentSeeds: Array<{ px: number; py: number }>,
	maskOriginXMm: number,
	maskOriginYMm: number,
	mmPerSrcPx: number,
	cellSizeMm: number,
): SourceFootprintIndex {
	const rects: BoundaryPixelRect[] = new Array(boundaryPixels.length);
	const grid = new Map<string, number[]>();
	let minGx = Infinity;
	let minGy = Infinity;
	let maxGx = -Infinity;
	let maxGy = -Infinity;

	for (let i = 0; i < boundaryPixels.length; i += 1) {
		const { px, py } = boundaryPixels[i];
		const x0 = maskOriginXMm + px * mmPerSrcPx;
		const y0 = maskOriginYMm + py * mmPerSrcPx;
		const x1 = maskOriginXMm + (px + 1) * mmPerSrcPx;
		const y1 = maskOriginYMm + (py + 1) * mmPerSrcPx;
		rects[i] = { px, py, x0, y0, x1, y1, cx: (x0 + x1) * 0.5, cy: (y0 + y1) * 0.5 };
		const gx0 = Math.floor(x0 / cellSizeMm);
		const gx1 = Math.floor(x1 / cellSizeMm);
		const gy0 = Math.floor(y0 / cellSizeMm);
		const gy1 = Math.floor(y1 / cellSizeMm);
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

	const componentCenters = componentSeeds.map(({ px, py }) => ({
		x: maskOriginXMm + (px + 0.5) * mmPerSrcPx,
		y: maskOriginYMm + (py + 0.5) * mmPerSrcPx,
	}));

	const queryNearest = (px: number, py: number) => {
		const cgx = Math.floor(px / cellSizeMm);
		const cgy = Math.floor(py / cellSizeMm);
		let bestSq = Infinity;
		let bestQx = px;
		let bestQy = py;
		const maxRing =
			Math.max(
				Math.abs(cgx - minGx),
				Math.abs(cgx - maxGx),
				Math.abs(cgy - minGy),
				Math.abs(cgy - maxGy),
			) + 1;

		for (let ring = 0; ring <= maxRing; ring += 1) {
			if (ring > 0) {
				const ringMin = (ring - 1) * cellSizeMm;
				if (ringMin * ringMin >= bestSq) break;
			}
			const gx0 = cgx - ring;
			const gx1 = cgx + ring;
			const gy0 = cgy - ring;
			const gy1 = cgy + ring;
			for (let gy = gy0; gy <= gy1; gy += 1) {
				for (let gx = gx0; gx <= gx1; gx += 1) {
					if (ring > 0 && gx > gx0 && gx < gx1 && gy > gy0 && gy < gy1) continue;
					const list = grid.get(`${gx},${gy}`);
					if (!list) continue;
					for (let j = 0; j < list.length; j += 1) {
						const r = rects[list[j]];
						const qx = px < r.x0 ? r.x0 : px > r.x1 ? r.x1 : px;
						const qy = py < r.y0 ? r.y0 : py > r.y1 ? r.y1 : py;
						const dx = px - qx;
						const dy = py - qy;
						const dSq = dx * dx + dy * dy;
						if (dSq < bestSq) {
							bestSq = dSq;
							bestQx = qx;
							bestQy = qy;
						}
					}
				}
			}
		}
		return { dist: Math.sqrt(bestSq), qx: bestQx, qy: bestQy };
	};

	return { rects, componentCenters, queryNearest };
}

function isInExceptionZones(pt: Point, zones: DieCutExceptionZone[]): boolean {
	for (let i = 0; i < zones.length; i += 1) {
		const z = zones[i];
		if (z.kind === "circle") {
			if (Math.hypot(pt.x - z.cx, pt.y - z.cy) <= z.radiusMm) return true;
		} else if (z.kind === "capsule") {
			if (pointToSegmentDist(pt.x, pt.y, z.x1, z.y1, z.x2, z.y2) <= z.radiusMm) return true;
		} else if (z.kind === "box") {
			if (pt.x >= z.minX && pt.x <= z.maxX && pt.y >= z.minY && pt.y <= z.maxY) return true;
		}
	}
	return false;
}

function resampleClosedByArcLength(points: Point[], spacingMm: number): Point[] {
	const n = points.length;
	if (n < 4) return points;
	const cumLen = new Float64Array(n + 1);
	for (let i = 0; i < n; i += 1) {
		const a = points[i];
		const b = points[(i + 1) % n];
		cumLen[i + 1] = cumLen[i] + Math.hypot(b.x - a.x, b.y - a.y);
	}
	const totalLen = cumLen[n];
	if (totalLen < 1e-6) return points;
	const targetCount = Math.max(24, Math.round(totalLen / Math.max(0.05, spacingMm)));
	const step = totalLen / targetCount;
	const resampled: Point[] = [];
	let segIdx = 0;
	for (let k = 0; k < targetCount; k += 1) {
		const targetS = k * step;
		while (segIdx + 1 < n && cumLen[segIdx + 1] < targetS) segIdx += 1;
		const segStart = cumLen[segIdx];
		const segLen = Math.max(1e-9, cumLen[segIdx + 1] - segStart);
		const t = Math.min(1, Math.max(0, (targetS - segStart) / segLen));
		const a = points[segIdx];
		const b = points[(segIdx + 1) % n];
		resampled.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
	}
	return resampled;
}

type CubicSegment = { p0: Point; c1: Point; c2: Point; p3: Point };

function evalCubic(seg: CubicSegment, t: number): Point {
	const u = 1 - t;
	const uu = u * u;
	const tt = t * t;
	return {
		x: uu * u * seg.p0.x + 3 * uu * t * seg.c1.x + 3 * u * tt * seg.c2.x + tt * t * seg.p3.x,
		y: uu * u * seg.p0.y + 3 * uu * t * seg.c1.y + 3 * u * tt * seg.c2.y + tt * t * seg.p3.y,
	};
}

/** Build periodic C1/G1 smooth cubic segments with shared unit tangents at every join and at closure. */
function buildPeriodicCubics(knots: Point[]): CubicSegment[] {
	const n = knots.length;
	const tangents: Point[] = new Array(n);
	const isStraightCorner = new Uint8Array(n);

	for (let i = 0; i < n; i += 1) {
		const prev = knots[(i - 1 + n) % n];
		const curr = knots[i];
		const next = knots[(i + 1) % n];
		const v1x = curr.x - prev.x;
		const v1y = curr.y - prev.y;
		const v2x = next.x - curr.x;
		const v2y = next.y - curr.y;
		const l1 = Math.hypot(v1x, v1y);
		const l2 = Math.hypot(v2x, v2y);
		if (l1 < 1e-9 || l2 < 1e-9) {
			tangents[i] = { x: 1, y: 0 };
			continue;
		}
		const u1x = v1x / l1;
		const u1y = v1y / l1;
		const u2x = v2x / l2;
		const u2y = v2y / l2;
		const dot = Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y));
		if (dot > 0.9994) {
			isStraightCorner[i] = 1;
		}
		// Chord-weighted Bessel tangent for smooth arc-length parameterization
		const tx = u1x * l2 + u2x * l1;
		const ty = u1y * l2 + u2y * l1;
		const tl = Math.hypot(tx, ty);
		tangents[i] = tl > 1e-9 ? { x: tx / tl, y: ty / tl } : { x: u2x, y: u2y };
	}

	const segments: CubicSegment[] = new Array(n);
	for (let i = 0; i < n; i += 1) {
		const nextIdx = (i + 1) % n;
		const p0 = knots[i];
		const p3 = knots[nextIdx];
		const chord = Math.hypot(p3.x - p0.x, p3.y - p0.y);
		if (chord < 1e-9) {
			segments[i] = { p0, c1: p0, c2: p3, p3 };
			continue;
		}
		const dx = (p3.x - p0.x) / chord;
		const dy = (p3.y - p0.y) / chord;
		const t0 = tangents[i];
		const t1 = tangents[nextIdx];

		// Preserve exact straight runs when both ends are collinear with the chord
		const align0 = t0.x * dx + t0.y * dy;
		const align1 = t1.x * dx + t1.y * dy;
		if (align0 > 0.9994 && align1 > 0.9994 && (isStraightCorner[i] || isStraightCorner[nextIdx])) {
			segments[i] = {
				p0,
				c1: { x: p0.x + (p3.x - p0.x) / 3, y: p0.y + (p3.y - p0.y) / 3 },
				c2: { x: p3.x - (p3.x - p0.x) / 3, y: p3.y - (p3.y - p0.y) / 3 },
				p3,
			};
			continue;
		}

		// Optimal circular-arc handle factor: 4/3 * tan(theta/4) ≈ (1/3) / cos(theta/4)
		// Damp handle length if tangents turn strongly so cubics never loop or overshoot.
		const cos0 = Math.max(0.35, align0);
		const cos1 = Math.max(0.35, align1);
		const h0 = Math.min(chord * 0.42, (chord / 3) * Math.min(1.06, 2 / (1 + cos0)));
		const h1 = Math.min(chord * 0.42, (chord / 3) * Math.min(1.06, 2 / (1 + cos1)));
		segments[i] = {
			p0,
			c1: { x: p0.x + t0.x * h0, y: p0.y + t0.y * h0 },
			c2: { x: p3.x - t1.x * h1, y: p3.y - t1.y * h1 },
			p3,
		};
	}
	return segments;
}

/** Select curvature-adaptive knots from a dense projected loop, starting at the lowest-curvature bottom point. */
function selectAdaptiveKnots(dense: Point[], maxStraightRunMm = 3.5): number[] {
	const n = dense.length;
	if (n <= 16) return Array.from({ length: n }, (_, i) => i);

	// Rotate start index to a flat/gentle point near the bottom so the seam is never at a tight corner.
	let startIdx = 0;
	let bestScore = Infinity;
	for (let i = 0; i < n; i += 1) {
		const prev = dense[(i - 2 + n) % n];
		const curr = dense[i];
		const next = dense[(i + 2) % n];
		const a1 = Math.atan2(curr.y - prev.y, curr.x - prev.x);
		const a2 = Math.atan2(next.y - curr.y, next.x - curr.x);
		let turn = Math.abs(a2 - a1);
		if (turn > Math.PI) turn = Math.PI * 2 - turn;
		const score = turn * 10 - curr.y * 0.01;
		if (score < bestScore) {
			bestScore = score;
			startIdx = i;
		}
	}

	const indices: number[] = [startIdx];
	let lastIdx = 0;
	let accLen = 0;
	let accTurn = 0;
	let maxDev = 0;

	const at = (offset: number) => dense[(startIdx + offset) % n];

	for (let step = 1; step < n; step += 1) {
		const prev = at(step - 1);
		const curr = at(step);
		const next = at((step + 1) % n);
		const segLen = Math.hypot(curr.x - prev.x, curr.y - prev.y);
		accLen += segLen;

		const v1x = curr.x - prev.x;
		const v1y = curr.y - prev.y;
		const v2x = next.x - curr.x;
		const v2y = next.y - curr.y;
		const l1 = Math.hypot(v1x, v1y);
		const l2 = Math.hypot(v2x, v2y);
		if (l1 > 1e-9 && l2 > 1e-9) {
			const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
			accTurn += Math.acos(dot);
		}

		// Check mid-span chord deviation against straight line from last knot to curr
		if (step - lastIdx >= 2) {
			const mid = at(Math.floor((lastIdx + step) / 2));
			const dev = distanceToLine(mid, at(lastIdx), curr);
			if (dev > maxDev) maxDev = dev;
		}

		const remaining = n - step;
		const shouldEmit =
			remaining >= 2 &&
			(accTurn >= 0.42 || // ~24 deg cumulative turn -> crisp circular arcs
				(maxDev >= 0.04 && accLen >= 0.55) ||
				accLen >= maxStraightRunMm);

		if (shouldEmit) {
			indices.push((startIdx + step) % n);
			lastIdx = step;
			accLen = 0;
			accTurn = 0;
			maxDev = 0;
		}
	}

	return indices;
}

function serializeCubicsMm(segments: CubicSegment[], shiftX: number, shiftY: number): string {
	if (segments.length === 0) return "";
	const fmt = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(3);
	const sx = fmt(segments[0].p0.x - shiftX);
	const sy = fmt(segments[0].p0.y - shiftY);
	const parts: string[] = [`M ${sx} ${sy}`];
	for (let i = 0; i < segments.length; i += 1) {
		const seg = segments[i];
		const isLast = i === segments.length - 1;
		const ex = isLast ? sx : fmt(seg.p3.x - shiftX);
		const ey = isLast ? sy : fmt(seg.p3.y - shiftY);
		parts.push(
			`C ${fmt(seg.c1.x - shiftX)} ${fmt(seg.c1.y - shiftY)} ${fmt(seg.c2.x - shiftX)} ${fmt(seg.c2.y - shiftY)} ${ex} ${ey}`,
		);
	}
	parts.push("Z");
	return parts.join(" ");
}

function pointInPolygon(x: number, y: number, poly: Point[]): boolean {
	let inside = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const xi = poly[i].x;
		const yi = poly[i].y;
		const xj = poly[j].x;
		const yj = poly[j].y;
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
			inside = !inside;
		}
	}
	return inside;
}

function segmentsCross(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
	if (
		Math.max(a1.x, a2.x) < Math.min(b1.x, b2.x) - 1e-9 ||
		Math.max(b1.x, b2.x) < Math.min(a1.x, a2.x) - 1e-9 ||
		Math.max(a1.y, a2.y) < Math.min(b1.y, b2.y) - 1e-9 ||
		Math.max(b1.y, b2.y) < Math.min(a1.y, a2.y) - 1e-9
	) {
		return false;
	}
	const cross = (o: Point, p: Point, q: Point) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
	const d1 = cross(b1, b2, a1);
	const d2 = cross(b1, b2, a2);
	const d3 = cross(a1, a2, b1);
	const d4 = cross(a1, a2, b2);
	return (
		((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) &&
		((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9))
	);
}

function hasSelfIntersection(points: Point[]): boolean {
	const n = points.length;
	if (n < 4) return false;
	const cellSize = 1.0;
	const grid = new Map<string, number[]>();
	for (let i = 0; i < n; i += 1) {
		const a = points[i];
		const b = points[(i + 1) % n];
		const cx0 = Math.floor(Math.min(a.x, b.x) / cellSize);
		const cx1 = Math.floor(Math.max(a.x, b.x) / cellSize);
		const cy0 = Math.floor(Math.min(a.y, b.y) / cellSize);
		const cy1 = Math.floor(Math.max(a.y, b.y) / cellSize);
		for (let cy = cy0; cy <= cy1; cy += 1) {
			for (let cx = cx0; cx <= cx1; cx += 1) {
				const k = `${cx},${cy}`;
				let list = grid.get(k);
				if (!list) { list = []; grid.set(k, list); }
				list.push(i);
			}
		}
	}
	const seen = new Set<string>();
	for (const list of grid.values()) {
		for (let a = 0; a < list.length; a += 1) {
			for (let b = a + 1; b < list.length; b += 1) {
				const i = Math.min(list[a], list[b]);
				const j = Math.max(list[a], list[b]);
				if (j === i + 1 || (i === 0 && j === n - 1)) continue;
				const pk = `${i}:${j}`;
				if (seen.has(pk)) continue;
				seen.add(pk);
				if (segmentsCross(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) {
					return true;
				}
			}
		}
	}
	return false;
}

function boundaryLoops(mask: AlphaMask) {
	const edges = new Map<string, Point[]>();
	const add = (start: Point, end: Point) => {
		const from = key(start);
		const list = edges.get(from) || [];
		list.push(end);
		edges.set(from, list);
	};
	const filled = (x: number, y: number) =>
		x >= 0 && y >= 0 && x < mask.width && y < mask.height && mask.alpha[y * mask.width + x] === 1;
	for (let y = 0; y < mask.height; y += 1) {
		for (let x = 0; x < mask.width; x += 1) {
			if (!filled(x, y)) continue;
			if (!filled(x, y - 1)) add({ x, y }, { x: x + 1, y });
			if (!filled(x + 1, y)) add({ x: x + 1, y }, { x: x + 1, y: y + 1 });
			if (!filled(x, y + 1)) add({ x: x + 1, y: y + 1 }, { x, y: y + 1 });
			if (!filled(x - 1, y)) add({ x, y: y + 1 }, { x, y });
		}
	}
	const loops: Point[][] = [];
	while (edges.size) {
		const startKey = edges.keys().next().value as string;
		const [sx, sy] = startKey.split(",").map(Number);
		const points: Point[] = [{ x: sx, y: sy }];
		let current = points[0];
		let guard = mask.alpha.length * 4 + 4;
		while (guard-- > 0) {
			const from = key(current);
			const choices = edges.get(from);
			if (!choices?.length) break;
			const next = choices.pop();
			if (!next) break;
			if (choices.length === 0) edges.delete(from);
			if (next.x === sx && next.y === sy) break;
			points.push(next);
			current = next;
		}
		if (points.length >= 3 && key(current) !== startKey) loops.push(points);
	}
	return loops;
}

function distanceToLine(point: Point, a: Point, b: Point) {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	if (dx === 0 && dy === 0) return Math.hypot(point.x - a.x, point.y - a.y);
	return Math.abs(dy * point.x - dx * point.y + b.x * a.y - b.y * a.x) / Math.hypot(dx, dy);
}

function simplifyOpen(points: Point[], tolerance: number): Point[] {
	if (points.length <= 2) return points;
	let farthest = 0;
	let index = 0;
	for (let i = 1; i < points.length - 1; i += 1) {
		const distance = distanceToLine(points[i], points[0], points[points.length - 1]);
		if (distance > farthest) {
			farthest = distance;
			index = i;
		}
	}
	if (farthest <= tolerance) return [points[0], points[points.length - 1]];
	return [
		...simplifyOpen(points.slice(0, index + 1), tolerance).slice(0, -1),
		...simplifyOpen(points.slice(index), tolerance),
	];
}

export function simplifyClosed(points: Point[], tolerance = 1.5): Point[] {
	if (points.length < 4) return points;
	let farthestIndex = 1;
	let farthestDistance = 0;
	for (let i = 1; i < points.length; i += 1) {
		const distance = Math.hypot(points[i].x - points[0].x, points[i].y - points[0].y);
		if (distance > farthestDistance) {
			farthestDistance = distance;
			farthestIndex = i;
		}
	}
	const first = simplifyOpen(points.slice(0, farthestIndex + 1), tolerance);
	const second = simplifyOpen([...points.slice(farthestIndex), points[0]], tolerance);
	return [...first.slice(0, -1), ...second.slice(0, -1)];
}

export function traceDieCut(mask: AlphaMask, sizeCm: number, tolerancePx = 1.5): ContourResult {
	if (
		!Number.isInteger(mask.width) ||
		!Number.isInteger(mask.height) ||
		mask.width < 1 ||
		mask.height < 1 ||
		mask.alpha.length !== mask.width * mask.height
	)
		throw new Error("Alpha mask không hợp lệ");
	if (
		!Number.isInteger(sizeCm) ||
		sizeCm < 3 ||
		sizeCm > 10 ||
		!Number.isFinite(tolerancePx) ||
		tolerancePx < 0
	)
		throw new Error("Kích thước đường viền không hợp lệ");
	const componentCount = countComponents(mask);
	if (componentCount === 0)
		throw new DieCutGeometryError("EMPTY_ARTWORK", "Ảnh rỗng (không có vùng hình hiển thị); hãy chọn ảnh rõ nét hơn.");
	if (componentCount > 1)
		throw new DieCutGeometryError("DISCONNECTED_COMPONENTS", "Ảnh có nhiều mảnh rời; hãy chọn ảnh liền khối hoặc chuyển sang khung cố định.");
	const loops = boundaryLoops(mask).sort(
		(a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)),
	);
	if (!loops.length) throw new Error("Không tạo được đường viền ảnh");
	let points = simplifyClosed(loops[0], tolerancePx);
	if (points.length < 3) throw new Error("Đường viền ảnh quá nhỏ");
	const areaPx = Math.abs(signedArea(points));
	if (!Number.isFinite(areaPx) || areaPx <= 1) throw new Error("Diện tích đường viền không hợp lệ");
	const xs = points.map((point) => point.x);
	const ys = points.map((point) => point.y);
	const bounds = {
		minX: Math.min(...xs),
		minY: Math.min(...ys),
		maxX: Math.max(...xs),
		maxY: Math.max(...ys),
	};
	const widthPx = bounds.maxX - bounds.minX;
	const heightPx = bounds.maxY - bounds.minY;
	if (widthPx <= 0 || heightPx <= 0) throw new Error("Đường viền vượt ngoài kích thước cho phép");
	const scale = (sizeCm * 10) / Math.max(widthPx, heightPx);
	points = points.map(({ x, y }) => ({
		x: (x - bounds.minX) * scale,
		y: (y - bounds.minY) * scale,
	}));
	return { points, areaPx, bounds, widthMm: widthPx * scale, heightMm: heightPx * scale, scale };
}

export type CreateDieCutOptions = {
	sourcePlacement?: AlphaSourcePlacement;
	/** Test-only hook to force rejection path validation without shipping an unchecked fallback. */
	forceInvalidPerturbationMm?: number;
};

/**
 * Build a verified, smooth, single-piece millimeter die-cut contour:
 * 1) Uniform pixel-edge-to-mm placement with exact Euclidean distance offset,
 * 2) Localized rounded bridging for residual gaps <= 1.0 mm and narrow-channel opening <= 1.0 mm,
 * 3) Integrated Ø8 mm draft lug (r=4 mm), Ø4 mm hole (>= 0.50 mm clearance to art, nominal 2 mm wall),
 *    and outward-only smooth-min tangent neck,
 * 4) Unambiguous Marching Squares + exact pixel-footprint projection + periodic smooth cubic Bezier fit
 *    with local error-bounded subdivision,
 * 5) Iterative artwork scale convergence to sizeCm * 10 mm (±0.10 mm) without post-scaling border or lug,
 * 6) Independent serialized-path validation gate inside the solver.
 */
export function createDieCutGeometry(
	mask: AlphaMask,
	sizeCm: number,
	tolerancePx = 1.5,
	paddingPx = DIE_CUT_DEFAULT_BORDER_PX,
	options: CreateDieCutOptions = {},
): DieCutGeometry {
	if (
		!Number.isInteger(mask.width) ||
		!Number.isInteger(mask.height) ||
		mask.width < 1 ||
		mask.height < 1 ||
		mask.alpha.length !== mask.width * mask.height
	) {
		throw new Error("Alpha mask không hợp lệ.");
	}
	if (
		!Number.isInteger(sizeCm) ||
		sizeCm < 3 ||
		sizeCm > 10 ||
		!Number.isFinite(tolerancePx) ||
		tolerancePx < 0 ||
		!Number.isFinite(paddingPx) ||
		paddingPx < 0 ||
		paddingPx > 80
	) {
		throw new Error("Kích thước đường viền không hợp lệ.");
	}

	// 1. Scan tight bounds, boundary pixels, and 8-connected components of source alpha once.
	let minX = mask.width;
	let maxX = -1;
	let minY = mask.height;
	let maxY = -1;
	const boundaryPixels: Array<{ px: number; py: number }> = [];
	const seenComp = new Uint8Array(mask.alpha.length);
	const componentSeeds: Array<{ px: number; py: number }> = [];
	const stack: number[] = [];

	for (let y = 0; y < mask.height; y += 1) {
		const row = y * mask.width;
		for (let x = 0; x < mask.width; x += 1) {
			const idx = row + x;
			if (!mask.alpha[idx]) continue;
			if (x < minX) minX = x;
			if (x > maxX) maxX = x;
			if (y < minY) minY = y;
			if (y > maxY) maxY = y;

			const isEdge =
				x === 0 ||
				x === mask.width - 1 ||
				y === 0 ||
				y === mask.height - 1 ||
				!mask.alpha[idx - 1] ||
				!mask.alpha[idx + 1] ||
				!mask.alpha[idx - mask.width] ||
				!mask.alpha[idx + mask.width];
			if (isEdge) boundaryPixels.push({ px: x, py: y });

			if (!seenComp[idx]) {
				seenComp[idx] = 1;
				componentSeeds.push({ px: x, py: y });
				stack.push(idx);
				while (stack.length) {
					const cur = stack.pop();
					if (cur === undefined) continue;
					const cx = cur % mask.width;
					const cy = (cur - cx) / mask.width;
					for (let dy = -1; dy <= 1; dy += 1) {
						for (let dx = -1; dx <= 1; dx += 1) {
							if (dx === 0 && dy === 0) continue;
							const nx = cx + dx;
							const ny = cy + dy;
							if (nx < 0 || ny < 0 || nx >= mask.width || ny >= mask.height) continue;
							const nIdx = ny * mask.width + nx;
							if (mask.alpha[nIdx] && !seenComp[nIdx]) {
								seenComp[nIdx] = 1;
								stack.push(nIdx);
							}
						}
					}
				}
			}
		}
	}

	if (maxX < minX || maxY < minY) {
		throw new DieCutGeometryError(
			"EMPTY_ARTWORK",
			"Ảnh rỗng (không có vùng hình hiển thị). Hãy chọn ảnh PNG rõ nét hoặc chuyển sang khung có sẵn.",
		);
	}

	const sourceWidth = maxX - minX + 1;
	const sourceHeight = maxY - minY + 1;
	const sizeMm = sizeCm * 10;
	const effectiveBorderPx = normalizeDieCutBorderPx(paddingPx, sizeCm);
	const borderMm = effectiveBorderPx / 10;
	const earRadiusMm = DIE_CUT_LUG_RADIUS_MM; // 4.0 mm -> nominal Ø8 mm draft lug
	const holeRadiusMm = DIE_CUT_HOLE_RADIUS_MM; // 2.0 mm -> Ø4 mm hole
	const filletKMm = 1.6; // Compact outward-only tangent neck blend

	// Initial analytical estimate of uniform artwork scale (mm per source pixel)
	const estExtraW = borderMm * 2;
	const estExtraH = borderMm * 2 + Math.max(5.5, earRadiusMm * 1.45);
	if (sizeMm <= estExtraW + 2 || sizeMm <= estExtraH + 2) {
		throw new Error(
			"Viền cắt quá lớn so với kích thước đã chọn. Hãy giảm viền cắt, tăng cỡ móc khóa hoặc chuyển sang khung có sẵn.",
		);
	}
	let artScaleMmPerSrcPx = Math.min(
		(sizeMm - estExtraW) / sourceWidth,
		(sizeMm - estExtraH) / sourceHeight,
	);

	// Bounded scale convergence loop (max 4 passes; typically converges in 2 passes).
	for (let iter = 0; iter < 4; iter += 1) {
		const artWidthMm = sourceWidth * artScaleMmPerSrcPx;
		const artHeightMm = sourceHeight * artScaleMmPerSrcPx;
		if (artWidthMm < 1.5 || artHeightMm < 1.5) {
			throw new Error(
				"Vùng ảnh quá nhỏ sau khi chừa viền và tai treo. Hãy giảm viền cắt, chọn cỡ lớn hơn hoặc dùng khung có sẵn.",
			);
		}

		// Working grid extent in mm: pad generously for border, lug crown, and marching squares margin.
		const sidePadMm = borderMm + 3.0;
		const bottomPadMm = borderMm + 3.0;
		const topPadMm = borderMm + earRadiusMm * 2 + 4.5;
		const gridWidthMm = artWidthMm + sidePadMm * 2;
		const gridHeightMm = artHeightMm + topPadMm + bottomPadMm;

		// Choose bounded working resolution (8..10 samples/mm, capped at MAX_WORKING_CELLS for <25 MB RAM).
		const preferredPpm = sizeCm <= 6 ? 10 : 8;
		const maxPpmByCells = Math.sqrt(MAX_WORKING_CELLS / Math.max(1, gridWidthMm * gridHeightMm));
		const ppm = Math.max(5.5, Math.min(preferredPpm, maxPpmByCells));
		const cellMm = 1 / ppm;
		const gw = Math.max(16, Math.ceil(gridWidthMm * ppm));
		const gh = Math.max(16, Math.ceil(gridHeightMm * ppm));

		const originXMm = 0;
		const originYMm = 0;
		const artX0Mm = sidePadMm;
		const artY0Mm = topPadMm;
		const maskOriginXMm = artX0Mm - minX * artScaleMmPerSrcPx;
		const maskOriginYMm = artY0Mm - minY * artScaleMmPerSrcPx;

		// Build exact source pixel-footprint spatial index for exact distance & projection queries.
		const footprintIndex = buildSourceFootprintIndex(
			boundaryPixels,
			componentSeeds,
			maskOriginXMm,
			maskOriginYMm,
			artScaleMmPerSrcPx,
			Math.max(0.6, Math.min(3.5, borderMm * 0.55)),
		);

		// Rasterize oriented source mask onto working grid conservatively (preserving thin 1px strokes).
		const artGrid = new Uint8Array(gw * gh);
		const gxMin = Math.max(1, Math.floor((artX0Mm - originXMm) / cellMm) - 1);
		const gxMax = Math.min(gw - 2, Math.ceil((artX0Mm + artWidthMm - originXMm) / cellMm) + 1);
		const gyMin = Math.max(1, Math.floor((artY0Mm - originYMm) / cellMm) - 1);
		const gyMax = Math.min(gh - 2, Math.ceil((artY0Mm + artHeightMm - originYMm) / cellMm) + 1);

		for (let gy = gyMin; gy <= gyMax; gy += 1) {
			const pyMm = originYMm + (gy + 0.5) * cellMm;
			const sy = Math.floor((pyMm - maskOriginYMm) / artScaleMmPerSrcPx);
			if (sy < minY || sy > maxY) continue;
			const srcRow = sy * mask.width;
			const dstRow = gy * gw;
			for (let gx = gxMin; gx <= gxMax; gx += 1) {
				const pxMm = originXMm + (gx + 0.5) * cellMm;
				const sx = Math.floor((pxMm - maskOriginXMm) / artScaleMmPerSrcPx);
				if (sx >= minX && sx <= maxX && mask.alpha[srcRow + sx]) {
					artGrid[dstRow + gx] = 1;
				}
			}
		}
		// Guarantee every source boundary pixel marks at least its closest working grid cell (thin-stroke protection).
		for (let i = 0; i < boundaryPixels.length; i += 1) {
			const { px, py } = boundaryPixels[i];
			const cxMm = maskOriginXMm + (px + 0.5) * artScaleMmPerSrcPx;
			const cyMm = maskOriginYMm + (py + 0.5) * artScaleMmPerSrcPx;
			const gx = Math.max(1, Math.min(gw - 2, Math.floor((cxMm - originXMm) / cellMm)));
			const gy = Math.max(1, Math.min(gh - 2, Math.floor((cyMm - originYMm) / cellMm)));
			artGrid[gy * gw + gx] = 1;
		}

		// Compute exact Euclidean offset of all components together (pixel-edge adjusted by 0.5*cellMm).
		const artDistCells = computeEdt(artGrid, gw, gh, 1);
		const offsetMask = new Uint8Array(gw * gh);
		const offsetThresholdCells = borderMm * ppm + 0.5;
		for (let i = 0; i < offsetMask.length; i += 1) {
			if (artDistCells[i] <= offsetThresholdCells) offsetMask[i] = 1;
		}

		// Enclosed interior transparency creates zero cut loops.
		fillInteriorHoles(offsetMask, gw, gh);

		const exceptionZones: DieCutExceptionZone[] = [];

		// Task 3.2: Localized rounded bridging for residual gaps <= 1.0 mm between disconnected offset pieces.
		let compInfo = labelComponents4(offsetMask, gw, gh);
		let bridgeAttempts = 0;
		while (compInfo.count > 1 && bridgeAttempts < 24) {
			bridgeAttempts += 1;
			let bestDistSq = Infinity;
			let bestA: { gx: number; gy: number } | null = null;
			let bestB: { gx: number; gy: number } | null = null;
			const maxGapPx = (DIE_CUT_MAX_RESIDUAL_GAP_MM + cellMm * 1.2) * ppm;
			const maxGapPxSq = maxGapPx * maxGapPx;

			// Subsample huge boundaries conservatively while checking exact min pair
			for (let cA = 0; cA < compInfo.boundaries.length; cA += 1) {
				const bA = compInfo.boundaries[cA];
				const stepA = bA.length > 600 ? Math.ceil(bA.length / 600) : 1;
				for (let cB = cA + 1; cB < compInfo.boundaries.length; cB += 1) {
					const bB = compInfo.boundaries[cB];
					const stepB = bB.length > 600 ? Math.ceil(bB.length / 600) : 1;
					for (let i = 0; i < bA.length; i += stepA) {
						const pA = bA[i];
						for (let j = 0; j < bB.length; j += stepB) {
							const pB = bB[j];
							const dx = pA.gx - pB.gx;
							const dy = pA.gy - pB.gy;
							const dSq = dx * dx + dy * dy;
							if (dSq < bestDistSq) {
								bestDistSq = dSq;
								bestA = pA;
								bestB = pB;
							}
						}
					}
				}
			}

			if (!bestA || !bestB || bestDistSq > maxGapPxSq) {
				break;
			}
			// Measure exact edge-to-edge residual gap (subtracting 1 cell for pixel-center spacing)
			const exactGapMm = Math.max(0, (Math.sqrt(bestDistSq) - 1.0) * cellMm);
			if (exactGapMm > DIE_CUT_MAX_RESIDUAL_GAP_MM + 0.05) {
				break;
			}

			const x1 = originXMm + (bestA.gx + 0.5) * cellMm;
			const y1 = originYMm + (bestA.gy + 0.5) * cellMm;
			const x2 = originXMm + (bestB.gx + 0.5) * cellMm;
			const y2 = originYMm + (bestB.gy + 0.5) * cellMm;
			const bridgeRadiusMm = Math.max(0.75, Math.min(borderMm, 1.25));
			paintCapsuleOnGrid(offsetMask, gw, gh, originXMm, originYMm, cellMm, x1, y1, x2, y2, bridgeRadiusMm);
			fillInteriorHoles(offsetMask, gw, gh);
			exceptionZones.push({
				kind: "capsule",
				reason: "bridge",
				x1,
				y1,
				x2,
				y2,
				radiusMm: bridgeRadiusMm + 0.55,
			});
			compInfo = labelComponents4(offsetMask, gw, gh);
		}

		if (compInfo.count !== 1) {
			throw new DieCutGeometryError(
				"DISCONNECTED_COMPONENTS",
				"Ảnh có nhiều mảnh rời nên không tạo được 1 đường cắt liền khối. Hãy chọn ảnh liền khối hoặc chuyển sang khung có sẵn.",
			);
		}

		// Task 3.2: Detect & fill ONLY narrow channels <= 1.0 mm (morphological opening of exterior by R=0.50 mm).
		// Preserves 100% of broad U-notches, straight edges, and convex curves untouched!
		const channelRadiusMm = DIE_CUT_MAX_RESIDUAL_GAP_MM * 0.5;
		let bodyOutEdtCells = computeEdt(offsetMask, gw, gh, 1);
		const openCenters = new Uint8Array(gw * gh);
		const chRadCells = channelRadiusMm * ppm;
		for (let i = 0; i < openCenters.length; i += 1) {
			if (!offsetMask[i] && bodyOutEdtCells[i] >= chRadCells) openCenters[i] = 1;
		}
		const distToOpenCenters = computeEdt(openCenters, gw, gh, 1);
		const narrowPixels: Array<{ gx: number; gy: number }> = [];
		const narrowMask = new Uint8Array(gw * gh);
		for (let gy = 1; gy < gh - 1; gy += 1) {
			const row = gy * gw;
			for (let gx = 1; gx < gw - 1; gx += 1) {
				const idx = row + gx;
				if (!offsetMask[idx] && distToOpenCenters[idx] > chRadCells + 0.35) {
					offsetMask[idx] = 1;
					narrowMask[idx] = 1;
					narrowPixels.push({ gx, gy });
				}
			}
		}
		if (narrowPixels.length > 0) {
			fillInteriorHoles(offsetMask, gw, gh);
			// Record tight exception boxes for each connected narrow-channel patch
			const narrowComps = labelComponents4(narrowMask, gw, gh);
			for (const patch of narrowComps.boundaries) {
				let pMinX = Infinity;
				let pMinY = Infinity;
				let pMaxX = -Infinity;
				let pMaxY = -Infinity;
				for (const p of patch) {
					const mx = originXMm + (p.gx + 0.5) * cellMm;
					const my = originYMm + (p.gy + 0.5) * cellMm;
					if (mx < pMinX) pMinX = mx;
					if (mx > pMaxX) pMaxX = mx;
					if (my < pMinY) pMinY = my;
					if (my > pMaxY) pMaxY = my;
				}
				const pad = 0.55;
				exceptionZones.push({
					kind: "box",
					reason: "narrow-channel",
					minX: pMinX - pad,
					minY: pMinY - pad,
					maxX: pMaxX + pad,
					maxY: pMaxY + pad,
				});
			}
			// Recompute outside EDT only when narrow channels were actually filled
			bodyOutEdtCells = computeEdt(offsetMask, gw, gh, 1);
			// Verify still 1 positive-width component after narrow-channel filling
			if (labelComponents4(offsetMask, gw, gh).count !== 1) {
				throw new DieCutGeometryError(
					"DISCONNECTED_COMPONENTS",
					"Không thể nối đường cắt thành một khối liền mạch. Hãy chọn ảnh liền khối hoặc chuyển sang khung có sẵn.",
				);
			}
		}

		// Build exact signed distance field (mm) reusing bodyOutEdtCells (avoids redundant EDT pass!).
		const bodyInEdtCells = computeEdt(offsetMask, gw, gh, 0);
		const bodySdfMm = new Float32Array(gw * gh);
		for (let i = 0; i < bodySdfMm.length; i += 1) {
			bodySdfMm[i] = offsetMask[i]
				? -(bodyInEdtCells[i] - 0.5) * cellMm
				: (bodyOutEdtCells[i] - 0.5) * cellMm;
		}

		// Task 3.3: Place nominal Ø8 mm draft lug (r=4.0 mm) & Ø4 mm hole (r=2.0 mm) over oriented top center.
		const targetCenterXMm = artX0Mm + artWidthMm * 0.5;
		const minHoleCenterClearanceMm = holeRadiusMm + DIE_CUT_MIN_HOLE_EDGE_CLEARANCE_MM + 0.08; // 2.58 mm safety target

		const findTopSurfaceAtX = (xMm: number): number | null => {
			const gxCenter = Math.round((xMm - originXMm) / cellMm - 0.5);
			const halfSpan = Math.max(1, Math.round(1.6 * ppm));
			for (let gy = 1; gy < gh - 1; gy += 1) {
				const row = gy * gw;
				for (let gx = Math.max(1, gxCenter - halfSpan); gx <= Math.min(gw - 2, gxCenter + halfSpan); gx += 1) {
					if (offsetMask[row + gx]) {
						return originYMm + (gy + 0.5) * cellMm;
					}
				}
			}
			return null;
		};

		// Choose lug X near top center that attaches cleanly without floating
		const candidateXs: number[] = [targetCenterXMm];
		const maxShift = Math.min(artWidthMm * 0.35, 10);
		for (let delta = 1.0; delta <= maxShift; delta += 1.0) {
			candidateXs.push(targetCenterXMm - delta, targetCenterXMm + delta);
		}

		let holeCxMm = targetCenterXMm;
		let holeCyMm = artY0Mm - 3.0;
		let foundLug = false;
		const bodyOutEdtMm = bodyOutEdtCells;

		for (const candX of candidateXs) {
			const topY = findTopSurfaceAtX(candX);
			if (topY === null) continue;
			// Start lug overlapping body offset so neck is solid, then lift only as needed for >= 0.58 mm hole-to-art clearance.
			let cy = topY - 1.25;
			// Ensure hole clears all protected artwork by >= 2.58 mm
			let safetyGuard = 0;
			while (footprintIndex.queryNearest(candX, cy).dist < minHoleCenterClearanceMm && safetyGuard < 80) {
				cy -= 0.15;
				safetyGuard += 1;
			}
			// Check that the 4.0 mm lug still positively overlaps the body offset (no floating ear!)
			const cgx = Math.max(1, Math.min(gw - 2, Math.round((candX - originXMm) / cellMm - 0.5)));
			const cgy = Math.max(1, Math.min(gh - 2, Math.round((cy - originYMm) / cellMm - 0.5)));
			const distToBodyMm = bodyOutEdtMm[cgy * gw + cgx] * cellMm;
			const artClearanceMm = footprintIndex.queryNearest(candX, cy).dist;
			if (cy >= earRadiusMm + 1.0 && distToBodyMm <= earRadiusMm - 0.65 && artClearanceMm >= minHoleCenterClearanceMm) {
				holeCxMm = candX;
				holeCyMm = cy;
				foundLug = true;
				break;
			}
		}

		if (!foundLug) {
			throw new Error(
				"Không đủ khoảng trống an toàn cho tai treo Ø8 mm và lỗ Ø4 mm ở cạnh trên. Hãy tăng kích thước móc khóa, điều chỉnh viền cắt hoặc chọn khung có sẵn.",
			);
		}

		// Record the exact lug+neck construction exception zone BEFORE contour extraction & fitting.
		exceptionZones.push({
			kind: "circle",
			reason: "lug-neck",
			cx: holeCxMm,
			cy: holeCyMm,
			radiusMm: earRadiusMm + filletKMm + 0.45,
		});

		// Union body offset SDF and Ø8 mm lug SDF with outward-only smoothMin tangent neck.
		const combinedSdf = new Float32Array(gw * gh);
		for (let gy = 0; gy < gh; gy += 1) {
			const py = originYMm + (gy + 0.5) * cellMm;
			const dy = py - holeCyMm;
			const row = gy * gw;
			for (let gx = 0; gx < gw; gx += 1) {
				const px = originXMm + (gx + 0.5) * cellMm;
				const dx = px - holeCxMm;
				const earSdf = Math.hypot(dx, dy) - earRadiusMm;
				combinedSdf[row + gx] = smoothMin(bodySdfMm[row + gx], earSdf, filletKMm);
			}
		}

		// Extract exact closed Marching Squares contours.
		const rawLoops = extractClosedIsocontoursMm(combinedSdf, gw, gh, originXMm, originYMm, cellMm);
		if (rawLoops.length === 0) {
			throw new Error("Không tạo được đường viền cắt hợp lệ. Hãy thử lại hoặc chọn khung có sẵn.");
		}
		rawLoops.sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)));
		const primaryLoop = rawLoops[0];
		// Reject if any secondary loop lies OUTSIDE the primary loop (disconnected external island)
		for (let li = 1; li < rawLoops.length; li += 1) {
			if (!pointInPolygon(rawLoops[li][0].x, rawLoops[li][0].y, primaryLoop)) {
				throw new Error(
					"Đường cắt sinh ra nhiều vòng ngoài rời nhau. Hãy tăng viền cắt, chọn ảnh liền khối hoặc dùng khung có sẵn.",
				);
			}
		}

		// Ensure consistent CW orientation in screen/SVG coordinates (positive signed area)
		const orientedLoop = signedArea(primaryLoop) < 0 ? [...primaryLoop].reverse() : primaryLoop;

		// Dense uniform arc-length resample (~0.16 mm)
		const dense = resampleClosedByArcLength(orientedLoop, 0.16);

		// Exact projection onto placed source pixel footprints (ordinary spans) and exact 4 mm lug crown!
		// Even inside exception zones, NEVER allow any point to sit closer than borderMm to protected artwork.
		const projected: Point[] = dense.map((pt) => {
			const hit = footprintIndex.queryNearest(pt.x, pt.y);
			const inExc = isInExceptionZones(pt, exceptionZones);
			if (!inExc) {
				if (hit.dist > 1e-6) {
					const ux = (pt.x - hit.qx) / hit.dist;
					const uy = (pt.y - hit.qy) / hit.dist;
					return { x: hit.qx + ux * borderMm, y: hit.qy + uy * borderMm };
				}
				return pt;
			}
			// On the exposed upper lug crown (above neck), project onto exact 4.0 mm radius circle
			const dEar = Math.hypot(pt.x - holeCxMm, pt.y - holeCyMm);
			const gx = Math.max(0, Math.min(gw - 1, Math.round((pt.x - originXMm) / cellMm - 0.5)));
			const gy = Math.max(0, Math.min(gh - 1, Math.round((pt.y - originYMm) / cellMm - 0.5)));
			let target = pt;
			if (pt.y <= holeCyMm + 0.5 && bodySdfMm[gy * gw + gx] >= filletKMm * 0.9 && dEar > 1e-6) {
				target = {
					x: holeCxMm + ((pt.x - holeCxMm) / dEar) * earRadiusMm,
					y: holeCyMm + ((pt.y - holeCyMm) / dEar) * earRadiusMm,
				};
			}
			// Enforce lower clearance bound everywhere (exception zones waive ONLY upper bound!)
			const targetHit = footprintIndex.queryNearest(target.x, target.y);
			if (targetHit.dist < borderMm && targetHit.dist > 1e-6) {
				const ux = (target.x - targetHit.qx) / targetHit.dist;
				const uy = (target.y - targetHit.qy) / targetHit.dist;
				return { x: targetHit.qx + ux * borderMm, y: targetHit.qy + uy * borderMm };
			}
			return target;
		});

		// Band-clamped gentle fairing (removes sub-pixel diagonal micro-jitter while strictly staying inside ±0.035 mm!)
		let faired = projected;
		for (let pass = 0; pass < 3; pass += 1) {
			const next: Point[] = new Array(faired.length);
			for (let i = 0; i < faired.length; i += 1) {
				const prev = faired[(i - 1 + faired.length) % faired.length];
				const curr = faired[i];
				const after = faired[(i + 1) % faired.length];
				const candidate = {
					x: curr.x + 0.35 * ((prev.x + after.x) * 0.5 - curr.x),
					y: curr.y + 0.35 * ((prev.y + after.y) * 0.5 - curr.y),
				};
				const inExc = isInExceptionZones(curr, exceptionZones);
				if (!inExc) {
					const hit = footprintIndex.queryNearest(candidate.x, candidate.y);
					if (Math.abs(hit.dist - borderMm) <= 0.035) {
						next[i] = candidate;
					} else if (hit.dist > 1e-6) {
						const clampedDist = Math.min(borderMm + 0.035, Math.max(borderMm - 0.035, hit.dist));
						next[i] = {
							x: hit.qx + ((candidate.x - hit.qx) / hit.dist) * clampedDist,
							y: hit.qy + ((candidate.y - hit.qy) / hit.dist) * clampedDist,
						};
					} else {
						next[i] = curr;
					}
				} else {
					// Preserve exact 4 mm upper crown radius; allow smooth fairing on neck/bridge transitions without moving inward
					const dEar = Math.hypot(curr.x - holeCxMm, curr.y - holeCyMm);
					if (curr.y <= holeCyMm + 0.3 && Math.abs(dEar - earRadiusMm) <= 0.05) {
						next[i] = curr;
					} else {
						const hit = footprintIndex.queryNearest(candidate.x, candidate.y);
						next[i] = hit.dist >= borderMm - 0.02 ? candidate : curr;
					}
				}
			}
			faired = next;
		}

		// Curvature-adaptive knot selection + periodic cubic Bezier fit with local error-bounded subdivision
		let knotIndices = selectAdaptiveKnots(faired, 3.2);
		let cubics = buildPeriodicCubics(knotIndices.map((idx) => faired[idx]));

		// Local refinement: subdivide any cubic segment that leaves the tight ±0.065 mm allowance
		const tightTolMm = 0.065;
		const denseN = faired.length;
		for (let refine = 0; refine < 4; refine += 1) {
			const nextIndices: number[] = [];
			let subdivided = false;
			for (let s = 0; s < knotIndices.length; s += 1) {
				const i0 = knotIndices[s];
				const i1 = knotIndices[(s + 1) % knotIndices.length];
				nextIndices.push(i0);
				const spanSteps = (i1 - i0 + denseN) % denseN;
				if (spanSteps <= 1) continue;

				const seg = cubics[s];
				let needsSplit = false;
				for (const t of [0.2, 0.4, 0.5, 0.6, 0.8]) {
					const pt = evalCubic(seg, t);
					const hit = footprintIndex.queryNearest(pt.x, pt.y);
					const inExc = isInExceptionZones(pt, exceptionZones);
					if (hit.dist < borderMm - tightTolMm) {
						needsSplit = true;
						break;
					}
					if (!inExc && hit.dist > borderMm + tightTolMm) {
						needsSplit = true;
						break;
					}
					if (inExc) {
						// Check curve stays faithful to dense neck/crown/bridge target
						const refIdx = (i0 + Math.round(spanSteps * t)) % denseN;
						const refPt = faired[refIdx];
						if (Math.hypot(pt.x - refPt.x, pt.y - refPt.y) > 0.07) {
							needsSplit = true;
							break;
						}
					}
				}
				if (needsSplit) {
					nextIndices.push((i0 + Math.floor(spanSteps / 2)) % denseN);
					subdivided = true;
				}
			}
			if (!subdivided) break;
			knotIndices = nextIndices;
			cubics = buildPeriodicCubics(knotIndices.map((idx) => faired[idx]));
		}

		// Optional test-only perturbation on an ordinary span to verify the final validation gate rejects unsafe curves
		if (options.forceInvalidPerturbationMm && cubics.length > 0) {
			const seg =
				cubics.find(
					(candidate) =>
						!isInExceptionZones(candidate.p0, exceptionZones) &&
						!isInExceptionZones(candidate.p3, exceptionZones),
				) ?? cubics[0];
			const mid = evalCubic(seg, 0.5);
			const hit = footprintIndex.queryNearest(mid.x, mid.y);
			if (hit.dist > 1e-6) {
				const dx = (hit.qx - mid.x) / hit.dist;
				const dy = (hit.qy - mid.y) / hit.dist;
				seg.c1 = { x: seg.c1.x + dx * options.forceInvalidPerturbationMm, y: seg.c1.y + dy * options.forceInvalidPerturbationMm };
				seg.c2 = { x: seg.c2.x + dx * options.forceInvalidPerturbationMm, y: seg.c2.y + dy * options.forceInvalidPerturbationMm };
			}
		}

		// Sample the fitted cubic segments densely (accounting for 3-decimal SVG rounding!) to measure true extrema & validate.
		const round3 = (v: number) => Math.round(v * 1000) / 1000;
		const roundedCubics: CubicSegment[] = cubics.map((seg) => ({
			p0: { x: round3(seg.p0.x), y: round3(seg.p0.y) },
			c1: { x: round3(seg.c1.x), y: round3(seg.c1.y) },
			c2: { x: round3(seg.c2.x), y: round3(seg.c2.y) },
			p3: { x: round3(seg.p3.x), y: round3(seg.p3.y) },
		}));

		const sampledCurve: Point[] = [];
		let cMinX = Infinity;
		let cMinY = Infinity;
		let cMaxX = -Infinity;
		let cMaxY = -Infinity;
		for (let i = 0; i < roundedCubics.length; i += 1) {
			const seg = roundedCubics[i];
			const chord = Math.hypot(seg.p3.x - seg.p0.x, seg.p3.y - seg.p0.y);
			const steps = Math.max(4, Math.ceil(chord / 0.08));
			for (let s = 0; s < steps; s += 1) {
				const pt = evalCubic(seg, s / steps);
				sampledCurve.push(pt);
				if (pt.x < cMinX) cMinX = pt.x;
				if (pt.x > cMaxX) cMaxX = pt.x;
				if (pt.y < cMinY) cMinY = pt.y;
				if (pt.y > cMaxY) cMaxY = pt.y;
			}
		}

		const widthMm = cMaxX - cMinX;
		const heightMm = cMaxY - cMinY;
		const longestDimensionMm = Math.max(widthMm, heightMm);
		const sizeDeltaMm = sizeMm - longestDimensionMm;

		// Check scale convergence against sizeCm * 10 mm (±0.06 mm target, ±0.10 mm spec limit)
		if (Math.abs(sizeDeltaMm) > 0.06 && iter < 3) {
			const limitingArtDim = widthMm >= heightMm ? artWidthMm : artHeightMm;
			const ratio = (limitingArtDim + sizeDeltaMm * 0.96) / Math.max(1e-6, limitingArtDim);
			if (ratio <= 0.15) {
				throw new Error(
					"Không thể co giãn ảnh về đúng kích thước móc khóa với viền cắt hiện tại. Hãy giảm viền cắt hoặc chọn cỡ lớn hơn.",
				);
			}
			artScaleMmPerSrcPx *= ratio;
			continue;
		}

		// Final validation gate BEFORE returning geometry!
		if (Math.abs(longestDimensionMm - sizeMm) > DIE_CUT_CLEARANCE_TOLERANCE_MM) {
			throw new Error(
				"Kích thước đường cắt sau chuẩn hóa vượt sai số ±0.10 mm. Hãy giảm viền cắt, chọn cỡ lớn hơn hoặc dùng khung có sẵn.",
			);
		}
		if (hasSelfIntersection(sampledCurve)) {
			throw new Error(
				"Đường cắt bị tự giao nhau do chi tiết quá mảnh. Hãy tăng viền cắt, đổi kích thước hoặc dùng khung có sẵn.",
			);
		}
		// Verify containment of every connected component and boundary pixel
		for (const center of footprintIndex.componentCenters) {
			if (!pointInPolygon(center.x, center.y, sampledCurve)) {
				throw new Error(
					"Có chi tiết ảnh không nằm gọn trong đường cắt. Hãy tăng viền cắt, dùng ảnh liền khối hoặc chọn khung có sẵn.",
				);
			}
		}
		let allMinMm = Infinity;
		let ordinaryMinMm = Infinity;
		let ordinaryMaxMm = -Infinity;
		let minCrownWallMm = Infinity;
		for (let i = 0; i < sampledCurve.length; i += 1) {
			const pt = sampledCurve[i];
			const hit = footprintIndex.queryNearest(pt.x, pt.y);
			if (hit.dist < allMinMm) allMinMm = hit.dist;
			if (!isInExceptionZones(pt, exceptionZones)) {
				if (hit.dist < ordinaryMinMm) ordinaryMinMm = hit.dist;
				if (hit.dist > ordinaryMaxMm) ordinaryMaxMm = hit.dist;
			}
			if (pt.y <= holeCyMm) {
				const wall = Math.hypot(pt.x - holeCxMm, pt.y - holeCyMm) - holeRadiusMm;
				if (wall < minCrownWallMm) minCrownWallMm = wall;
			}
		}

		const holeEdgeToArtMm = footprintIndex.queryNearest(holeCxMm, holeCyMm).dist - holeRadiusMm;
		if (!pointInPolygon(holeCxMm, holeCyMm, sampledCurve) || holeEdgeToArtMm < DIE_CUT_MIN_HOLE_EDGE_CLEARANCE_MM - 1e-4) {
			throw new Error(
				"Lỗ treo Ø4 mm quá sát nội dung ảnh (< 0.50 mm). Hãy tăng cỡ móc khóa, điều chỉnh viền cắt hoặc chọn khung có sẵn.",
			);
		}
		if (minCrownWallMm < 1.5 - 1e-3) {
			throw new Error(
				"Thành tai treo quanh lỗ Ø4 mm quá mỏng. Hãy điều chỉnh viền cắt hoặc chọn khung có sẵn.",
			);
		}
		// Check clearance band (including 0.015 mm discretization budget for curve sampling)
		if (allMinMm < borderMm - DIE_CUT_CLEARANCE_TOLERANCE_MM + 0.002) {
			throw new Error(
				"Đường cắt bị lấn vào vùng viền an toàn của ảnh. Hãy điều chỉnh viền cắt, kích thước hoặc chọn khung có sẵn.",
			);
		}
		if (Number.isFinite(ordinaryMaxMm) && ordinaryMaxMm > borderMm + DIE_CUT_CLEARANCE_TOLERANCE_MM - 0.002) {
			throw new Error(
				"Đường cắt bị phồng quá giới hạn ±0.10 mm quanh ảnh. Hãy điều chỉnh viền cắt hoặc chọn khung có sẵn.",
			);
		}

		// Shift final geometry cleanly to origin (0, 0) in mm without ANY rescaling!
		const shiftX = cMinX;
		const shiftY = cMinY;
		const outerPath = serializeCubicsMm(roundedCubics, shiftX, shiftY);
		const cx = Number((holeCxMm - shiftX).toFixed(3));
		const cy = Number((holeCyMm - shiftY).toFixed(3));
		const path = `${outerPath} M ${(cx + holeRadiusMm).toFixed(3)} ${cy.toFixed(3)} A ${holeRadiusMm} ${holeRadiusMm} 0 1 0 ${(cx - holeRadiusMm).toFixed(3)} ${cy.toFixed(3)} A ${holeRadiusMm} ${holeRadiusMm} 0 1 0 ${(cx + holeRadiusMm).toFixed(3)} ${cy.toFixed(3)} Z`;

		const shiftedPoints = knotIndices.map((idx) => ({
			x: Number((faired[idx].x - shiftX).toFixed(3)),
			y: Number((faired[idx].y - shiftY).toFixed(3)),
		}));
		const finalWidthMm = Number(widthMm.toFixed(3));
		const finalHeightMm = Number(heightMm.toFixed(3));

		const artBoundsMm: ArtBoundsMm = {
			x: artX0Mm - shiftX,
			y: artY0Mm - shiftY,
			width: artWidthMm,
			height: artHeightMm,
		};
		const imageBoundsMm: ArtBoundsMm = {
			x: maskOriginXMm - shiftX,
			y: maskOriginYMm - shiftY,
			width: mask.width * artScaleMmPerSrcPx,
			height: mask.height * artScaleMmPerSrcPx,
		};

		const sp = options.sourcePlacement ?? mask.sourcePlacement;
		const frontPlacementMm: FrontPlacementMm = sp
			? {
					pivotXMm: maskOriginXMm - shiftX + sp.pivotX * artScaleMmPerSrcPx,
					pivotYMm: maskOriginYMm - shiftY + sp.pivotY * artScaleMmPerSrcPx,
					drawnWidthMm: sp.drawnWidthPx * artScaleMmPerSrcPx,
					drawnHeightMm: sp.drawnHeightPx * artScaleMmPerSrcPx,
					rotation: normalizeRotationDeg(sp.rotation),
					flipX: Boolean(sp.flipX),
				}
			: {
					pivotXMm: imageBoundsMm.x + imageBoundsMm.width * 0.5,
					pivotYMm: imageBoundsMm.y + imageBoundsMm.height * 0.5,
					drawnWidthMm: imageBoundsMm.width,
					drawnHeightMm: imageBoundsMm.height,
					rotation: 0,
					flipX: false,
				};

		const shiftedZones: DieCutExceptionZone[] = exceptionZones.map((z) => {
			if (z.kind === "circle") {
				return { ...z, cx: z.cx - shiftX, cy: z.cy - shiftY };
			}
			if (z.kind === "capsule") {
				return { ...z, x1: z.x1 - shiftX, y1: z.y1 - shiftY, x2: z.x2 - shiftX, y2: z.y2 - shiftY };
			}
			return { ...z, minX: z.minX - shiftX, minY: z.minY - shiftY, maxX: z.maxX - shiftX, maxY: z.maxY - shiftY };
		});

		return {
			points: shiftedPoints,
			areaPx: Math.abs(signedArea(shiftedPoints)),
			bounds: { minX: 0, minY: 0, maxX: finalWidthMm, maxY: finalHeightMm },
			widthMm: finalWidthMm,
			heightMm: finalHeightMm,
			scale: 1,
			hole: { cx, cy, radiusMm: 2 },
			lugRadiusMm: earRadiusMm,
			outerPath,
			path,
			artBoundsMm,
			imageBoundsMm,
			frontPlacementMm,
			borderMm,
			exceptionZones: shiftedZones,
			algorithmRevision: DIE_CUT_ALGORITHM_REVISION,
			validation: {
				ordinaryMinMm,
				ordinaryMaxMm,
				allMinMm,
				holeEdgeToArtMm,
				minCrownWallMm,
				longestDimensionMm,
			},
		};
	}

	throw new Error(
		"Không hội tụ được kích thước đường cắt theo ảnh. Hãy thử đổi viền cắt hoặc chọn khung có sẵn.",
	);
}
