import type { AlphaMask } from "./imageAlpha";

export type Point = { x: number; y: number };
export type ArtBoundsMm = { x: number; y: number; width: number; height: number };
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
	outerPath: string;
	path: string;
	artBoundsMm?: ArtBoundsMm;
	imageBoundsMm?: ArtBoundsMm;
	borderMm?: number;
};

const key = (point: Point) => `${point.x},${point.y}`;
const INF = 1e20;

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
			const y = Math.floor(current / mask.width);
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
	z: Float64Array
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

/** Compute signed distance field (<0 inside mask, >0 outside mask). */
function computeSignedDistanceField(grid: Uint8Array, width: number, height: number): Float32Array {
	const outside = computeEdt(grid, width, height, 1);
	const inside = computeEdt(grid, width, height, 0);
	const sdf = new Float32Array(width * height);
	for (let i = 0; i < sdf.length; i += 1) {
		sdf[i] = outside[i] - inside[i];
	}
	return sdf;
}

/** Separable 1D Gaussian smoothing over a float scalar field. */
function gaussianBlurField(
	src: Float32Array,
	width: number,
	height: number,
	sigma: number
): Float32Array {
	if (sigma <= 0.1) return src;
	const radius = Math.max(1, Math.min(12, Math.ceil(sigma * 2.5)));
	const kernel = new Float32Array(radius * 2 + 1);
	let sum = 0;
	const denom = 2 * sigma * sigma;
	for (let i = -radius; i <= radius; i += 1) {
		const value = Math.exp(-(i * i) / denom);
		kernel[i + radius] = value;
		sum += value;
	}
	for (let i = 0; i < kernel.length; i += 1) kernel[i] /= sum;

	const temp = new Float32Array(width * height);
	for (let y = 0; y < height; y += 1) {
		const row = y * width;
		for (let x = 0; x < width; x += 1) {
			let acc = 0;
			for (let k = -radius; k <= radius; k += 1) {
				const sx = Math.min(width - 1, Math.max(0, x + k));
				acc += src[row + sx] * kernel[k + radius];
			}
			temp[row + x] = acc;
		}
	}

	const dst = new Float32Array(width * height);
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			let acc = 0;
			for (let k = -radius; k <= radius; k += 1) {
				const sy = Math.min(height - 1, Math.max(0, y + k));
				acc += temp[sy * width + x] * kernel[k + radius];
			}
			dst[y * width + x] = acc;
		}
	}
	return dst;
}

/** Polynomial smooth minimum for organic metaball fillets between ear and silhouette. */
function smoothMin(a: number, b: number, k: number): number {
	if (k <= 0) return Math.min(a, b);
	const h = Math.max(k - Math.abs(a - b), 0) / k;
	return Math.min(a, b) - h * h * k * 0.25;
}

/**
 * Extract the largest closed zero-isocontour from a signed distance field
 * (<0 inside, >0 outside) using Marching Squares with linear edge interpolation.
 */
function extractSmoothContour(field: Float32Array, width: number, height: number): Point[][] {
	const interpolate = (p1: Point, p2: Point, v1: number, v2: number): Point => {
		const denom = v2 - v1;
		if (Math.abs(denom) < 1e-6) return { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
		const t = Math.min(1, Math.max(0, -v1 / denom));
		return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
	};

	const segments: Array<[Point, Point]> = [];
	const val = (x: number, y: number) => field[y * width + x];

	for (let y = 0; y < height - 1; y += 1) {
		for (let x = 0; x < width - 1; x += 1) {
			const v0 = val(x, y); // top-left
			const v1 = val(x + 1, y); // top-right
			const v2 = val(x + 1, y + 1); // bottom-right
			const v3 = val(x, y + 1); // bottom-left

			const c0 = v0 < 0 ? 8 : 0;
			const c1 = v1 < 0 ? 4 : 0;
			const c2 = v2 < 0 ? 2 : 0;
			const c3 = v3 < 0 ? 1 : 0;
			const code = c0 | c1 | c2 | c3;
			if (code === 0 || code === 15) continue;

			const p0 = { x, y };
			const p1 = { x: x + 1, y };
			const p2 = { x: x + 1, y: y + 1 };
			const p3 = { x, y: y + 1 };

			const top = () => interpolate(p0, p1, v0, v1);
			const right = () => interpolate(p1, p2, v1, v2);
			const bottom = () => interpolate(p3, p2, v3, v2);
			const left = () => interpolate(p0, p3, v0, v3);

			// Oriented so interior (<0) stays on the right side (consistent CW loops).
			switch (code) {
				case 1:
					segments.push([left(), bottom()]);
					break;
				case 2:
					segments.push([bottom(), right()]);
					break;
				case 3:
					segments.push([left(), right()]);
					break;
				case 4:
					segments.push([right(), top()]);
					break;
				case 5: {
					const center = (v0 + v1 + v2 + v3) * 0.25;
					if (center < 0) {
						segments.push([left(), top()]);
						segments.push([right(), bottom()]);
					} else {
						segments.push([left(), bottom()]);
						segments.push([right(), top()]);
					}
					break;
				}
				case 6:
					segments.push([bottom(), top()]);
					break;
				case 7:
					segments.push([left(), top()]);
					break;
				case 8:
					segments.push([top(), left()]);
					break;
				case 9:
					segments.push([top(), bottom()]);
					break;
				case 10: {
					const center = (v0 + v1 + v2 + v3) * 0.25;
					if (center < 0) {
						segments.push([top(), right()]);
						segments.push([bottom(), left()]);
					} else {
						segments.push([top(), left()]);
						segments.push([bottom(), right()]);
					}
					break;
				}
				case 11:
					segments.push([top(), right()]);
					break;
				case 12:
					segments.push([right(), left()]);
					break;
				case 13:
					segments.push([right(), bottom()]);
					break;
				case 14:
					segments.push([bottom(), left()]);
					break;
			}
		}
	}

	// Quantize endpoints for exact stitching between adjacent marching-squares cells.
	const qKey = (p: Point) => `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`;
	const adjacency = new Map<string, Array<{ end: Point; used: boolean }>>();
	for (const [start, end] of segments) {
		const k = qKey(start);
		const list = adjacency.get(k) || [];
		list.push({ end, used: false });
		adjacency.set(k, list);
	}

	const loops: Point[][] = [];
	for (const [start, end] of segments) {
		const startKey = qKey(start);
		const firstList = adjacency.get(startKey);
		const firstEdge = firstList?.find((e) => !e.used && qKey(e.end) === qKey(end));
		if (!firstEdge) continue;
		firstEdge.used = true;

		const loop: Point[] = [start];
		let current = end;
		let guard = segments.length + 2;
		while (guard-- > 0) {
			const ck = qKey(current);
			if (ck === startKey) break;
			loop.push(current);
			const nextList = adjacency.get(ck);
			const nextEdge = nextList?.find((e) => !e.used);
			if (!nextEdge) break;
			nextEdge.used = true;
			current = nextEdge.end;
		}
		if (loop.length >= 4) loops.push(loop);
	}
	return loops;
}

/** Light closed Laplacian smoothing to remove residual sub-pixel jitter while preserving shape. */
function smoothClosedLoop(points: Point[], iterations = 3, weight = 0.4): Point[] {
	let current = points;
	const n = current.length;
	if (n < 6) return current;
	for (let iter = 0; iter < iterations; iter += 1) {
		const next: Point[] = new Array(n);
		for (let i = 0; i < n; i += 1) {
			const prev = current[(i - 1 + n) % n];
			const curr = current[i];
			const after = current[(i + 1) % n];
			next[i] = {
				x: curr.x + weight * ((prev.x + after.x) * 0.5 - curr.x),
				y: curr.y + weight * ((prev.y + after.y) * 0.5 - curr.y),
			};
		}
		current = next;
	}
	return current;
}

/** Build a C1-continuous closed midpoint quadratic Bézier SVG path. */
function buildSmoothClosedSvgPath(points: Point[]): string {
	const n = points.length;
	if (n < 3) return "";
	const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 });
	const start = mid(points[n - 1], points[0]);
	const parts: string[] = [`M ${start.x.toFixed(3)} ${start.y.toFixed(3)}`];
	for (let i = 0; i < n; i += 1) {
		const control = points[i];
		const target = mid(control, points[(i + 1) % n]);
		parts.push(
			`Q ${control.x.toFixed(3)} ${control.y.toFixed(3)} ${target.x.toFixed(3)} ${target.y.toFixed(3)}`
		);
	}
	parts.push("Z");
	return parts.join(" ");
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
	if (countComponents(mask) !== 1)
		throw new Error("Ảnh rỗng hoặc có nhiều mảnh rời; hãy chọn ảnh liền khối");
	const loops = boundaryLoops(mask).sort(
		(a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a))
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

/**
 * Build a smooth, laser-cut-ready die-cut outline using:
 * 1) Exact 2D Euclidean distance transform for resolution-independent rounded offsets,
 * 2) Gaussian-smoothed signed distance field to remove pixel staircases,
 * 3) Smooth-minimum (metaball) fillet joining the 10 mm attachment ear onto the top silhouette,
 * 4) Sub-pixel Marching Squares + light Laplacian smoothing + C1 closed quadratic Bézier SVG path.
 */
export function createDieCutGeometry(
	mask: AlphaMask,
	sizeCm: number,
	tolerancePx = 1.5,
	paddingPx = 0
): DieCutGeometry {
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
		tolerancePx < 0 ||
		!Number.isFinite(paddingPx) ||
		paddingPx < 0 ||
		paddingPx > 80
	)
		throw new Error("Kích thước đường viền không hợp lệ");

	// Tight bounding box of the source artwork alpha.
	let minX = mask.width;
	let maxX = -1;
	let minY = mask.height;
	let maxY = -1;
	for (let index = 0; index < mask.alpha.length; index += 1) {
		if (!mask.alpha[index]) continue;
		const x = index % mask.width;
		const y = Math.floor(index / mask.width);
		if (x < minX) minX = x;
		if (x > maxX) maxX = x;
		if (y < minY) minY = y;
		if (y > maxY) maxY = y;
	}
	if (maxX < minX || maxY < minY) {
		throw new Error("Ảnh rỗng hoặc có nhiều mảnh rời; hãy chọn ảnh liền khối");
	}

	const sourceWidth = maxX - minX + 1;
	const sourceHeight = maxY - minY + 1;
	const sizeMm = sizeCm * 10;
	const earRadiusMm = 5;
	// Map Cut border slider (0..80 px) proportionally to physical mm (0..8 mm; default 20 -> 2.0 mm).
	const borderMm = Math.min(Math.max(0, paddingPx * 0.1), Math.max(0, (sizeMm - 8) * 0.25));

	// Working SDF resolution: high enough for silky smooth curves, bounded for instant Worker execution.
	const pixelsPerMm = 7;
	const earRadiusPx = earRadiusMm * pixelsPerMm;
	const borderPx = borderMm * pixelsPerMm;
	const extraHeightMm = earRadiusMm * 1.35 + borderMm * 2;
	const extraWidthMm = borderMm * 2;
	const artScaleMmPerSrcPx = Math.min(
		Math.max(1, sizeMm - extraWidthMm) / sourceWidth,
		Math.max(1, sizeMm - extraHeightMm) / sourceHeight
	);

	const artWidthMm = sourceWidth * artScaleMmPerSrcPx;
	const artHeightMm = sourceHeight * artScaleMmPerSrcPx;
	const artWidthPx = Math.max(2, Math.round(artWidthMm * pixelsPerMm));
	const artHeightPx = Math.max(2, Math.round(artHeightMm * pixelsPerMm));

	const smoothSigma = Math.max(0.85, Math.min(2.6, 1.45 + Math.max(0, 3 - tolerancePx) * 0.25));
	const sideMarginPx = Math.ceil(borderPx + smoothSigma * 3 + 6);
	const bottomMarginPx = sideMarginPx;
	const topMarginPx = Math.ceil(earRadiusPx * 2 + borderPx + smoothSigma * 3 + 8);

	const width = artWidthPx + sideMarginPx * 2;
	const height = artHeightPx + topMarginPx + bottomMarginPx;
	const artOriginX = sideMarginPx;
	const artOriginY = topMarginPx;

	// Resample source alpha smoothly (bilinear coverage threshold) into the working grid.
	const artGrid = new Uint8Array(width * height);
	for (let y = 0; y < artHeightPx; y += 1) {
		const sy0 = minY + (y / artHeightPx) * sourceHeight;
		const sy1 = minY + ((y + 1) / artHeightPx) * sourceHeight;
		const yStart = Math.max(minY, Math.floor(sy0));
		const yEnd = Math.min(maxY, Math.floor(Math.max(sy0, sy1 - 1e-6)));
		for (let x = 0; x < artWidthPx; x += 1) {
			const sx0 = minX + (x / artWidthPx) * sourceWidth;
			const sx1 = minX + ((x + 1) / artWidthPx) * sourceWidth;
			const xStart = Math.max(minX, Math.floor(sx0));
			const xEnd = Math.min(maxX, Math.floor(Math.max(sx0, sx1 - 1e-6)));
			let hits = 0;
			let count = 0;
			for (let sy = yStart; sy <= yEnd; sy += 1) {
				const row = sy * mask.width;
				for (let sx = xStart; sx <= xEnd; sx += 1) {
					count += 1;
					if (mask.alpha[row + sx]) hits += 1;
				}
			}
			if (count > 0 && hits * 2 >= count) {
				artGrid[(artOriginY + y) * width + (artOriginX + x)] = 1;
			}
		}
	}

	// Verify connectivity after border expansion (consistent with prior multi-island contract).
	const artEdtOut = computeEdt(artGrid, width, height, 1);
	if (paddingPx === 0 && countComponents({ width, height, alpha: artGrid }) !== 1) {
		throw new Error("Ảnh rỗng hoặc có nhiều mảnh rời; hãy chọn ảnh liền khối");
	}
	if (paddingPx > 0) {
		const expandedMask = new Uint8Array(width * height);
		for (let i = 0; i < expandedMask.length; i += 1) {
			if (artEdtOut[i] <= borderPx) expandedMask[i] = 1;
		}
		if (countComponents({ width, height, alpha: expandedMask }) !== 1) {
			throw new Error("Ảnh rỗng hoặc có nhiều mảnh rời; hãy chọn ảnh liền khối");
		}
	}

	// Build smooth SDF of artwork + physical offset border.
	const rawSdf = computeSignedDistanceField(artGrid, width, height);
	const smoothedArtSdf = gaussianBlurField(rawSdf, width, height, smoothSigma);
	const offsetArtSdf = new Float32Array(width * height);
	for (let i = 0; i < offsetArtSdf.length; i += 1) {
		offsetArtSdf[i] = smoothedArtSdf[i] - borderPx;
	}

	// Position the 10 mm attachment ear snugly against the top-center contour surface.
	const centerX = artOriginX + (artWidthPx - 1) * 0.5;
	const searchHalfWidth = Math.max(2, Math.round(earRadiusPx * 0.45));
	let topSurfaceY = artOriginY;
	let foundSurface = false;
	for (let y = Math.max(0, artOriginY - Math.ceil(borderPx + smoothSigma * 2 + 2)); y < height; y += 1) {
		for (
			let x = Math.max(0, Math.floor(centerX) - searchHalfWidth);
			x <= Math.min(width - 1, Math.ceil(centerX) + searchHalfWidth);
			x += 1
		) {
			if (offsetArtSdf[y * width + x] <= 0) {
				topSurfaceY = y;
				foundSurface = true;
				break;
			}
		}
		if (foundSurface) break;
	}

	// Overlap the ear slightly so the 4 mm hole sits cleanly above the artwork border
	// while the smooth-min neck provides a strong, seamless laser-cut fillet.
	const earCenterY = Math.max(earRadiusPx + 3, topSurfaceY - earRadiusPx * 0.36);
	const filletK = earRadiusPx * 0.52;

	const combinedSdf = new Float32Array(width * height);
	for (let y = 0; y < height; y += 1) {
		const dy = y - earCenterY;
		const row = y * width;
		for (let x = 0; x < width; x += 1) {
			const dx = x - centerX;
			const earDist = Math.hypot(dx, dy) - earRadiusPx;
			combinedSdf[row + x] = smoothMin(offsetArtSdf[row + x], earDist, filletK);
		}
	}

	// Extract smooth sub-pixel contour via Marching Squares.
	const loops = extractSmoothContour(combinedSdf, width, height).sort(
		(a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a))
	);
	if (!loops.length) throw new Error("Không tạo được đường viền ảnh");

	// Light Laplacian smoothing + adaptive simplification to keep Bezier curves ultra-silky and compact.
	const relaxed = smoothClosedLoop(loops[0], 3, 0.42);
	const simplifyTolerance = Math.max(0.22, Math.min(0.85, 0.25 + (tolerancePx - 0.5) * 0.12));
	const simplified = simplifyClosed(relaxed, simplifyTolerance);
	if (simplified.length < 4) throw new Error("Đường viền ảnh quá nhỏ");

	const areaPx = Math.abs(signedArea(simplified));
	if (!Number.isFinite(areaPx) || areaPx <= 1) {
		throw new Error("Diện tích đường viền không hợp lệ");
	}

	let bMinX = Infinity;
	let bMinY = Infinity;
	let bMaxX = -Infinity;
	let bMaxY = -Infinity;
	for (const pt of simplified) {
		if (pt.x < bMinX) bMinX = pt.x;
		if (pt.x > bMaxX) bMaxX = pt.x;
		if (pt.y < bMinY) bMinY = pt.y;
		if (pt.y > bMaxY) bMaxY = pt.y;
	}
	const widthPx = bMaxX - bMinX;
	const heightPx = bMaxY - bMinY;
	if (widthPx <= 0 || heightPx <= 0) throw new Error("Đường viền vượt ngoài kích thước cho phép");

	// Normalize final outer contour strictly to sizeCm * 10 mm.
	const scale = sizeMm / Math.max(widthPx, heightPx);
	const points = simplified.map(({ x, y }) => ({
		x: (x - bMinX) * scale,
		y: (y - bMinY) * scale,
	}));
	const cx = (centerX - bMinX) * scale;
	const cy = (earCenterY - bMinY) * scale;
	const outerPath = buildSmoothClosedSvgPath(points);
	const path = `${outerPath} M ${(cx + 2).toFixed(3)} ${cy.toFixed(3)} A 2 2 0 1 0 ${(cx - 2).toFixed(3)} ${cy.toFixed(3)} A 2 2 0 1 0 ${(cx + 2).toFixed(3)} ${cy.toFixed(3)} Z`;

	const artBoundsMm: ArtBoundsMm = {
		x: (artOriginX - bMinX) * scale,
		y: (artOriginY - bMinY) * scale,
		width: artWidthPx * scale,
		height: artHeightPx * scale,
	};
	const mmPerMaskPxX = artBoundsMm.width / sourceWidth;
	const mmPerMaskPxY = artBoundsMm.height / sourceHeight;
	const imageBoundsMm: ArtBoundsMm = {
		x: artBoundsMm.x - minX * mmPerMaskPxX,
		y: artBoundsMm.y - minY * mmPerMaskPxY,
		width: mask.width * mmPerMaskPxX,
		height: mask.height * mmPerMaskPxY,
	};

	return {
		points,
		areaPx,
		bounds: { minX: bMinX, minY: bMinY, maxX: bMaxX, maxY: bMaxY },
		widthMm: widthPx * scale,
		heightMm: heightPx * scale,
		scale,
		hole: { cx, cy, radiusMm: 2 },
		outerPath,
		path,
		artBoundsMm,
		imageBoundsMm,
		borderMm,
	};
}
