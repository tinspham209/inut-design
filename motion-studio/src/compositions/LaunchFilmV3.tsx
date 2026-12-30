import React from "react";
import {
	AbsoluteFill,
	Audio,
	Easing,
	Img,
	interpolate,
	interpolateColors,
	staticFile,
	useCurrentFrame,
	useVideoConfig,
} from "remotion";

type BibMetrics = {
	imageSize: { width: number; height: number };
	bbox: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
	center: { x: number; y: number };
};

type V3Alignment = {
	flat5k: BibMetrics;
	silver: BibMetrics;
	gold: BibMetrics;
	back180: BibMetrics;
};

type V3Manifest = {
	selectorBox: { width: number; height: number };
	ring7RelativeToSelector: { cxRatio: number; cyRatio: number };
	backPanelBox: { width: number; height: number };
	uploadBackRelative: { cxRatio: number; cyRatio: number };
};

export type V3Timeline = {
	version: number;
	fps: number;
	durationInFrames: number;
	width: number;
	height: number;
	assets: {
		flat5k: string;
		silverFront: string;
		goldFrontSingle: string;
		goldFront: string;
		orbitPrefix: string;
		orbitCount: number;
		friendCoffee: string;
		friendBanhmi: string;
		uiTopbar: string;
		uiBuilderDesktop: string;
		uiPanelImage: string;
		uiSelectorBefore: string;
		uiSelectorAfter: string;
		uiBackPanel: string;
		audioVoiced: string;
		audioClean: string;
	};
	copy: {
		openingA: string;
		openingB: string;
		introBadge: string;
		introTitle: string;
		borderTitle: string;
		ringTitle: string;
		backTitle: string;
		suspenseTitle: string;
		crewTitle: string;
		previewBadge: string;
		ctaLine1: string;
		ctaUrl: string;
	};
	beats: {
		openingEnd: number;
		introStart: number;
		introEnd: number;
		borderStart: number;
		borderEnd: number;
		ringStart: number;
		ringClickFrame: number;
		ringSwapFrame: number;
		ringEnd: number;
		backStart: number;
		backDropFrame: number;
		backEnd: number;
		suspenseStart: number;
		suspenseTurnStart: number;
		suspenseEnd: number;
		revealStart: number;
		revealLandFrame: number;
		revealEnd: number;
		crewStart: number;
		coffeeEnterFrame: number;
		banhmiEnterFrame: number;
		crewEnd: number;
		ctaStart: number;
		loopStartFrame: number;
		ctaEnd: number;
	};
};

export type LaunchFilmV3Props = {
	openingVariant: "A" | "B";
	audioMode: "voiced" | "voiced-thao" | "clean" | "silent";
	startFrameOffset?: number;
	timeline: V3Timeline;
	alignment: V3Alignment;
	manifest: V3Manifest;
};

const FONT_STACK = '"Be Vietnam Pro", "SF Pro Display", -apple-system, BlinkMacSystemFont, sans-serif';

function lockedStyle(
	m: BibMetrics,
	targetCenterX: number,
	targetCenterY: number,
	targetBibWidthPx: number
): React.CSSProperties {
	const scale = targetBibWidthPx / m.bbox.width;
	return {
		position: "absolute",
		left: targetCenterX - m.center.x * scale,
		top: targetCenterY - m.center.y * scale,
		width: m.imageSize.width * scale,
		height: m.imageSize.height * scale,
		maxWidth: "none",
		maxHeight: "none",
		display: "block",
		pointerEvents: "none",
	};
}

function orbitFileForAngleDeg(prefix: string, deg: number, count: number): string {
	const clamped = Math.max(0, Math.min(180, deg));
	const idx = Math.round((clamped / 180) * (count - 1));
	return `${prefix}${String(idx).padStart(3, "0")}.png`;
}

const CleanPointer: React.FC<{ x: number; y: number; pressed: boolean; opacity: number }> = ({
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
				transform: `translate(-4px, -3px) scale(${pressed ? 0.88 : 1})`,
				transformOrigin: "4px 3px",
				opacity,
				zIndex: 60,
				pointerEvents: "none",
				filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.45))",
			}}
		>
			<svg width="32" height="36" viewBox="0 0 28 32" fill="none">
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

export const LaunchFilmV3: React.FC<LaunchFilmV3Props> = ({
	openingVariant,
	audioMode,
	startFrameOffset = 0,
	timeline,
	alignment,
	manifest,
}) => {
	const rawFrame = useCurrentFrame();
	const frame = rawFrame + startFrameOffset;
	const { width, height } = useVideoConfig();
	const b = timeline.beats;
	const a = timeline.assets;
	const c = timeline.copy;

	// Master bib placement: 60% of 1080 = 648px wide, anchored at (540, 1125)
	// Leaves crisp open air above the top ring for headlines (y=125..215) AND below for UI cards (y>=1405)!
	const BASE_CX = width * 0.5;
	const BASE_CY = height * 0.585;
	const BASE_BIB_W = width * 0.60;
	const BASE_BIB_H = BASE_BIB_W * (alignment.gold.bbox.height / alignment.gold.bbox.width);

	// Warm cream background transition right as VÌ TÔ MÌ NÀY lands at f556..568, returning to dark at loop end f886..899
	const creamFactor =
		frame < 554
			? 0
			: frame < 568
				? interpolate(frame, [554, 568], [0, 1], { easing: Easing.out(Easing.cubic) })
				: frame < b.loopStartFrame
					? 1
					: interpolate(frame, [b.loopStartFrame, b.ctaEnd], [1, 0], {
							extrapolateLeft: "clamp",
							extrapolateRight: "clamp",
						});

	const stageBg = interpolateColors(creamFactor, [0, 1], ["#15161c", "#F6ECDA"]);

	// =========================================================================
	// BEAT 1 (000..074): OPENING HOOK (Variant A vs Variant B)
	// =========================================================================
	const isOpening = frame <= b.openingEnd;
	let openingScale = 1;
	let openingAngle = 0;
	let openingCenterY = BASE_CY;
	if (isOpening) {
		if (openingVariant === "A") {
			// Frame 0: macro 5K fills screen -> rapid 0.6s pull-back (f0..18) -> turn 0°->65° (f22..74)
			openingScale = interpolate(frame, [0, 18], [1.92, 1.0], {
				easing: Easing.out(Easing.cubic),
				extrapolateRight: "clamp",
			});
			openingCenterY = interpolate(frame, [0, 18], [height * 0.49, BASE_CY], {
				easing: Easing.out(Easing.cubic),
				extrapolateRight: "clamp",
			});
			openingAngle = interpolate(frame, [22, 74], [0, 65], {
				easing: Easing.inOut(Easing.quad),
				extrapolateLeft: "clamp",
				extrapolateRight: "clamp",
			});
		} else {
			// Variant B: starts mid-suspense turn (22°->65°) with tighter pull-back
			openingScale = interpolate(frame, [0, 20], [1.38, 1.0], {
				easing: Easing.out(Easing.cubic),
				extrapolateRight: "clamp",
			});
			openingAngle = interpolate(frame, [0, 74], [22, 65], {
				easing: Easing.inOut(Easing.quad),
				extrapolateLeft: "clamp",
				extrapolateRight: "clamp",
			});
		}
	}

	// =========================================================================
	// BEAT 2 (075..149): PRODUCT INTRO — REAL BUILDER UI + FILE DROP
	// =========================================================================
	const isIntro = frame >= b.introStart && frame <= b.introEnd;
	const introLocal = frame - b.introStart;
	const fileDropDone = introLocal >= 22;
	const dropProgress = interpolate(introLocal, [2, 20], [0, 1], {
		easing: Easing.out(Easing.cubic),
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

	// =========================================================================
	// BEAT 3 (150..239): DIE-CUT ORANGE TRACE -> CLEAR MICA + SILVER REVEAL
	// =========================================================================
	const isBorder = frame >= b.borderStart && frame <= b.borderEnd;
	const borderLocal = frame - b.borderStart;
	const traceProgress = interpolate(borderLocal, [8, 62], [0, 1], {
		easing: Easing.inOut(Easing.cubic),
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	const traceFadeOut = interpolate(borderLocal, [60, 72], [1, 0], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	const micaRevealOpacity = interpolate(borderLocal, [58, 68], [0, 1], {
		easing: Easing.out(Easing.cubic),
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

	// =========================================================================
	// BEAT 4 (240..329): RING SWITCH (SILVER -> GOLD AT f286, CLICK AT f285)
	// =========================================================================
	const isRing = frame >= b.ringStart && frame <= b.ringEnd;
	const ringSelectorOpacity = isRing
		? Math.min(
				interpolate(frame, [b.ringStart, b.ringStart + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
				interpolate(frame, [b.ringEnd - 8, b.ringEnd], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
			)
		: 0;
	const ringSelW = width * 0.72;
	const ringSelH = ringSelW / (manifest.selectorBox.width / manifest.selectorBox.height);
	const ringSelLeft = (width - ringSelW) / 2;
	const ringSelTop = height * 0.74;
	const ring7X = ringSelLeft + ringSelW * manifest.ring7RelativeToSelector.cxRatio;
	const ring7Y = ringSelTop + ringSelH * manifest.ring7RelativeToSelector.cyRatio;
	const ringCursorP = interpolate(frame, [b.ringStart + 10, b.ringClickFrame - 3], [0, 1], {
		easing: Easing.inOut(Easing.cubic),
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	const ringCursorX = ringSelLeft + ringSelW * 0.14 + (ring7X - (ringSelLeft + ringSelW * 0.14)) * ringCursorP;
	const ringCursorY = ringSelTop + ringSelH * 0.84 + (ring7Y - (ringSelTop + ringSelH * 0.84)) * ringCursorP;

	// =========================================================================
	// BEAT 5 (330..449): REAL MẶT SAU PANEL + NEUTRAL B.PNG DROP (NO SPOILER!)
	// =========================================================================
	const isBack = frame >= b.backStart && frame <= b.backEnd;
	const backPanelOpacity = isBack
		? Math.min(
				interpolate(frame, [b.backStart, b.backStart + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
				interpolate(frame, [b.backEnd - 8, b.backEnd], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
			)
		: 0;
	const backPanelW = width * 0.66;
	const backPanelH = backPanelW / (manifest.backPanelBox.width / manifest.backPanelBox.height);
	const backPanelLeft = (width - backPanelW) / 2;
	const backPanelTop = height * 0.725;
	const uploadBackX = backPanelLeft + backPanelW * manifest.uploadBackRelative.cxRatio;
	const uploadBackY = backPanelTop + backPanelH * manifest.uploadBackRelative.cyRatio;
	const bFileProgress = interpolate(frame, [b.backStart + 26, b.backDropFrame - 4], [0, 1], {
		easing: Easing.inOut(Easing.cubic),
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	const bFileStartX = width * 0.80;
	const bFileStartY = height * 0.84;
	const bFileX = bFileStartX + (uploadBackX - bFileStartX) * bFileProgress;
	const bFileY = bFileStartY + (uploadBackY - bFileStartY) * bFileProgress;
	const bFileDropped = frame >= b.backDropFrame;

	// =========================================================================
	// BEAT 6 & 7 (450..644): CONTINUOUS VELOCITY 0° -> 65° -> 180° FLIP!
	// Zero velocity stall across f539 -> f540!
	// =========================================================================
	const isSuspenseOrReveal = frame >= b.suspenseStart && frame <= b.revealEnd;
	let heroFlipAngle = 0;
	if (frame >= b.suspenseTurnStart && frame <= b.suspenseEnd) {
		// f495..539 (45 frames): smooth quadratic acceleration 0° -> 65° (ending with nonzero velocity!)
		const t = (frame - b.suspenseTurnStart) / (b.suspenseEnd - b.suspenseTurnStart);
		heroFlipAngle = 65 * Math.pow(t, 1.38);
	} else if (frame >= b.revealStart && frame <= b.revealLandFrame) {
		// f540..559 (20 frames = 0.66s): strictly advancing from f539 (65°) -> 180° with zero 1-frame stall!
		const t = (frame - b.revealStart + 1) / (b.revealLandFrame - b.revealStart + 1);
		const eased = 1 - Math.pow(1 - t, 1.65);
		heroFlipAngle = 65 + (180 - 65) * eased;
	} else if (frame > b.revealLandFrame) {
		heroFlipAngle = 180;
	}

	// Rising hand-drawn steam curls outside mica top corners after noodle bib lands (f562..644)
	const steamOpacity =
		frame >= 562 && frame <= b.revealEnd
			? Math.min(
					interpolate(frame, [562, 574], [0, 0.85], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
					interpolate(frame, [b.revealEnd - 10, b.revealEnd], [0.85, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
				)
			: 0;
	const steamShift = ((frame - 562) % 45) / 45;

	// =========================================================================
	// BEAT 8 & 9 (645..899): RUNNING CREW TRIANGLE + CTA + LOOP RETURN
	// =========================================================================
	const isCrewOrCta = frame >= b.crewStart;
	const pullBackP = interpolate(frame, [b.crewStart, b.crewStart + 18], [0, 1], {
		easing: Easing.out(Easing.cubic),
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	// Triangle layout with zero ring overlap: Noodle Bib apex at (540, 675, 41% width);
	// Coffee at bottom-left (290, 1215, 37% width); Banh Mi at bottom-right (790, 1215, 37% width)
	const trioNoodleW = interpolate(pullBackP, [0, 1], [BASE_BIB_W, width * 0.41]);
	const trioNoodleY = interpolate(pullBackP, [0, 1], [BASE_CY, height * 0.355]);

	const coffeeP = interpolate(frame, [b.coffeeEnterFrame, b.coffeeEnterFrame + 14], [0, 1], {
		easing: Easing.out(Easing.cubic),
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	const banhmiP = interpolate(frame, [b.banhmiEnterFrame, b.banhmiEnterFrame + 14], [0, 1], {
		easing: Easing.out(Easing.cubic),
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

	const ctaOpacity =
		frame >= b.ctaStart
			? Math.min(
					interpolate(frame, [b.ctaStart, b.ctaStart + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
					interpolate(frame, [b.loopStartFrame + 2, b.ctaEnd], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
				)
			: 0;

	// Loop-return overlay (29.5s-30.0s, f885..899): swiftly zooms back into macro 5K for seamless Reels loop!
	const loopP = interpolate(frame, [b.loopStartFrame, b.ctaEnd], [0, 1], {
		easing: Easing.inOut(Easing.cubic),
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});

	// Editorial Headline selector (single focal point per beat, 72-84px Be Vietnam Pro, safe zone)
	let topHeadline: { badge?: string; text: string; darkText: boolean; opacity: number; bottomPlacement?: boolean } | null = null;
	if (isOpening) {
		const op = Math.min(
			interpolate(frame, [4, 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
			interpolate(frame, [b.openingEnd - 6, b.openingEnd], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
		);
		topHeadline = {
			text: openingVariant === "A" ? c.openingA : c.openingB,
			darkText: false,
			opacity: op,
		};
	} else if (isIntro) {
		const op = Math.min(
			interpolate(frame, [b.introStart, b.introStart + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
			interpolate(frame, [b.introEnd - 6, b.introEnd], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
		);
		topHeadline = { badge: c.introBadge, text: c.introTitle, darkText: false, opacity: op };
	} else if (isBorder) {
		const op = Math.min(
			interpolate(frame, [b.borderStart, b.borderStart + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
			interpolate(frame, [b.borderEnd - 6, b.borderEnd], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
		);
		topHeadline = { text: c.borderTitle, darkText: false, opacity: op };
	} else if (isRing) {
		const op = Math.min(
			interpolate(frame, [b.ringStart, b.ringStart + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
			interpolate(frame, [b.ringEnd - 6, b.ringEnd], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
		);
		topHeadline = { text: c.ringTitle, darkText: false, opacity: op };
	} else if (isBack) {
		const op = Math.min(
			interpolate(frame, [b.backStart, b.backStart + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
			interpolate(frame, [b.backEnd - 6, b.backEnd], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
		);
		topHeadline = { text: c.backTitle, darkText: false, opacity: op };
	} else if (frame >= b.suspenseStart && frame <= b.suspenseEnd + 6) {
		const op = Math.min(
			interpolate(frame, [b.suspenseStart, b.suspenseStart + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
			interpolate(frame, [b.suspenseEnd - 4, b.suspenseEnd + 6], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
		);
		topHeadline = { text: c.suspenseTitle, darkText: false, opacity: op };
	} else if (frame >= b.crewStart + 4 && frame < b.ctaStart) {
		const op = Math.min(
			interpolate(frame, [b.crewStart + 4, b.crewStart + 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
			interpolate(frame, [b.ctaStart - 8, b.ctaStart], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
		);
		topHeadline = { text: c.crewTitle, darkText: true, opacity: op, bottomPlacement: true } as any;
	}

	return (
		<AbsoluteFill
			style={{
				backgroundColor: stageBg,
				backgroundImage:
					creamFactor < 0.5
						? "linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)"
						: "radial-gradient(rgba(244,122,40,0.06) 1.5px, transparent 1.5px)",
				backgroundSize: creamFactor < 0.5 ? "36px 36px" : "44px 44px",
				overflow: "hidden",
			}}
		>
			{/* Mastered Audio Track */}
			{audioMode !== "silent" && (
				<Audio
					src={staticFile(
						audioMode === "voiced-thao"
							? "v3/master-mix-voiced-thao.wav"
							: audioMode === "voiced"
								? a.audioVoiced
								: a.audioClean
					)}
					startFrom={startFrameOffset}
				/>
			)}

			{/* Subtle "Xem trước 3D" tag during finished-product showcase (18.8s..29.5s) */}
			{frame >= 564 && frame < b.loopStartFrame && (
				<div
					style={{
						position: "absolute",
						top: 165,
						right: 88,
						padding: "8px 18px",
						borderRadius: 999,
						background: "rgba(20, 21, 27, 0.08)",
						border: "1px solid rgba(20, 21, 27, 0.16)",
						fontFamily: FONT_STACK,
						fontSize: 24,
						fontWeight: 700,
						color: "#2C2E3A",
						zIndex: 45,
					}}
				>
					{c.previewBadge}
				</div>
			)}

			{/* ============================================================= */}
			{/* BEAT 1: OPENING HOOK (000..074) */}
			{/* ============================================================= */}
			{isOpening && (
				<AbsoluteFill
					style={{
						transform: `scale(${openingScale})`,
						transformOrigin: `${BASE_CX}px ${openingCenterY}px`,
					}}
				>
					<Img
						src={staticFile(orbitFileForAngleDeg(a.orbitPrefix, openingAngle, a.orbitCount))}
						style={{
							...lockedStyle(alignment.gold, BASE_CX, openingCenterY, BASE_BIB_W),
							filter: "drop-shadow(0 28px 46px rgba(0, 0, 0, 0.52))",
						}}
					/>
				</AbsoluteFill>
			)}

			{/* ============================================================= */}
			{/* BEAT 2: PRODUCT INTRO — REAL BUILDER UI + FILE DROP (075..149) */}
			{/* ============================================================= */}
			{isIntro && (
				<AbsoluteFill>
					{/* Real Builder Window Framed Cleanly inside vertical safe zone */}
					<div
						style={{
							position: "absolute",
							left: 68,
							top: 380,
							width: width - 136,
							borderRadius: 26,
							overflow: "hidden",
							background: "#14151b",
							border: "2px solid #2e303c",
							boxShadow: "0 28px 70px rgba(0, 0, 0, 0.58)",
						}}
					>
						{/* Real INUT Builder Top Bar */}
						<Img
							src={staticFile(a.uiTopbar)}
							style={{ width: "100%", height: "auto", display: "block", borderBottom: "1px solid #2a2c36" }}
						/>
						{/* Live 3D Stage area inside Builder card */}
						<div
							style={{
								position: "relative",
								width: "100%",
								height: 760,
								background: "#17181e",
								backgroundImage:
									"linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
								backgroundSize: "28px 28px",
								overflow: "hidden",
							}}
						>
							{!fileDropDone ? (
								/* Authentic drop target dashed frame */
								<div
									style={{
										position: "absolute",
										inset: 52,
										borderRadius: 22,
										border: "3px dashed #F47A28",
										background: "rgba(244, 122, 40, 0.06)",
										display: "flex",
										flexDirection: "column",
										alignItems: "center",
										justifyContent: "center",
										gap: 12,
										fontFamily: FONT_STACK,
										color: "#F5F6FA",
									}}
								>
									<div style={{ fontSize: 34, fontWeight: 700, color: "#FFAD70" }}>Thả ảnh PNG vào đây</div>
									<div style={{ fontSize: 24, color: "#9FA3B2" }}>Tự động tạo viền cắt &amp; xem trước 3D</div>
								</div>
							) : (
								<Img
									src={staticFile(a.silverFront)}
									style={{
										...lockedStyle(alignment.silver, (width - 136) / 2, 525, 395),
										opacity: interpolate(introLocal, [22, 28], [0.4, 1], { extrapolateRight: "clamp" }),
									}}
								/>
							)}
						</div>
						{/* Real Builder Control Tabs Strip */}
						<div
							style={{
								padding: "18px 22px",
								background: "#191a20",
								borderTop: "1px solid #2c2d34",
								display: "flex",
								gap: 10,
								justifyContent: "space-between",
							}}
						>
							{["Ảnh", "Kiểu cắt", "Khoen", "Mặt sau", "Mica"].map((tab, i) => (
								<div
									key={tab}
									style={{
										flex: 1,
										textAlign: "center",
										padding: "12px 0",
										borderRadius: 12,
										fontFamily: FONT_STACK,
										fontSize: 22,
										fontWeight: 700,
										background: i === 0 ? "#F47A28" : "#22242d",
										color: i === 0 ? "#101116" : "#E8E9F0",
										border: i === 0 ? "1px solid #F47A28" : "1px solid #343642",
									}}
								>
									{tab}
								</div>
							))}
						</div>
					</div>

					{/* Draggable 5K PNG card flying into real drop zone (connecting orange rim from beat 1!) */}
					{!fileDropDone && (
						<>
							<div
								style={{
									position: "absolute",
									left: interpolate(dropProgress, [0, 1], [width * 0.72, width * 0.5]) - 150,
									top: interpolate(dropProgress, [0, 1], [height * 0.76, 680]) - 112,
									width: 300,
									padding: 12,
									borderRadius: 18,
									background: "#20222b",
									border: "3px solid #F47A28",
									boxShadow: "0 20px 44px rgba(0,0,0,0.55)",
									zIndex: 55,
								}}
							>
								<Img src={staticFile(a.flat5k)} style={{ width: "100%", height: "auto", display: "block" }} />
								<div
									style={{
										marginTop: 6,
										textAlign: "center",
										fontFamily: FONT_STACK,
										fontSize: 20,
										fontWeight: 700,
										color: "#F5F6FA",
									}}
								>
									5K-finisher.png
								</div>
							</div>
							<CleanPointer
								x={interpolate(dropProgress, [0, 1], [width * 0.72, width * 0.5])}
								y={interpolate(dropProgress, [0, 1], [height * 0.76, 680])}
								pressed={true}
								opacity={1}
							/>
						</>
					)}
				</AbsoluteFill>
			)}

			{/* ============================================================= */}
			{/* BEAT 3: DIE-CUT ORANGE TRACE -> CLEAR MICA + SILVER (150..239) */}
			{/* ============================================================= */}
			{isBorder && (
				<AbsoluteFill>
					{/* Flat 5K PNG locked identically to 3D bib center */}
					{borderLocal < 70 && (
						<Img
							src={staticFile(a.flat5k)}
							style={{
								...lockedStyle(alignment.flat5k, BASE_CX, BASE_CY, BASE_BIB_W),
								zIndex: 10,
							}}
						/>
					)}

					{/* Animated Orange Die-Cut Trace Path around all 4 rounded corners + top lug */}
					{traceFadeOut > 0.01 && (
						<svg
							width={width}
							height={height}
							viewBox={`0 0 ${width} ${height}`}
							style={{ position: "absolute", inset: 0, zIndex: 18, opacity: traceFadeOut, pointerEvents: "none" }}
						>
							{(() => {
								const pad = 26;
								const rx = 44;
								const x = BASE_CX - BASE_BIB_W / 2 - pad;
								const y = BASE_CY - BASE_BIB_H / 2 - pad;
								const w = BASE_BIB_W + pad * 2;
								const h = BASE_BIB_H + pad * 2;
								const perimeter = 2 * (w + h);
								return (
									<rect
										x={x}
										y={y}
										width={w}
										height={h}
										rx={rx}
										fill="none"
										stroke="#F47A28"
										strokeWidth={10}
										strokeLinecap="round"
										strokeDasharray={perimeter}
										strokeDashoffset={perimeter * (1 - traceProgress)}
										style={{ filter: "drop-shadow(0 0 14px rgba(244, 122, 40, 0.7))" }}
									/>
								);
							})()}
						</svg>
					)}

					{/* Real 3D Silver Ball-Chain + Clear Mica revealing cleanly over exact locked bib */}
					{micaRevealOpacity > 0.01 && (
						<Img
							src={staticFile(a.silverFront)}
							style={{
								...lockedStyle(alignment.silver, BASE_CX, BASE_CY, BASE_BIB_W),
								opacity: micaRevealOpacity,
								zIndex: 14,
								filter: "drop-shadow(0 24px 40px rgba(0, 0, 0, 0.45))",
							}}
						/>
					)}
				</AbsoluteFill>
			)}

			{/* ============================================================= */}
			{/* BEAT 4: RING SWITCH (240..329, CLICK AT f285, GOLD AT f286) */}
			{/* ============================================================= */}
			{isRing && (
				<AbsoluteFill>
					<Img
						src={staticFile(frame < b.ringSwapFrame ? a.silverFront : a.goldFrontSingle)}
						style={{
							...lockedStyle(
								frame < b.ringSwapFrame ? alignment.silver : alignment.gold,
								BASE_CX,
								BASE_CY,
								BASE_BIB_W
							),
							zIndex: 14,
							filter: "drop-shadow(0 24px 40px rgba(0, 0, 0, 0.45))",
						}}
					/>

					{ringSelectorOpacity > 0.01 && (
						<>
							<div
								style={{
									position: "absolute",
									left: ringSelLeft - 18,
									top: ringSelTop - 18,
									width: ringSelW + 36,
									height: ringSelH + 36,
									padding: 18,
									borderRadius: 20,
									background: "#191a20",
									border: "1.5px solid #353744",
									boxShadow: "0 20px 48px rgba(0,0,0,0.5)",
									opacity: ringSelectorOpacity,
									zIndex: 30,
								}}
							>
								<Img
									src={staticFile(frame < b.ringSwapFrame ? a.uiSelectorBefore : a.uiSelectorAfter)}
									style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
								/>
							</div>
							<CleanPointer
								x={ringCursorX}
								y={ringCursorY}
								pressed={frame === b.ringClickFrame}
								opacity={ringSelectorOpacity}
							/>
						</>
					)}
				</AbsoluteFill>
			)}

			{/* ============================================================= */}
			{/* BEAT 5: REAL MẶT SAU PANEL + NEUTRAL B.PNG DROP (330..449) */}
			{/* ============================================================= */}
			{isBack && (
				<AbsoluteFill>
					<Img
						src={staticFile(a.goldFront)}
						style={{
							...lockedStyle(alignment.gold, BASE_CX, BASE_CY, BASE_BIB_W),
							zIndex: 14,
							filter: "drop-shadow(0 24px 40px rgba(0, 0, 0, 0.45))",
						}}
					/>

					{backPanelOpacity > 0.01 && (
						<div
							style={{
								position: "absolute",
								left: backPanelLeft - 14,
								top: backPanelTop - 14,
								width: backPanelW + 28,
								padding: 14,
								borderRadius: 20,
								background: "#191a20",
								border: bFileDropped ? "2px solid #F47A28" : "1.5px solid #353744",
								boxShadow: "0 20px 48px rgba(0,0,0,0.52)",
								opacity: backPanelOpacity,
								zIndex: 30,
							}}
						>
							<div style={{ position: "relative" }}>
								<Img
									src={staticFile(a.uiBackPanel)}
									style={{ width: "100%", height: "auto", borderRadius: 12, display: "block" }}
								/>
								{bFileDropped && (
									<div
										style={{
											position: "absolute",
											left: 12,
											right: 12,
											bottom: 12,
											padding: "12px 18px",
											borderRadius: 12,
											background: "rgba(24, 25, 32, 0.94)",
											border: "2px solid #F47A28",
											display: "flex",
											alignItems: "center",
											justifyContent: "space-between",
											fontFamily: FONT_STACK,
											fontSize: 24,
											fontWeight: 800,
											color: "#FFD7B5",
											boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
										}}
									>
										<span>B.png</span>
										<span>Đã gắn mặt sau ✓</span>
									</div>
								)}
							</div>
						</div>
					)}

					{/* Neutral B.png file chip (zero spoiler!) flying to "+ Tải ảnh mặt sau" */}
					{!bFileDropped && backPanelOpacity > 0.5 && (
						<>
							<div
								style={{
									position: "absolute",
									left: bFileX - 96,
									top: bFileY - 38,
									padding: "14px 26px",
									borderRadius: 14,
									background: "#252734",
									border: "2.5px solid #F47A28",
									boxShadow: "0 16px 34px rgba(0,0,0,0.55)",
									fontFamily: FONT_STACK,
									fontSize: 28,
									fontWeight: 800,
									color: "#FFFFFF",
									zIndex: 55,
									display: "flex",
									alignItems: "center",
									gap: 10,
								}}
							>
								<span
									style={{
										width: 14,
										height: 14,
										borderRadius: 4,
										background: "#F47A28",
										display: "inline-block",
									}}
								/>
								B.png
							</div>
							<CleanPointer x={bFileX + 42} y={bFileY + 14} pressed={true} opacity={1} />
						</>
					)}
				</AbsoluteFill>
			)}

			{/* ============================================================= */}
			{/* BEAT 6 & 7: SUSPENSE TURN (0°->65°) + PAYOFF FLIP (65°->180°) */}
			{/* ============================================================= */}
			{isSuspenseOrReveal && (
				<AbsoluteFill>
					<Img
						src={staticFile(orbitFileForAngleDeg(a.orbitPrefix, heroFlipAngle, a.orbitCount))}
						style={{
							...lockedStyle(alignment.gold, BASE_CX, BASE_CY, BASE_BIB_W),
							zIndex: 14,
							filter:
								creamFactor > 0.5
									? "drop-shadow(0 28px 38px rgba(45, 32, 16, 0.22))"
									: "drop-shadow(0 28px 46px rgba(0, 0, 0, 0.52))",
						}}
					/>

					{/* Two hand-drawn rising steam curls OUTSIDE the mica top corners after noodle lands */}
					{steamOpacity > 0.01 && (
						<svg
							width={width}
							height={height}
							viewBox={`0 0 ${width} ${height}`}
							style={{ position: "absolute", inset: 0, zIndex: 25, opacity: steamOpacity, pointerEvents: "none" }}
						>
							<g
								stroke="#F47A28"
								strokeWidth="9"
								strokeLinecap="round"
								fill="none"
								transform={`translate(0, ${-steamShift * 26})`}
							>
								<path d="M 215 690 C 195 650, 235 615, 215 575" />
								<path d="M 262 665 C 245 630, 278 600, 260 562" opacity="0.65" />
								<path d="M 865 690 C 885 650, 845 615, 865 575" />
								<path d="M 818 665 C 835 630, 802 600, 820 562" opacity="0.65" />
							</g>
						</svg>
					)}
				</AbsoluteFill>
			)}

			{/* ============================================================= */}
			{/* BEAT 8 & 9: CREW TRIANGLE SHOWCASE + CTA (645..899) */}
			{/* ============================================================= */}
			{isCrewOrCta && (
				<AbsoluteFill style={{ opacity: 1 - loopP }}>
					{/* Top-Center Apex: Hero Noodle Bib */}
					<Img
						src={staticFile(orbitFileForAngleDeg(a.orbitPrefix, 180, a.orbitCount))}
						style={{
							...lockedStyle(alignment.back180, BASE_CX, trioNoodleY, trioNoodleW),
							zIndex: 20,
							filter: "drop-shadow(0 24px 34px rgba(45, 32, 16, 0.22))",
						}}
					/>

					{/* Bottom-Left: Friend 2 — VÌ LY CÀ PHÊ (Silver 3D split ring) */}
					{coffeeP > 0.01 && (
						<Img
							src={staticFile(a.friendCoffee)}
							style={{
								...lockedStyle(
									alignment.gold,
									interpolate(coffeeP, [0, 1], [-180, width * 0.275]),
									height * 0.645,
									width * 0.37
								),
								opacity: coffeeP,
								zIndex: 18,
								filter: "drop-shadow(0 22px 30px rgba(45, 32, 16, 0.2))",
							}}
						/>
					)}

					{/* Bottom-Right: Friend 3 — VÌ Ổ BÁNH MÌ (Gold 3D split ring) */}
					{banhmiP > 0.01 && (
						<Img
							src={staticFile(a.friendBanhmi)}
							style={{
								...lockedStyle(
									alignment.gold,
									interpolate(banhmiP, [0, 1], [width + 180, width * 0.725]),
									height * 0.645,
									width * 0.37
								),
								opacity: banhmiP,
								zIndex: 18,
								filter: "drop-shadow(0 22px 30px rgba(45, 32, 16, 0.2))",
							}}
						/>
					)}

					{/* High-Contrast Static CTA + URL (held >= 3.5s inside safe zone y=1415..1590!) */}
					{ctaOpacity > 0.01 && (
						<div
							style={{
								position: "absolute",
								top: 1425,
								left: 80,
								width: width - 160,
								display: "flex",
								flexDirection: "column",
								alignItems: "center",
								gap: 18,
								opacity: ctaOpacity,
								zIndex: 50,
								textAlign: "center",
							}}
						>
							<div
								style={{
									fontFamily: FONT_STACK,
									fontSize: 64,
									fontWeight: 900,
									color: "#14151B",
									letterSpacing: "-0.025em",
									lineHeight: 1.15,
								}}
							>
								{c.ctaLine1}
							</div>
							<div
								style={{
									padding: "16px 38px",
									borderRadius: 999,
									background: "#F47A28",
									color: "#FFFFFF",
									fontFamily: FONT_STACK,
									fontSize: 40,
									fontWeight: 800,
									letterSpacing: "-0.01em",
									boxShadow: "0 14px 34px rgba(244, 122, 40, 0.35)",
								}}
							>
								{c.ctaUrl}
							</div>
						</div>
					)}
				</AbsoluteFill>
			)}

			{/* Seamless Loop Return into Frame 000 Macro 5K (f885..899) */}
			{loopP > 0.01 && (
				<AbsoluteFill
					style={{
						opacity: loopP,
						transform: `scale(${interpolate(loopP, [0, 1], [1.15, openingVariant === "A" ? 1.92 : 1.38])})`,
						transformOrigin: `${BASE_CX}px ${height * 0.49}px`,
						zIndex: 70,
					}}
				>
					<Img
						src={staticFile(
							orbitFileForAngleDeg(a.orbitPrefix, openingVariant === "A" ? 0 : 22, a.orbitCount)
						)}
						style={lockedStyle(alignment.gold, BASE_CX, height * 0.49, BASE_BIB_W)}
					/>
				</AbsoluteFill>
			)}

			{/* ============================================================= */}
			{/* TOP EDITORIAL GRAPHIC TITLE (safe zone y=185..340, 72-84px) */}
			{/* ============================================================= */}
			{topHeadline && topHeadline.opacity > 0.01 && (
				<div
					style={{
						position: "absolute",
						top: topHeadline.bottomPlacement ? 1448 : 126,
						left: 80,
						width: width - 160,
						display: "flex",
						flexDirection: "column",
						alignItems: "center",
						gap: 12,
						textAlign: "center",
						opacity: topHeadline.opacity,
						zIndex: 55,
						pointerEvents: "none",
					}}
				>
					{topHeadline.badge && (
						<div
							style={{
								padding: "7px 22px",
								borderRadius: 999,
								background: "#F47A28",
								color: "#111217",
								fontFamily: FONT_STACK,
								fontSize: 30,
								fontWeight: 900,
								letterSpacing: "0.08em",
							}}
						>
							{topHeadline.badge}
						</div>
					)}
					<div
						style={{
							fontFamily: FONT_STACK,
							fontSize: topHeadline.text.length > 26 ? 60 : 72,
							fontWeight: 900,
							color: topHeadline.darkText ? "#14151B" : "#FAF5EA",
							letterSpacing: "-0.025em",
							lineHeight: 1.15,
							textShadow: topHeadline.darkText
								? "none"
								: "0 6px 26px rgba(0, 0, 0, 0.55)",
						}}
					>
						{topHeadline.text}
					</div>
				</div>
			)}
		</AbsoluteFill>
	);
};
