export type Size2D = { width: number; height: number };
export type Rect2D = { x: number; y: number; width: number; height: number };
export type Point2D = { x: number; y: number };

export type TransformSpec = {
	viewport: Size2D;
	mediaSize: Size2D;
	outputSize: Size2D;
};

/**
 * Shared coordinate transform: CSS viewport px -> captured video px -> object-fit contain output px.
 * Used identically for cursor, button highlights, and camera zoom pivot points.
 */
export function computeLetterbox(mediaSize: Size2D, outputSize: Size2D) {
	const mediaAspect = mediaSize.width / mediaSize.height;
	const outAspect = outputSize.width / outputSize.height;
	let drawW = outputSize.width;
	let drawH = outputSize.height;
	let offsetX = 0;
	let offsetY = 0;
	if (mediaAspect > outAspect) {
		drawH = outputSize.width / mediaAspect;
		offsetY = (outputSize.height - drawH) / 2;
	} else {
		drawW = outputSize.height * mediaAspect;
		offsetX = (outputSize.width - drawW) / 2;
	}
	return { drawW, drawH, offsetX, offsetY };
}

export function viewportPointToOutput(pt: Point2D, spec: TransformSpec): Point2D {
	const { drawW, drawH, offsetX, offsetY } = computeLetterbox(spec.mediaSize, spec.outputSize);
	return {
		x: offsetX + (pt.x / spec.viewport.width) * drawW,
		y: offsetY + (pt.y / spec.viewport.height) * drawH,
	};
}

export function viewportRectToOutput(rect: Rect2D, spec: TransformSpec): Rect2D {
	const tl = viewportPointToOutput({ x: rect.x, y: rect.y }, spec);
	const br = viewportPointToOutput({ x: rect.x + rect.width, y: rect.y + rect.height }, spec);
	return {
		x: tl.x,
		y: tl.y,
		width: br.x - tl.x,
		height: br.y - tl.y,
	};
}

export type RecordedEvent = {
	tMs: number;
	rawMs: number;
	type: string;
	label: string;
	rect?: Rect2D | null;
	cursor?: Point2D;
	[key: string]: unknown;
};

export type EventsLog = {
	takeId: string;
	viewport: Size2D;
	mediaSize: Size2D;
	syncMarkerMs: number;
	durationMs: number;
	events: RecordedEvent[];
};

/**
 * Samples interpolated cursor position and pointer-down state at a given take time (ms from syncMarker).
 */
export function sampleCursorAtMs(events: RecordedEvent[], tMs: number): {
	x: number;
	y: number;
	pressed: boolean;
	visible: boolean;
} {
	const withCursor = events.filter((e) => e.cursor && typeof e.tMs === "number");
	if (withCursor.length === 0) {
		return { x: 0, y: 0, pressed: false, visible: false };
	}

	let prev = withCursor[0];
	let next = withCursor[withCursor.length - 1];
	for (let i = 0; i < withCursor.length; i++) {
		if (withCursor[i].tMs <= tMs) {
			prev = withCursor[i];
		}
		if (withCursor[i].tMs >= tMs) {
			next = withCursor[i];
			break;
		}
	}

	let x = prev.cursor!.x;
	let y = prev.cursor!.y;
	if (next.tMs > prev.tMs) {
		const ratio = Math.max(0, Math.min(1, (tMs - prev.tMs) / (next.tMs - prev.tMs)));
		x = prev.cursor!.x + (next.cursor!.x - prev.cursor!.x) * ratio;
		y = prev.cursor!.y + (next.cursor!.y - prev.cursor!.y) * ratio;
	}

	let pressed = false;
	for (const e of events) {
		if (e.tMs > tMs) break;
		if (e.type === "pointer-down" || e.type === "drag-start") pressed = true;
		if (e.type === "pointer-up" || e.type === "drag-end") pressed = false;
	}

	return { x, y, pressed, visible: true };
}
