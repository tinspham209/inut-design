import React from "react";
import { Composition } from "remotion";
import { PocShowcase } from "./compositions/PocShowcase";
import { FullShowcase } from "./compositions/FullShowcase";
import { ShowcaseV2 } from "./compositions/ShowcaseV2";
import { LaunchFilmV3 } from "./compositions/LaunchFilmV3";
import pocTimeline from "../timelines/poc-6s.json";
import pocEvents from "../captures/poc/events.json";
import fullHorizTimeline from "../timelines/full-25s-horizontal.json";
import fullVertTimeline from "../timelines/full-25s-vertical.json";
import desktopTake1Events from "../captures/desktop/take1-events.json";
import desktopTake2Events from "../captures/desktop/take2-events.json";
import mobileTake1Events from "../captures/mobile/mobile-take1-events.json";
import mobileTake2Events from "../captures/mobile/mobile-take2-events.json";
import v2Timeline from "../timelines/v2-15s.json";
import v2VoicedTimeline from "../timelines/v2-20s-voiced.json";
import v2Alignment from "../captures/v2/alignment.json";
import v2Manifest from "../captures/v2/capture-manifest.json";
import v3Timeline from "../timelines/v3-launch-30s.json";
import v3Alignment from "../captures/v3/alignment.json";
import v3Manifest from "../captures/v3/capture-manifest.json";

export const RemotionRoot: React.FC = () => {
	return (
		<>
			{/* V3 Launch Film Compositions (30s 1080x1920 + Proofs) */}
			<Composition
				id="V3-Proof-Opening-0to5s"
				component={LaunchFilmV3}
				durationInFrames={150}
				fps={v3Timeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					openingVariant: "A" as const,
					audioMode: "voiced" as const,
					startFrameOffset: 0,
					timeline: v3Timeline as any,
					alignment: v3Alignment as any,
					manifest: v3Manifest as any,
				}}
			/>
			<Composition
				id="V3-Proof-Reveal-11to21s"
				component={LaunchFilmV3}
				durationInFrames={315}
				fps={v3Timeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					openingVariant: "A" as const,
					audioMode: "voiced" as const,
					startFrameOffset: 330,
					timeline: v3Timeline as any,
					alignment: v3Alignment as any,
					manifest: v3Manifest as any,
				}}
			/>
			<Composition
				id="V3-MasterA-Voiced"
				component={LaunchFilmV3}
				durationInFrames={v3Timeline.durationInFrames}
				fps={v3Timeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					openingVariant: "A" as const,
					audioMode: "voiced" as const,
					startFrameOffset: 0,
					timeline: v3Timeline as any,
					alignment: v3Alignment as any,
					manifest: v3Manifest as any,
				}}
			/>
			<Composition
				id="V3-MasterB-Voiced"
				component={LaunchFilmV3}
				durationInFrames={v3Timeline.durationInFrames}
				fps={v3Timeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					openingVariant: "B" as const,
					audioMode: "voiced" as const,
					startFrameOffset: 0,
					timeline: v3Timeline as any,
					alignment: v3Alignment as any,
					manifest: v3Manifest as any,
				}}
			/>
			<Composition
				id="V3-MasterA-CleanNoVoice"
				component={LaunchFilmV3}
				durationInFrames={v3Timeline.durationInFrames}
				fps={v3Timeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					openingVariant: "A" as const,
					audioMode: "clean" as const,
					startFrameOffset: 0,
					timeline: v3Timeline as any,
					alignment: v3Alignment as any,
					manifest: v3Manifest as any,
				}}
			/>
			<Composition
				id="V3-MasterA-Thao"
				component={LaunchFilmV3}
				durationInFrames={v3Timeline.durationInFrames}
				fps={v3Timeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					openingVariant: "A" as const,
					audioMode: "voiced-thao" as const,
					startFrameOffset: 0,
					timeline: v3Timeline as any,
					alignment: v3Alignment as any,
					manifest: v3Manifest as any,
				}}
			/>
			<Composition
				id="V3-MasterB-Thao"
				component={LaunchFilmV3}
				durationInFrames={v3Timeline.durationInFrames}
				fps={v3Timeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					openingVariant: "B" as const,
					audioMode: "voiced-thao" as const,
					startFrameOffset: 0,
					timeline: v3Timeline as any,
					alignment: v3Alignment as any,
					manifest: v3Manifest as any,
				}}
			/>
			{/* V2 Compositions (15s clean-state storyboard) */}
			<Composition
				id="V2-Proof8s-Vertical"
				component={ShowcaseV2}
				durationInFrames={v2Timeline.proofDurationInFrames}
				fps={v2Timeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					profile: "vertical" as const,
					timeline: v2Timeline as any,
					alignment: v2Alignment as any,
					manifest: v2Manifest as any,
				}}
			/>
			<Composition
				id="V2-15s-Vertical"
				component={ShowcaseV2}
				durationInFrames={v2Timeline.durationInFrames}
				fps={v2Timeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					profile: "vertical" as const,
					timeline: v2Timeline as any,
					alignment: v2Alignment as any,
					manifest: v2Manifest as any,
				}}
			/>
			<Composition
				id="V2-15s-Horizontal"
				component={ShowcaseV2}
				durationInFrames={v2Timeline.durationInFrames}
				fps={v2Timeline.fps}
				width={1800}
				height={1080}
				defaultProps={{
					profile: "horizontal" as const,
					timeline: v2Timeline as any,
					alignment: v2Alignment as any,
					manifest: v2Manifest as any,
				}}
			/>
			<Composition
				id="V2-20s-Voiced-Vertical"
				component={ShowcaseV2}
				durationInFrames={v2VoicedTimeline.durationInFrames}
				fps={v2VoicedTimeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					profile: "vertical" as const,
					timeline: v2VoicedTimeline as any,
					alignment: v2Alignment as any,
					manifest: v2Manifest as any,
				}}
			/>
			<Composition
				id="V2-20s-Voiced-Horizontal"
				component={ShowcaseV2}
				durationInFrames={v2VoicedTimeline.durationInFrames}
				fps={v2VoicedTimeline.fps}
				width={1800}
				height={1080}
				defaultProps={{
					profile: "horizontal" as const,
					timeline: v2VoicedTimeline as any,
					alignment: v2Alignment as any,
					manifest: v2Manifest as any,
				}}
			/>

			{/* V1 Compositions (preserved) */}
			<Composition
				id="PocA-Stable"
				component={PocShowcase}
				durationInFrames={pocTimeline.durationInFrames}
				fps={pocTimeline.fps}
				width={1800}
				height={1080}
				defaultProps={{
					variant: "A" as const,
					timeline: pocTimeline as any,
					eventsLog: pocEvents as any,
				}}
			/>
			<Composition
				id="PocB-Cinematic"
				component={PocShowcase}
				durationInFrames={pocTimeline.durationInFrames}
				fps={pocTimeline.fps}
				width={1800}
				height={1080}
				defaultProps={{
					variant: "B" as const,
					timeline: pocTimeline as any,
					eventsLog: pocEvents as any,
				}}
			/>
			<Composition
				id="Full25s-Horizontal"
				component={FullShowcase}
				durationInFrames={fullHorizTimeline.durationInFrames}
				fps={fullHorizTimeline.fps}
				width={1800}
				height={1080}
				defaultProps={{
					timeline: fullHorizTimeline as any,
					take1Events: desktopTake1Events as any,
					take2Events: desktopTake2Events as any,
				}}
			/>
			<Composition
				id="Full25s-Vertical"
				component={FullShowcase}
				durationInFrames={fullVertTimeline.durationInFrames}
				fps={fullVertTimeline.fps}
				width={1080}
				height={1920}
				defaultProps={{
					timeline: fullVertTimeline as any,
					take1Events: mobileTake1Events as any,
					take2Events: mobileTake2Events as any,
				}}
			/>
		</>
	);
};
