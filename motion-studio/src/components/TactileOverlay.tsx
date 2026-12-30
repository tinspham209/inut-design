import React from "react";
import { interpolate } from "remotion";
import type { Point2D, Rect2D } from "../lib/coords";

export const TactileCursor: React.FC<{
	point: Point2D;
	pressed: boolean;
	opacity?: number;
}> = ({ point, pressed, opacity = 0.96 }) => {
	const scale = pressed ? 0.88 : 1;
	return (
		<div
			style={{
				position: "absolute",
				left: point.x,
				top: point.y,
				transform: `translate(-4px, -3px) scale(${scale})`,
				transformOrigin: "4px 3px",
				opacity,
				pointerEvents: "none",
				zIndex: 40,
				filter: "drop-shadow(0 3px 6px rgba(0, 0, 0, 0.55))",
			}}
		>
			{pressed && (
				<div
					style={{
						position: "absolute",
						left: -12,
						top: -12,
						width: 32,
						height: 32,
						borderRadius: "50%",
						border: "2.5px solid rgba(244, 122, 40, 0.85)",
						background: "rgba(244, 122, 40, 0.16)",
					}}
				/>
			)}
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

export const ButtonHighlightRing: React.FC<{
	rect: Rect2D;
	progress: number; // 0..1 across 8-12 frames
}> = ({ rect, progress }) => {
	if (progress <= 0 || progress >= 1) return null;
	const opacity = interpolate(progress, [0, 0.2, 0.75, 1], [0, 1, 0.9, 0], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	const expand = interpolate(progress, [0, 1], [0, 6], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	return (
		<div
			style={{
				position: "absolute",
				left: rect.x - expand,
				top: rect.y - expand,
				width: rect.width + expand * 2,
				height: rect.height + expand * 2,
				borderRadius: 12,
				border: "2.5px solid #ff944d",
				boxShadow: "0 0 18px rgba(244, 122, 40, 0.55)",
				opacity,
				pointerEvents: "none",
				zIndex: 30,
			}}
		/>
	);
};

export const StoryCaption: React.FC<{
	text: string;
	subtext?: string;
	opacity: number;
	placement?: "bottom-left" | "bottom-center" | "top-center";
	compact?: boolean;
}> = ({ text, subtext, opacity, placement = "bottom-left", compact = false }) => {
	if (opacity <= 0.01) return null;

	const posStyle: React.CSSProperties =
		placement === "top-center"
			? {
					top: compact ? 165 : 52,
					left: "50%",
					transform: "translateX(-50%)",
					textAlign: "center",
					maxWidth: compact ? "82%" : "68%",
				}
			: placement === "bottom-center"
				? {
						bottom: compact ? 375 : 52,
						left: "50%",
						transform: "translateX(-50%)",
						textAlign: "center",
						maxWidth: compact ? "82%" : "68%",
					}
				: {
						bottom: 44,
						left: 52,
						textAlign: "left",
						maxWidth: "56%",
					};

	return (
		<div
			style={{
				position: "absolute",
				...posStyle,
				opacity,
				pointerEvents: "none",
				zIndex: 50,
			}}
		>
			<div
				style={{
					display: "inline-flex",
					flexDirection: "column",
					gap: 4,
					padding: compact ? "12px 20px" : "12px 22px",
					borderRadius: 14,
					background: "rgba(16, 17, 22, 0.78)",
					backdropFilter: "blur(10px)",
					border: "1px solid rgba(255, 255, 255, 0.14)",
					boxShadow: "0 10px 30px rgba(0, 0, 0, 0.38)",
				}}
			>
				<span
					style={{
						fontFamily: '"Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, sans-serif',
						fontSize: compact ? 32 : 30,
						fontWeight: 700,
						letterSpacing: "-0.015em",
						color: "#F8F9FC",
						lineHeight: 1.22,
					}}
				>
					{text}
				</span>
				{subtext && (
					<span
						style={{
							fontFamily: '"Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, sans-serif',
							fontSize: compact ? 22 : 19,
							fontWeight: 600,
							color: "#FFAD70",
							lineHeight: 1.25,
						}}
					>
						{subtext}
					</span>
				)}
			</div>
		</div>
	);
};
