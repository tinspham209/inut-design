import React from "react";
import {
	AbsoluteFill,
	Audio,
	Easing,
	Img,
	interpolate,
	staticFile,
	useCurrentFrame,
	useVideoConfig,
} from "remotion";

type AlignmentMetrics = {
	A: {
		imageSize: { width: number; height: number };
		bbox: { width: number; height: number };
		boxCenter: { x: number; y: number };
		scaleToB: number;
	};
	B: {
		imageSize: { width: number; height: number };
		bbox: { width: number; height: number };
		boxCenter: { x: number; y: number };
	};
	C: {
		imageSize: { width: number; height: number };
		bbox: { width: number; height: number };
		boxCenter: { x: number; y: number };
		scaleToB: number;
	};
};

type CaptureManifest = {
	selectorBox: { width: number; height: number };
	ring7RelativeToSelector: { cxRatio: number; cyRatio: number };
};

type LayoutConfig = {
	width: number;
	height: number;
	artworkCenterRatio: [number, number];
	printedWidthRatio: number;
	selectorBox: {
		centerXRatio: number;
		topYRatio: number;
		widthRatio: number;
	};
	captionTopYRatio: number;
};

export type V2Timeline = {
	version: number;
	fps: number;
	durationInFrames: number;
	proofDurationInFrames: number;
	assets: {
		stateA: string;
		stateB: string;
		stateC: string;
		selectorBefore: string;
		selectorAfter: string;
		tiltPrefix: string;
		tiltCount: number;
		audioFile?: string;
	};
	layouts: {
		vertical: LayoutConfig;
		horizontal: LayoutConfig;
	};
	beats: {
		flatEnd: number;
		revealStart: number;
		revealFadeFrames: number;
		silverEnd: number;
		selectorStart: number;
		selectorFadeInFrames: number;
		cursorMoveStart: number;
		cursorClickFrame: number;
		goldSwapFrame: number;
		selectorEnd: number;
		selectorFadeOutStart: number;
		selectorFadeOutEnd: number;
		tiltForwardStart: number;
		tiltForwardEnd: number;
		tiltReturnStart: number;
		tiltReturnEnd: number;
		tiltRestEnd: number;
		ctaStart: number;
		ctaEnd: number;
	};
	captions: Array<{
		id: string;
		from: number;
		to: number;
		line1: string;
		line2?: string;
		holdToEnd?: boolean;
	}>;
};

export type ShowcaseV2Props = {
	profile: "vertical" | "horizontal";
	timeline: V2Timeline;
	alignment: AlignmentMetrics;
	manifest: CaptureManifest;
};

/**
 * Places an image so its measured printed-artwork center lands at exact (targetX, targetY)
 * with printed-artwork width = targetPrintedWidthPx. Guarantees 0.0px centroid drift across A, B, C, D.
 */
function computeLockedImageStyle(
	imgSize: { width: number; height: number },
	artCenter: { x: number; y: number },
	artWidthPx: number,
	targetCenterX: number,
	targetCenterY: number,
	targetPrintedWidthPx: number
): React.CSSProperties {
	const scale = targetPrintedWidthPx / artWidthPx;
	const renderW = imgSize.width * scale;
	const renderH = imgSize.height * scale;
	const left = targetCenterX - artCenter.x * scale;
	const top = targetCenterY - artCenter.y * scale;
	return {
		position: "absolute",
		left,
		top,
		width: renderW,
		height: renderH,
		maxWidth: "none",
		maxHeight: "none",
		display: "block",
		pointerEvents: "none",
	};
}

const MinimalPointer: React.FC<{ x: number; y: number; pressed: boolean; opacity: number }> = ({
	x,
	y,
	pressed,
	opacity,
}) => {
	if (opacity <= 0.01) return null;
	return (
		<div
			style={{
				position: "absolute",
				left: x,
				top: y,
				transform: `translate(-4px, -3px) scale(${pressed ? 0.9 : 1})`,
				transformOrigin: "4px 3px",
				opacity,
				pointerEvents: "none",
				zIndex: 40,
				filter: "drop-shadow(0 3px 6px rgba(0, 0, 0, 0.5))",
			}}
		>
			<svg width="28" height="32" viewBox="0 0 28 32" fill="none">
				<path
					d="M3 2L3 24.5L9.2 18.8L13.8 28.5L17.4 26.8L12.8 17.2L21.5 17.2L3 2Z"
					fill="#FFFFFF"
					stroke="#111217"
					strokeWidth="2.2"
					strokeLinejoin="round"
				/>
			</svg>
		</div>
	);
};

export const ShowcaseV2: React.FC<ShowcaseV2Props> = ({
	profile,
	timeline,
	alignment,
	manifest,
}) => {
	const frame = useCurrentFrame();
	const { width, height } = useVideoConfig();
	const layout = timeline.layouts[profile];
	const b = timeline.beats;
	const isVertical = profile === "vertical";

	const targetCenterX = width * layout.artworkCenterRatio[0];
	const targetCenterY = height * layout.artworkCenterRatio[1];
	const targetPrintedW = width * layout.printedWidthRatio;

	// Exact locked placement styles for A, B, and C/D
	const styleA = computeLockedImageStyle(
		alignment.A.imageSize,
		alignment.A.boxCenter,
		alignment.A.bbox.width,
		targetCenterX,
		targetCenterY,
		targetPrintedW
	);
	const styleB = computeLockedImageStyle(
		alignment.B.imageSize,
		alignment.B.boxCenter,
		alignment.B.bbox.width,
		targetCenterX,
		targetCenterY,
		targetPrintedW
	);
	const styleC = computeLockedImageStyle(
		alignment.C.imageSize,
		alignment.C.boxCenter,
		alignment.C.bbox.width,
		targetCenterX,
		targetCenterY,
		targetPrintedW
	);

	// Determine active product layer(s)
	// 000-059: Pure Flat A
	// 060-067: 8-frame clean reveal of 3D Silver B over locked A
	// 068-195: Pure 3D Silver B
	// 196-251: Hard cut to Pure 3D Gold C (zero double-ring ghosting!)
	// 252-299: Tilt forward tilt-00..tilt-47
	// 300-347: Tilt return tilt-47..tilt-00
	// 348-449: Pure 3D Gold C (identical to tilt-00)
	const showA = frame < b.revealStart + b.revealFadeFrames;
	const showB = frame >= b.revealStart && frame < b.goldSwapFrame;
	const bOpacity =
		frame < b.revealStart
			? 0
			: frame < b.revealStart + b.revealFadeFrames
				? interpolate(frame, [b.revealStart, b.revealStart + b.revealFadeFrames - 1], [0, 1], {
						easing: Easing.out(Easing.cubic),
						extrapolateLeft: "clamp",
						extrapolateRight: "clamp",
					})
				: 1;

	const showGoldOrTilt = frame >= b.goldSwapFrame;
	let activeGoldSrc = timeline.assets.stateC;
	if (frame >= b.tiltForwardStart && frame <= b.tiltForwardEnd) {
		const span = Math.max(1, b.tiltForwardEnd - b.tiltForwardStart);
		const idx = Math.min(
			timeline.assets.tiltCount - 1,
			Math.round(((frame - b.tiltForwardStart) / span) * (timeline.assets.tiltCount - 1))
		);
		activeGoldSrc = `${timeline.assets.tiltPrefix}${String(idx).padStart(2, "0")}.png`;
	} else if (frame >= b.tiltReturnStart && frame <= b.tiltReturnEnd) {
		const span = Math.max(1, b.tiltReturnEnd - b.tiltReturnStart);
		const idx = Math.max(
			0,
			Math.round((1 - (frame - b.tiltReturnStart) / span) * (timeline.assets.tiltCount - 1))
		);
		activeGoldSrc = `${timeline.assets.tiltPrefix}${String(idx).padStart(2, "0")}.png`;
	}

	// Real Builder Khoen selector crop placement & opacity (150..251)
	const selectorW = width * layout.selectorBox.widthRatio;
	const selectorAspect = manifest.selectorBox.width / manifest.selectorBox.height;
	const selectorH = selectorW / selectorAspect;
	const selectorLeft = width * layout.selectorBox.centerXRatio - selectorW / 2;
	const selectorTop = height * layout.selectorBox.topYRatio;

	let selectorOpacity = 0;
	if (frame >= b.selectorStart && frame <= b.selectorFadeOutEnd) {
		if (frame < b.selectorStart + b.selectorFadeInFrames) {
			selectorOpacity = interpolate(
				frame,
				[b.selectorStart, b.selectorStart + b.selectorFadeInFrames],
				[0, 1],
				{ extrapolateLeft: "clamp", extrapolateRight: "clamp" }
			);
		} else if (frame >= b.selectorFadeOutStart) {
			selectorOpacity = interpolate(
				frame,
				[b.selectorFadeOutStart, b.selectorFadeOutEnd],
				[1, 0],
				{ extrapolateLeft: "clamp", extrapolateRight: "clamp" }
			);
		} else {
			selectorOpacity = 1;
		}
	}

	// Single clean cursor path to Móc 7 (click at f195, swap at f196)
	const ring7TargetX = selectorLeft + selectorW * manifest.ring7RelativeToSelector.cxRatio;
	const ring7TargetY = selectorTop + selectorH * manifest.ring7RelativeToSelector.cyRatio;
	const cursorStartX = isVertical ? selectorLeft + selectorW * 0.14 : selectorLeft + selectorW * 0.12;
	const cursorStartY = selectorTop + selectorH * 0.85;

	const cursorProgress = interpolate(
		frame,
		[b.cursorMoveStart, b.cursorClickFrame - 3],
		[0, 1],
		{
			easing: Easing.inOut(Easing.cubic),
			extrapolateLeft: "clamp",
			extrapolateRight: "clamp",
		}
	);
	const cursorX = cursorStartX + (ring7TargetX - cursorStartX) * cursorProgress;
	const cursorY = cursorStartY + (ring7TargetY - cursorStartY) * cursorProgress;
	const cursorPressed = frame === b.cursorClickFrame;

	// Fixed-position caption with 6-frame fade in / fade out, never overlapping
	const activeCaption = timeline.captions.find((c) => frame >= c.from && frame <= c.to);
	let captionOpacity = 0;
	if (activeCaption) {
		const fadeIn = interpolate(frame, [activeCaption.from, activeCaption.from + 6], [0, 1], {
			extrapolateLeft: "clamp",
			extrapolateRight: "clamp",
		});
		const fadeOut = activeCaption.holdToEnd
			? 1
			: interpolate(frame, [activeCaption.to - 6, activeCaption.to], [1, 0], {
					extrapolateLeft: "clamp",
					extrapolateRight: "clamp",
				});
		captionOpacity = Math.min(fadeIn, fadeOut);
	}

	return (
		<AbsoluteFill
			style={{
				backgroundColor: "#17181e",
				backgroundImage:
					"linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)",
				backgroundSize: "36px 36px",
				overflow: "hidden",
			}}
		>
			{timeline.assets.audioFile && <Audio src={staticFile(timeline.assets.audioFile)} />}
			{/* Layer 1: Flat Artwork A (000..067, locked to printed bowl center) */}
			{showA && (
				<Img
					src={staticFile(timeline.assets.stateA)}
					style={{
						...styleA,
						zIndex: 10,
					}}
				/>
			)}

			{/* Layer 2: 3D Silver Ball-Chain B (060..195, locked to printed bowl center) */}
			{showB && (
				<Img
					src={staticFile(timeline.assets.stateB)}
					style={{
						...styleB,
						opacity: bOpacity,
						zIndex: 12,
					}}
				/>
			)}

			{/* Layer 3: 3D Gold Split-Ring C & 22° Tilt Sequence D (196..449, locked to printed bowl center) */}
			{showGoldOrTilt && (
				<Img
					src={staticFile(activeGoldSrc)}
					style={{
						...styleC,
						zIndex: 14,
					}}
				/>
			)}

			{/* Layer 4: Real Builder Khoen Selector UI Card (150..251, never moves or zooms) */}
			{selectorOpacity > 0.01 && (
				<div
					style={{
						position: "absolute",
						left: selectorLeft,
						top: selectorTop,
						width: selectorW,
						height: selectorH,
						opacity: selectorOpacity,
						padding: isVertical ? 18 : 14,
						boxSizing: "content-box",
						marginLeft: isVertical ? -18 : -14,
						marginTop: isVertical ? -18 : -14,
						borderRadius: 18,
						background: "#191a20",
						border: "1px solid #32343f",
						boxShadow: "0 18px 44px rgba(0, 0, 0, 0.45)",
						zIndex: 25,
					}}
				>
					<Img
						src={staticFile(
							frame >= b.goldSwapFrame
								? timeline.assets.selectorAfter
								: timeline.assets.selectorBefore
						)}
						style={{
							width: "100%",
							height: "100%",
							objectFit: "contain",
							display: "block",
						}}
					/>
				</div>
			)}

			{/* Layer 5: Minimal Pointer (150..251, single smooth path to Móc 7) */}
			{selectorOpacity > 0.01 && (
				<MinimalPointer
					x={cursorX}
					y={cursorY}
					pressed={cursorPressed}
					opacity={selectorOpacity}
				/>
			)}

			{/* Layer 6: Fixed-Position Story Caption & Final CTA (outside any transform, max 2 lines) */}
			{activeCaption && captionOpacity > 0.01 && (
				<div
					style={{
						position: "absolute",
						top: height * layout.captionTopYRatio,
						left: isVertical ? width * 0.08 : width * layout.artworkCenterRatio[0] - width * 0.34,
						width: isVertical ? width * 0.80 : width * 0.68,
						textAlign: "center",
						opacity: captionOpacity,
						pointerEvents: "none",
						zIndex: 50,
						display: "flex",
						flexDirection: "column",
						alignItems: "center",
						gap: isVertical ? 14 : 10,
					}}
				>
					<div
						style={{
							fontFamily: '"Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, sans-serif',
							fontSize: isVertical ? 44 : 38,
							fontWeight: 700,
							color: "#F5F6FA",
							letterSpacing: "-0.02em",
							lineHeight: 1.22,
							textShadow: "0 2px 16px rgba(0, 0, 0, 0.45)",
						}}
					>
						{activeCaption.line1}
					</div>
					{activeCaption.line2 && (
						<div
							style={{
								padding: isVertical ? "10px 26px" : "8px 22px",
								borderRadius: 999,
								background: "#F47A28",
								color: "#111217",
								fontFamily: '"Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, sans-serif',
								fontSize: isVertical ? 30 : 26,
								fontWeight: 800,
								letterSpacing: "-0.01em",
								boxShadow: "0 8px 24px rgba(244, 122, 40, 0.32)",
							}}
						>
							{activeCaption.line2}
						</div>
					)}
				</div>
			)}
		</AbsoluteFill>
	);
};
