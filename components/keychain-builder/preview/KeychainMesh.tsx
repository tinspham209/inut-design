/* eslint-disable react/no-unknown-property */
import { useEffect, useMemo } from "react";
import { DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Path, Shape, type CanvasTexture } from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader";
import { splitExtrudeMaterialGroups } from "../geometry/extrudeMaterialGroups";
import { mapCenteredGeometryToFrameUv } from "../geometry/frameUv";
import { is3dBackOpaque } from "../render/renderModel";
import type { FrameSvgData } from "../geometry/frameSvg";
import type { KeychainConfig } from "../types";

/**
 * Toggle guard for the subtle specular clearcoat cap overlay in enhanced 3D mode.
 * Set to `false` if oblique QA on clear/opaque or die-cut fixtures reveals z-fighting.
 */
export const KEYCHAIN_CAP_SPECULAR_OVERLAY_ENABLED = true;

export type KeychainAcrylicMaterialConfig = {
	readonly clearAcrylic: boolean;
	readonly acrylicColor: string;
	readonly capOpacity: number;
	readonly side: {
		readonly color: string;
		readonly transparent: boolean;
		readonly opacity: number;
		readonly depthWrite: true;
		readonly roughness?: number;
		readonly metalness?: number;
		readonly clearcoat?: number;
		readonly clearcoatRoughness?: number;
		readonly ior?: number;
		readonly envMapIntensity?: number;
	};
	readonly capOverlay: {
		readonly color: string;
		readonly transparent: true;
		readonly opacity: number;
		readonly roughness: number;
		readonly metalness: number;
		readonly clearcoat: number;
		readonly clearcoatRoughness: number;
		readonly ior: number;
		readonly envMapIntensity: number;
		readonly depthWrite: false;
		readonly polygonOffset: true;
		readonly polygonOffsetFactor: number;
		readonly polygonOffsetUnits: number;
	} | null;
};

export function resolveKeychainAcrylicMaterials(
	acrylicId: KeychainConfig["acrylicId"],
	enhanced: boolean,
	enableCapSpecularOverlay: boolean = KEYCHAIN_CAP_SPECULAR_OVERLAY_ENABLED,
	backMode: KeychainConfig["backMode"] = "through-acrylic",
): KeychainAcrylicMaterialConfig {
	const clearAcrylic = acrylicId === "clear";
	const acrylicColor = clearAcrylic ? "#e1f4ff" : acrylicId;
	const isDualSidedPrintedClear =
		enhanced && clearAcrylic && (backMode === "custom" || backMode === "mirror-front");
	const capOpacity = !clearAcrylic || isDualSidedPrintedClear ? 1 : 0.85;
	if (!enhanced) {
		return {
			clearAcrylic,
			acrylicColor,
			capOpacity,
			side: {
				color: acrylicColor,
				transparent: clearAcrylic,
				opacity: clearAcrylic ? capOpacity * 0.28 : 1,
				depthWrite: true,
			},
			capOverlay: null,
		};
	}
	return {
		clearAcrylic,
		acrylicColor,
		capOpacity,
		side: {
			color: acrylicColor,
			transparent: clearAcrylic,
			opacity: clearAcrylic ? 0.46 : 1,
			depthWrite: true,
			roughness: 0.12,
			metalness: 0.0,
			clearcoat: 1.0,
			clearcoatRoughness: 0.08,
			ior: 1.49,
			envMapIntensity: clearAcrylic ? 1.35 : 1.0,
		},
		capOverlay: enableCapSpecularOverlay
			? {
					color: "#ffffff",
					transparent: true,
					opacity: clearAcrylic ? 0.1 : 0.08,
					roughness: 0.06,
					metalness: 0.0,
					clearcoat: 1.0,
					clearcoatRoughness: 0.06,
					ior: 1.49,
					envMapIntensity: 1.2,
					depthWrite: false,
					polygonOffset: true,
					polygonOffsetFactor: -1,
					polygonOffsetUnits: -1,
				}
			: null,
	};
}

type Props = {
	frame: FrameSvgData;
	config: KeychainConfig;
	frontTexture: CanvasTexture;
	backTexture: CanvasTexture;
	enhanced?: boolean;
	enableCapSpecularOverlay?: boolean;
};

export function KeychainMesh({
	frame,
	config,
	frontTexture,
	backTexture,
	enhanced = false,
	enableCapSpecularOverlay = KEYCHAIN_CAP_SPECULAR_OVERLAY_ENABLED,
}: Props) {
	const materials = resolveKeychainAcrylicMaterials(
		config.acrylicId,
		enhanced,
		enableCapSpecularOverlay,
		config.backMode,
	);
	const { clearAcrylic, acrylicColor, capOpacity: opacity, side, capOverlay } = materials;
	const opaqueBack = is3dBackOpaque(config);
	const geometry = useMemo(() => {
		const cutPath = new SVGLoader()
			.parse(frame.source)
			.paths.find((path) => (path.userData?.node as Element | undefined)?.id === "cut");
		if (!cutPath) throw new Error("SVG không có đường cắt #cut");
		const parsed = SVGLoader.createShapes(cutPath);
		const shape = parsed[0] as Shape | undefined;
		if (!shape) throw new Error("Không dựng được biên dạng 3D");
		const [minX, minY, viewWidth, viewHeight] = frame.viewBox;
		const scale = (config.sizeCm * 10) / Math.max(viewWidth, viewHeight);
		if (!frame.holeAlreadyInPath) {
			const hole = new Path();
			hole.absellipse(frame.hole.cx, frame.hole.cy, 2 / scale, 2 / scale, 0, Math.PI * 2, false, 0);
			shape.holes.push(hole);
		}
		const geometry = new ExtrudeGeometry(shape, { depth: config.material.thicknessMm / scale, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.25 / scale, bevelThickness: 0.25 / scale, curveSegments: 12 });
		const materialGroups = splitExtrudeMaterialGroups(geometry.groups);
		geometry.clearGroups();
		for (const group of materialGroups) geometry.addGroup(group.start, group.count, group.materialIndex);
		geometry.scale(scale, -scale, scale);
		geometry.translate(-(minX + viewWidth / 2) * scale, (minY + viewHeight / 2) * scale, -config.material.thicknessMm / 2);
		const positions = geometry.getAttribute("position");
		const uv = new Float32Array(positions.count * 2);
		const worldWidth = viewWidth * scale;
		const worldHeight = viewHeight * scale;
		for (let index = 0; index < positions.count; index += 1) {
			const [u, v] = mapCenteredGeometryToFrameUv(positions.getX(index), positions.getY(index), worldWidth, worldHeight);
			uv[index * 2] = u;
			uv[index * 2 + 1] = v;
		}
		geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
		geometry.computeVertexNormals();
		return geometry;
	}, [frame, config.sizeCm, config.material.thicknessMm]);
	useEffect(() => () => {
		geometry.dispose();
	}, [geometry]);
	return <group>
		<mesh geometry={geometry} rotation={[0, 0, 0]}>
			<meshBasicMaterial attach="material-0" map={backTexture} color="white" transparent={!opaqueBack} opacity={opaqueBack ? 1 : opacity} depthWrite side={DoubleSide} toneMapped={!enhanced} />
			<meshBasicMaterial attach="material-1" map={frontTexture} color="white" transparent={clearAcrylic} opacity={opacity} depthWrite side={DoubleSide} toneMapped={!enhanced} />
			{enhanced ? (
				<meshPhysicalMaterial attach="material-2" color={acrylicColor} transparent={side.transparent} opacity={side.opacity} depthWrite={side.depthWrite} side={DoubleSide} roughness={side.roughness} metalness={side.metalness} clearcoat={side.clearcoat} clearcoatRoughness={side.clearcoatRoughness} ior={side.ior} envMapIntensity={side.envMapIntensity} />
			) : (
				<meshBasicMaterial attach="material-2" color={acrylicColor} transparent={side.transparent} opacity={side.opacity} depthWrite={side.depthWrite} side={DoubleSide} />
			)}
		</mesh>
		{capOverlay && (
			<mesh geometry={geometry} rotation={[0, 0, 0]} renderOrder={1}>
				<meshPhysicalMaterial attach="material-0" {...capOverlay} side={DoubleSide} />
				<meshPhysicalMaterial attach="material-1" {...capOverlay} side={DoubleSide} />
				<meshBasicMaterial attach="material-2" visible={false} />
			</mesh>
		)}
	</group>;
}
