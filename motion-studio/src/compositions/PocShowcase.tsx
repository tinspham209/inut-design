import React from "react";
import {
	AbsoluteFill,
	Easing,
	OffthreadVideo,
	Sequence,
	interpolate,
	staticFile,
	useCurrentFrame,
	useVideoConfig,
} from "remotion";
import {
	sampleCursorAtMs,
	viewportPointToOutput,
	viewportRectToOutput,
	type EventsLog,
	type TransformSpec,
} from "../lib/coords";
import { ButtonHighlightRing, StoryCaption, TactileCursor } from "../components/TactileOverlay";

export type PocSegment = {
	id: string;
	outStartFrame: number;
	durationInFrames: number;
	srcStartFrame: number;
	playbackRate?: number;
};

export type PocTimeline = {
	version: number;
	fps: number;
	durationInFrames: number;
	videoFile: string;
	syncFrame: number;
	segments: PocSegment[];
	ringClickFrame: number;
	ringZoom: {
		enabled: boolean;
		inStart: number;
		inEnd: number;
		holdEnd: number;
		outEnd: number;
		maxScale: number;
		pivotViewportRatio: [number, number];
	};
	backSettleZoom?: {
		enabled: boolean;
		inStart: number;
		inEnd: number;
		maxScale: number;
		pivotViewportRatio: [number, number];
	};
};

export type PocProps = {
	variant: "A" | "B";
	timeline: PocTimeline;
	eventsLog: EventsLog;
};

function mapOutputFrameToTakeMs(frame: number, timeline: PocTimeline): number {
	for (const seg of timeline.segments) {
		if (frame >= seg.outStartFrame && frame < seg.outStartFrame + seg.durationInFrames) {
			const local = frame - seg.outStartFrame;
			const rate = seg.playbackRate ?? 1;
			const srcFrame = seg.srcStartFrame + local * rate;
			return Math.max(0, ((srcFrame - timeline.syncFrame) / timeline.fps) * 1000);
		}
	}
	const last = timeline.segments[timeline.segments.length - 1];
	const srcFrame = last.srcStartFrame + last.durationInFrames * (last.playbackRate ?? 1);
	return Math.max(0, ((srcFrame - timeline.syncFrame) / timeline.fps) * 1000);
}

export const PocShowcase: React.FC<PocProps> = ({ variant, timeline, eventsLog }) => {
	const frame = useCurrentFrame();
	const { width, height, fps } = useVideoConfig();

	const spec: TransformSpec = {
		viewport: eventsLog.viewport,
		mediaSize: eventsLog.mediaSize,
		outputSize: { width, height },
	};

	const takeMs = mapOutputFrameToTakeMs(frame, timeline);
	const cursorState = sampleCursorAtMs(eventsLog.events, takeMs);
	const cursorOut = viewportPointToOutput({ x: cursorState.x, y: cursorState.y }, spec);

	// Locate Móc 7 button rect for subtle 10-frame highlight pulse
	const layoutEv = eventsLog.events.find((e) => e.type === "layout-metrics");
	const ring7ViewportRect = (layoutEv?.ring7Box as { x: number; y: number; width: number; height: number } | undefined) ?? null;
	const ring7OutRect = ring7ViewportRect ? viewportRectToOutput(ring7ViewportRect, spec) : null;
	const highlightProgress = (frame - timeline.ringClickFrame) / 10;

	// Camera transform: A = locked 1.0, B = subtle 1.16x zoom on hanging lug during ring switch (never during 3D drag!)
	let scale = 1;
	let originX = width * 0.36;
	let originY = height * 0.34;

	if (variant === "B" && timeline.ringZoom.enabled) {
		const z = timeline.ringZoom;
		if (frame >= z.inStart && frame <= z.outEnd) {
			originX = width * z.pivotViewportRatio[0];
			originY = height * z.pivotViewportRatio[1];
			if (frame < z.inEnd) {
				scale = interpolate(frame, [z.inStart, z.inEnd], [1, z.maxScale], {
					easing: Easing.out(Easing.cubic),
					extrapolateLeft: "clamp",
					extrapolateRight: "clamp",
				});
			} else if (frame <= z.holdEnd) {
				scale = z.maxScale;
			} else {
				scale = interpolate(frame, [z.holdEnd, z.outEnd], [z.maxScale, 1], {
					easing: Easing.inOut(Easing.cubic),
					extrapolateLeft: "clamp",
					extrapolateRight: "clamp",
				});
			}
		} else if (timeline.backSettleZoom?.enabled && frame >= timeline.backSettleZoom.inStart) {
			const bz = timeline.backSettleZoom;
			originX = width * bz.pivotViewportRatio[0];
			originY = height * bz.pivotViewportRatio[1];
			scale = interpolate(frame, [bz.inStart, bz.inEnd], [1, bz.maxScale], {
				easing: Easing.out(Easing.cubic),
				extrapolateLeft: "clamp",
				extrapolateRight: "clamp",
			});
		}
	}

	// Minimal story caption outside camera transform
	const backCaptionOpacity = interpolate(frame, [132, 144, 174, 180], [0, 1, 1, 0.95], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

	return (
		<AbsoluteFill style={{ backgroundColor: "#14151b", overflow: "hidden" }}>
			{/* Camera-transformed stage (footage + synced cursor + highlight share exact transform!) */}
			<AbsoluteFill
				style={{
					transform: `scale(${scale})`,
					transformOrigin: `${originX}px ${originY}px`,
				}}
			>
				{timeline.segments.map((seg) => (
					<Sequence
						key={seg.id}
						from={seg.outStartFrame}
						durationInFrames={seg.durationInFrames}
						premountFor={15}
					>
						<OffthreadVideo
							src={staticFile(timeline.videoFile)}
							startFrom={seg.srcStartFrame}
							playbackRate={seg.playbackRate ?? 1}
							muted
							style={{
								width: "100%",
								height: "100%",
								objectFit: "contain",
							}}
						/>
					</Sequence>
				))}

				{ring7OutRect && highlightProgress > 0 && highlightProgress < 1 && (
					<ButtonHighlightRing rect={ring7OutRect} progress={highlightProgress} />
				)}

				{cursorState.visible && (
					<TactileCursor
						point={cursorOut}
						pressed={cursorState.pressed}
						opacity={frame > 142 ? interpolate(frame, [142, 155], [0.95, 0], { extrapolateRight: "clamp" }) : 0.95}
					/>
				)}
			</AbsoluteFill>

			{/* Text stays OUTSIDE camera transform */}
			<StoryCaption
				text="Mặt sau đọc xuôi."
				subtext="Hai mặt in riêng trên mica trong 3 mm"
				opacity={backCaptionOpacity}
				placement="bottom-left"
			/>
		</AbsoluteFill>
	);
};
