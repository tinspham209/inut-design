import React from "react";
import {
	AbsoluteFill,
	Easing,
	Img,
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

export type VideoBeat = {
	id: string;
	take: "take1" | "take2";
	outStartFrame: number;
	durationInFrames: number;
	srcStartFrame: number;
	playbackRate?: number;
	hideCursor?: boolean;
	staticZoom?: {
		scale: number;
		pivotRatio: [number, number];
	};
	dynamicZoom?: {
		inStart: number; // local frame within beat
		inEnd: number;
		holdEnd: number;
		outEnd: number;
		maxScale: number;
		pivotRatio: [number, number];
	};
	settleZoom?: {
		inStart: number;
		inEnd: number;
		maxScale: number;
		pivotRatio: [number, number];
	};
	highlightEvent?: {
		localFrame: number;
		durationFrames: number;
	};
	caption?: {
		text: string;
		subtext?: string;
		inStart: number;
		outEnd: number;
		placement?: "bottom-left" | "bottom-center" | "top-center";
	};
};

export type FullShowcaseTimeline = {
	version: number;
	profile: "horizontal" | "vertical";
	fps: number;
	durationInFrames: number;
	take1File: string;
	take1SyncFrame: number;
	take2File: string;
	take2SyncFrame: number;
	proofImageFile: string;
	heroDesign1File: string;
	heroDesign2File: string;
	ctaUrl: string;
	ctaHeadline: string;
	proofBeat: {
		outStartFrame: number;
		durationInFrames: number;
	};
	finaleBeat: {
		outStartFrame: number;
		durationInFrames: number;
	};
	beats: VideoBeat[];
};

export type FullShowcaseProps = {
	timeline: FullShowcaseTimeline;
	take1Events: EventsLog;
	take2Events: EventsLog;
};

const BeatStage: React.FC<{
	beat: VideoBeat;
	videoFile: string;
	syncFrame: number;
	eventsLog: EventsLog;
	isVertical: boolean;
}> = ({ beat, videoFile, syncFrame, eventsLog, isVertical }) => {
	const localFrame = useCurrentFrame();
	const { width, height, fps } = useVideoConfig();

	const spec: TransformSpec = {
		viewport: eventsLog.viewport,
		mediaSize: eventsLog.mediaSize,
		outputSize: { width, height },
	};

	const rate = beat.playbackRate ?? 1;
	const srcFrame = beat.srcStartFrame + localFrame * rate;
	const takeMs = Math.max(0, ((srcFrame - syncFrame) / fps) * 1000);
	const cursorState = sampleCursorAtMs(eventsLog.events, takeMs);
	const cursorOut = viewportPointToOutput({ x: cursorState.x, y: cursorState.y }, spec);

	// Optional ring highlight from eventsLog
	let highlightRect = null;
	let highlightProgress = -1;
	if (beat.highlightEvent) {
		const ringEv = eventsLog.events.find((e) => e.ring7Box);
		const rawRect = ringEv?.ring7Box as { x: number; y: number; width: number; height: number } | undefined;
		if (rawRect) {
			highlightRect = viewportRectToOutput(rawRect, spec);
			highlightProgress = (localFrame - beat.highlightEvent.localFrame) / beat.highlightEvent.durationFrames;
		}
	}

	// Camera zoom (NEVER concurrent with 3D orbit rotation)
	let scale = 1;
	let originX = width * 0.5;
	let originY = height * 0.5;

	if (beat.staticZoom) {
		scale = beat.staticZoom.scale;
		originX = width * beat.staticZoom.pivotRatio[0];
		originY = height * beat.staticZoom.pivotRatio[1];
	} else if (beat.dynamicZoom) {
		const z = beat.dynamicZoom;
		originX = width * z.pivotRatio[0];
		originY = height * z.pivotRatio[1];
		if (localFrame >= z.inStart && localFrame <= z.outEnd) {
			if (localFrame < z.inEnd) {
				scale = interpolate(localFrame, [z.inStart, z.inEnd], [1, z.maxScale], {
					easing: Easing.out(Easing.cubic),
					extrapolateLeft: "clamp",
					extrapolateRight: "clamp",
				});
			} else if (localFrame <= z.holdEnd) {
				scale = z.maxScale;
			} else {
				scale = interpolate(localFrame, [z.holdEnd, z.outEnd], [z.maxScale, 1], {
					easing: Easing.inOut(Easing.cubic),
					extrapolateLeft: "clamp",
					extrapolateRight: "clamp",
				});
			}
		}
	} else if (beat.settleZoom) {
		const z = beat.settleZoom;
		originX = width * z.pivotRatio[0];
		originY = height * z.pivotRatio[1];
		if (localFrame >= z.inStart) {
			scale = interpolate(localFrame, [z.inStart, z.inEnd], [1, z.maxScale], {
				easing: Easing.out(Easing.cubic),
				extrapolateLeft: "clamp",
				extrapolateRight: "clamp",
			});
		}
	}

	let captionOpacity = 0;
	if (beat.caption) {
		const c = beat.caption;
		captionOpacity = interpolate(
			localFrame,
			[c.inStart, c.inStart + 10, c.outEnd - 8, c.outEnd],
			[0, 1, 1, 0],
			{ extrapolateLeft: "clamp", extrapolateRight: "clamp" }
		);
	}

	return (
		<AbsoluteFill style={{ backgroundColor: "#14151b", overflow: "hidden" }}>
			<AbsoluteFill
				style={{
					transform: `scale(${scale})`,
					transformOrigin: `${originX}px ${originY}px`,
				}}
			>
				<OffthreadVideo
					src={staticFile(videoFile)}
					startFrom={beat.srcStartFrame}
					playbackRate={rate}
					muted
					style={{
						width: "100%",
						height: "100%",
						objectFit: "contain",
					}}
				/>

				{highlightRect && highlightProgress > 0 && highlightProgress < 1 && (
					<ButtonHighlightRing rect={highlightRect} progress={highlightProgress} />
				)}

				{!beat.hideCursor && cursorState.visible && (
					<TactileCursor point={cursorOut} pressed={cursorState.pressed} />
				)}
			</AbsoluteFill>

			{beat.caption && (
				<StoryCaption
					text={beat.caption.text}
					subtext={beat.caption.subtext}
					opacity={captionOpacity}
					placement={beat.caption.placement ?? (isVertical ? "top-center" : "bottom-left")}
					compact={isVertical}
				/>
			)}
		</AbsoluteFill>
	);
};

const ProofShowcaseBeat: React.FC<{
	proofImageFile: string;
	isVertical: boolean;
	durationInFrames: number;
}> = ({ proofImageFile, isVertical, durationInFrames }) => {
	const frame = useCurrentFrame();
	const enter = interpolate(frame, [0, 8], [0.72, 1], {
		easing: Easing.out(Easing.cubic),
		extrapolateRight: "clamp",
	});
	const scale = interpolate(frame, [0, durationInFrames], [0.97, 1.015], {
		easing: Easing.out(Easing.quad),
		extrapolateRight: "clamp",
	});

	return (
		<AbsoluteFill
			style={{
				background: "radial-gradient(circle at 50% 42%, #232633 0%, #14151b 72%)",
				justifyContent: "center",
				alignItems: "center",
				padding: isVertical ? "220px 64px 360px 64px" : "56px 96px",
			}}
		>
			<div
				style={{
					opacity: enter,
					transform: `scale(${scale})`,
					width: "100%",
					height: "100%",
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					gap: 18,
				}}
			>
				<div
					style={{
						borderRadius: 20,
						overflow: "hidden",
						boxShadow: "0 24px 64px rgba(0, 0, 0, 0.52)",
						border: "1px solid rgba(255, 255, 255, 0.14)",
						maxWidth: "100%",
						maxHeight: isVertical ? "74%" : "82%",
						display: "flex",
					}}
				>
					<Img
						src={staticFile(proofImageFile)}
						style={{
							width: "100%",
							height: "100%",
							objectFit: "contain",
							display: "block",
						}}
					/>
				</div>
				<div
					style={{
						fontFamily: '"Inter", "SF Pro Display", -apple-system, sans-serif',
						fontSize: isVertical ? 26 : 22,
						fontWeight: 600,
						color: "#D7DAE6",
						letterSpacing: "-0.01em",
					}}
				>
					Bản duyệt 2 mặt · Xuất trực tiếp từ Builder
				</div>
			</div>
		</AbsoluteFill>
	);
};

const Finale3DShowcase: React.FC<{
	heroDesign1File: string;
	heroDesign2File: string;
	ctaHeadline: string;
	ctaUrl: string;
	isVertical: boolean;
	durationInFrames: number;
}> = ({ heroDesign1File, heroDesign2File, ctaHeadline, ctaUrl, isVertical, durationInFrames }) => {
	const frame = useCurrentFrame();
	const fadeIn = interpolate(frame, [0, 8], [0.72, 1], {
		easing: Easing.out(Easing.cubic),
		extrapolateRight: "clamp",
	});
	const drift = interpolate(frame, [0, durationInFrames], [0, 1], { extrapolateRight: "clamp" });
	const cardScale = 1 + drift * 0.035;

	return (
		<AbsoluteFill
			style={{
				background: "radial-gradient(circle at 50% 35%, #222532 0%, #121319 75%)",
				opacity: fadeIn,
				display: "flex",
				flexDirection: "column",
				justifyContent: "space-between",
				alignItems: "center",
				padding: isVertical ? "210px 72px 370px 72px" : "48px 88px 54px 88px",
			}}
		>
			{/* Honest 3D preview pill per handoff */}
			<div
				style={{
					display: "inline-flex",
					alignItems: "center",
					gap: 10,
					padding: "8px 18px",
					borderRadius: 999,
					background: "rgba(255, 255, 255, 0.07)",
					border: "1px solid rgba(255, 255, 255, 0.14)",
					fontFamily: '"Inter", "SF Pro Display", -apple-system, sans-serif',
					fontSize: isVertical ? 22 : 17,
					fontWeight: 600,
					color: "#C6C9D6",
				}}
			>
				<span
					style={{
						width: 9,
						height: 9,
						borderRadius: "50%",
						background: "#F47A28",
					}}
				/>
				Bản xem trước 3D · Mica trong 3 mm in 2 mặt
			</div>

			{/* Side-by-side (desktop) or stacked (mobile) real 3/4 oblique 3D studio renders */}
			<div
				style={{
					display: "flex",
					flexDirection: isVertical ? "column" : "row",
					gap: isVertical ? 28 : 36,
					width: "100%",
					flex: 1,
					minHeight: 0,
					alignItems: "center",
					justifyContent: "center",
					margin: isVertical ? "28px 0" : "24px 0",
				}}
			>
				{[
					{ src: heroDesign1File, label: "Ăn ngon ngủ kỹ chạy đều · Khoen vàng" },
					{ src: heroDesign2File, label: "Chạy bộ nên người · Khoen bạc" },
				].map((item, idx) => (
					<div
						key={item.label}
						style={{
							flex: 1,
							width: isVertical ? "100%" : "auto",
							height: isVertical ? "46%" : "100%",
							maxHeight: isVertical ? 470 : 650,
							borderRadius: 24,
							overflow: "hidden",
							position: "relative",
							border: "1px solid rgba(255, 255, 255, 0.12)",
							background: "#17181e",
							boxShadow: "0 20px 56px rgba(0, 0, 0, 0.45)",
							transform: `translateY(${idx === 0 ? -drift * 6 : drift * 6}px)`,
						}}
					>
						<Img
							src={staticFile(item.src)}
							style={{
								width: "100%",
								height: "100%",
								objectFit: "cover",
								transform: `scale(${cardScale})`,
							}}
						/>
						<div
							style={{
								position: "absolute",
								bottom: 18,
								left: 20,
								padding: "7px 14px",
								borderRadius: 10,
								background: "rgba(16, 17, 22, 0.78)",
								border: "1px solid rgba(255, 255, 255, 0.12)",
								fontFamily: '"Inter", "SF Pro Display", -apple-system, sans-serif',
								fontSize: isVertical ? 21 : 17,
								fontWeight: 600,
								color: "#F3F4F8",
							}}
						>
							{item.label}
						</div>
					</div>
				))}
			</div>

			{/* Crisp CTA + URL held >= 3.0s */}
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					gap: 10,
					textAlign: "center",
				}}
			>
				<div
					style={{
						fontFamily: '"Inter", "SF Pro Display", -apple-system, sans-serif',
						fontSize: isVertical ? 46 : 42,
						fontWeight: 800,
						color: "#FFFFFF",
						letterSpacing: "-0.02em",
						lineHeight: 1.15,
					}}
				>
					{ctaHeadline}
				</div>
				<div
					style={{
						padding: isVertical ? "12px 28px" : "10px 26px",
						borderRadius: 999,
						background: "#F47A28",
						color: "#111217",
						fontFamily: '"Inter", "SF Pro Display", -apple-system, sans-serif',
						fontSize: isVertical ? 30 : 26,
						fontWeight: 800,
						letterSpacing: "-0.01em",
						boxShadow: "0 10px 30px rgba(244, 122, 40, 0.35)",
					}}
				>
					{ctaUrl}
				</div>
			</div>
		</AbsoluteFill>
	);
};

export const FullShowcase: React.FC<FullShowcaseProps> = ({ timeline, take1Events, take2Events }) => {
	const isVertical = timeline.profile === "vertical";

	return (
		<AbsoluteFill style={{ backgroundColor: "#14151b" }}>
			{timeline.beats.map((beat) => (
				<Sequence
					key={beat.id}
					from={beat.outStartFrame}
					durationInFrames={beat.durationInFrames}
					premountFor={15}
				>
					<BeatStage
						beat={beat}
						videoFile={beat.take === "take1" ? timeline.take1File : timeline.take2File}
						syncFrame={beat.take === "take1" ? timeline.take1SyncFrame : timeline.take2SyncFrame}
						eventsLog={beat.take === "take1" ? take1Events : take2Events}
						isVertical={isVertical}
					/>
				</Sequence>
			))}

			<Sequence
				from={timeline.proofBeat.outStartFrame}
				durationInFrames={timeline.proofBeat.durationInFrames}
				premountFor={10}
			>
				<ProofShowcaseBeat
					proofImageFile={timeline.proofImageFile}
					isVertical={isVertical}
					durationInFrames={timeline.proofBeat.durationInFrames}
				/>
			</Sequence>

			<Sequence
				from={timeline.finaleBeat.outStartFrame}
				durationInFrames={timeline.finaleBeat.durationInFrames}
				premountFor={10}
			>
				<Finale3DShowcase
					heroDesign1File={timeline.heroDesign1File}
					heroDesign2File={timeline.heroDesign2File}
					ctaHeadline={timeline.ctaHeadline}
					ctaUrl={timeline.ctaUrl}
					isVertical={isVertical}
					durationInFrames={timeline.finaleBeat.durationInFrames}
				/>
			</Sequence>
		</AbsoluteFill>
	);
};
