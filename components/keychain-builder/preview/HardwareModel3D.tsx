/* eslint-disable react/no-unknown-property */
import { useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import {
	MeshStandardMaterial,
	type BufferGeometry,
	type Material,
	type Mesh,
	type Object3D,
	type Texture,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { FrameSvgData } from "../geometry/frameSvg";
import {
	buildHardwareAssemblyLayout,
	getHardware3dKind,
	getHardwareMetalForRing,
	getHardwareMetalPreset,
	HARDWARE_3D_ASSET_URLS,
	type HardwareMetalFinish,
	type HardwarePartId,
} from "./hardware3d";
import { BallChainModel3D } from "./BallChainModel3D";
import { RingPlane } from "./RingPlane";

export type HardwareMaterialParams = {
	readonly color: string;
	readonly metalness: number;
	readonly roughness: number;
	readonly envMapIntensity: number;
};

export type HardwareModel3DProps = {
	ringId: string;
	sizeCm: number;
	frame: FrameSvgData;
	/** Acrylic thickness in mm so jump ring clears thick slabs (e.g., 5 mm + bevels). */
	thicknessMm?: number;
	/** True only after the HDRI environment map is attached to `scene.environment`. */
	envReady?: boolean;
	/** Optional chain link count override (defaults to `DEFAULT_CHAIN_LINK_COUNT`). */
	linkCount?: number;
	/** Optional callback invoked when a mapped ring fails to fetch/decode and falls back to `RingPlane`. */
	onLoadError?: (ringId: string, error: unknown) => void;
};

type LoadedHardwareParts = Readonly<Record<HardwarePartId, BufferGeometry>>;

type HardwareLoadState =
	| { readonly status: "idle"; readonly ringId: null }
	| { readonly status: "loading"; readonly ringId: string; readonly requestId: number }
	| {
			readonly status: "ready";
			readonly ringId: string;
			readonly requestId: number;
			readonly parts: LoadedHardwareParts;
	  }
	| { readonly status: "error"; readonly ringId: string; readonly requestId: number };

type GltfLikeLoader = {
	loadAsync: (url: string) => Promise<{ scene: { traverse: Object3D["traverse"] } }>;
};

const sharedGeometryCache = new Map<string, Promise<BufferGeometry>>();

const TEXTURE_SLOTS = [
	"map",
	"alphaMap",
	"aoMap",
	"bumpMap",
	"displacementMap",
	"emissiveMap",
	"lightMap",
	"metalnessMap",
	"normalMap",
	"roughnessMap",
] as const;

function disposeMaterialAndTextures(material: Material): void {
	const record = material as unknown as Record<string, unknown>;
	for (const slot of TEXTURE_SLOTS) {
		const candidate = record[slot];
		if (candidate && typeof (candidate as Texture).dispose === "function") {
			(candidate as Texture).dispose();
		}
	}
	material.dispose();
}

function extractSharedMeshGeometry(root: { traverse: Object3D["traverse"] }, url: string): BufferGeometry {
	let primaryGeometry: BufferGeometry | null = null;
	const unusedMaterials = new Set<Material>();

	root.traverse((node) => {
		const maybeMesh = node as Mesh;
		if (!maybeMesh.isMesh) {
			return;
		}
		if (!primaryGeometry && maybeMesh.geometry) {
			primaryGeometry = maybeMesh.geometry;
		} else if (maybeMesh.geometry && maybeMesh.geometry !== primaryGeometry) {
			maybeMesh.geometry.dispose();
		}
		if (Array.isArray(maybeMesh.material)) {
			for (const entry of maybeMesh.material) {
				if (entry) unusedMaterials.add(entry);
			}
		} else if (maybeMesh.material) {
			unusedMaterials.add(maybeMesh.material);
		}
	});

	for (const mat of unusedMaterials) {
		disposeMaterialAndTextures(mat);
	}

	if (!primaryGeometry) {
		throw new Error(`No mesh geometry found in hardware GLB: ${url}`);
	}

	return primaryGeometry;
}

/**
 * Loads and caches a shared GLB part `BufferGeometry` at module scope.
 * Returned geometries are shared across mounts and MUST NOT be mutated or disposed by callers.
 * Rejected loads are evicted so transient network failures can retry later.
 */
export function loadSharedHardwareGeometry(
	url: string,
	loaderFactory: () => GltfLikeLoader = () => new GLTFLoader(),
): Promise<BufferGeometry> {
	const cached = sharedGeometryCache.get(url);
	if (cached) {
		return cached;
	}

	let loadPromise: Promise<BufferGeometry>;
	try {
		const loader = loaderFactory();
		loadPromise = loader.loadAsync(url).then((gltf) => extractSharedMeshGeometry(gltf.scene, url));
	} catch (error) {
		return Promise.reject(error);
	}

	const guardedPromise = loadPromise.catch((error) => {
		if (sharedGeometryCache.get(url) === guardedPromise) {
			sharedGeometryCache.delete(url);
		}
		throw error;
	});

	sharedGeometryCache.set(url, guardedPromise);
	return guardedPromise;
}

/**
 * Resolves PBR metal parameters for an instance-owned `MeshStandardMaterial`.
 * Falls back to `preset.fallbackRoughness` when the HDRI environment map is unavailable.
 */
export function resolveHardwareMaterialProps(
	finish: HardwareMetalFinish,
	envReady: boolean,
): HardwareMaterialParams {
	const preset = getHardwareMetalPreset(finish);
	return {
		color: preset.color,
		metalness: preset.metalness,
		roughness: envReady ? preset.roughness : preset.fallbackRoughness,
		envMapIntensity: preset.envMapIntensity,
	};
}

/**
 * Renders 3D metallic hardware for mapped catalog rings using shared cached part GLBs
 * and an instance-owned `MeshStandardMaterial`. Unmapped rings and failed loads fall back
 * automatically to the legacy 2D `RingPlane` sprite.
 */
export function HardwareModel3D({
	ringId,
	sizeCm,
	frame,
	thicknessMm = 3,
	envReady = false,
	linkCount,
	onLoadError,
}: HardwareModel3DProps) {
	const { invalidate } = useThree();
	const hardwareKind = getHardware3dKind(ringId);
	const finish = hardwareKind === "glb" ? getHardwareMetalForRing(ringId) : null;
	const requestIdRef = useRef(0);
	const onLoadErrorRef = useRef(onLoadError);
	const [material, setMaterial] = useState<MeshStandardMaterial | null>(null);
	const [loadState, setLoadState] = useState<HardwareLoadState>({ status: "idle", ringId: null });

	useEffect(() => {
		onLoadErrorRef.current = onLoadError;
	}, [onLoadError]);

	// Instance-owned material created inside effect (safe under React 19 Strict Mode) and disposed on unmount.
	useEffect(() => {
		const initial = resolveHardwareMaterialProps("silver", false);
		const instance = new MeshStandardMaterial({
			color: initial.color,
			metalness: initial.metalness,
			roughness: initial.roughness,
			envMapIntensity: initial.envMapIntensity,
		});
		setMaterial(instance);
		return () => {
			setMaterial(null);
			instance.dispose();
		};
	}, []);

	// Sync metal finish and HDRI-availability roughness onto the instance-owned material.
	useEffect(() => {
		if (!material || !finish) {
			return;
		}
		const params = resolveHardwareMaterialProps(finish, envReady);
		material.color.set(params.color);
		material.metalness = params.metalness;
		material.roughness = params.roughness;
		material.envMapIntensity = params.envMapIntensity;
		invalidate();
	}, [envReady, finish, invalidate, material]);

	// Fetch shared part geometries with monotonic request-id & cancellation guards against rapid ring switching.
	useEffect(() => {
		const requestId = requestIdRef.current + 1;
		requestIdRef.current = requestId;

		if (!finish) {
			setLoadState({ status: "idle", ringId: null });
			return () => {
				if (requestIdRef.current === requestId) {
					requestIdRef.current += 1;
				}
			};
		}

		let cancelled = false;
		setLoadState({ status: "loading", ringId, requestId });

		void Promise.all([
			loadSharedHardwareGeometry(HARDWARE_3D_ASSET_URLS.jumpring),
			loadSharedHardwareGeometry(HARDWARE_3D_ASSET_URLS.link),
			loadSharedHardwareGeometry(HARDWARE_3D_ASSET_URLS.splitring),
		])
			.then(([jumpring, link, splitring]) => {
				if (cancelled || requestIdRef.current !== requestId) {
					return;
				}
				setLoadState({
					status: "ready",
					ringId,
					requestId,
					parts: { jumpring, link, splitring },
				});
				invalidate();
			})
			.catch((error: unknown) => {
				if (cancelled || requestIdRef.current !== requestId) {
					return;
				}
				setLoadState({ status: "error", ringId, requestId });
				onLoadErrorRef.current?.(ringId, error);
				invalidate();
			});

		return () => {
			cancelled = true;
			if (requestIdRef.current === requestId) {
				requestIdRef.current += 1;
			}
		};
	}, [finish, invalidate, ringId]);

	const layout = useMemo(
		() => (finish ? buildHardwareAssemblyLayout(frame, sizeCm, { linkCount, thicknessMm }) : null),
		[finish, frame, linkCount, sizeCm, thicknessMm],
	);

	// Static procedural ball-chain (ring-06): zero GLB fetches, 3 instanced/primitive draw calls.
	if (hardwareKind === "ball-chain") {
		return (
			<BallChainModel3D
				sizeCm={sizeCm}
				frame={frame}
				thicknessMm={thicknessMm}
				envReady={envReady}
			/>
		);
	}

	// Unmapped ring or per-ring GLB fetch/decode failure -> legacy 2D sprite fallback.
	if (!finish || (loadState.status === "error" && loadState.ringId === ringId)) {
		return <RingPlane ringId={ringId} sizeCm={sizeCm} frame={frame} />;
	}

	// Avoid optimistic ready state or displaying stale parts from a previously selected ring.
	if (!layout || !material || loadState.status !== "ready" || loadState.ringId !== ringId) {
		return null;
	}

	return (
		<group
			dispose={null}
			name="keychain-hardware-3d"
			position={[layout.anchor.x, layout.anchor.y, layout.anchor.z]}
			scale={layout.rootScale}
		>
			{layout.parts.map((part) => (
				<mesh
					key={part.index !== undefined ? `${part.id}-${part.index}` : part.id}
					dispose={null}
					name={`hardware-${part.id}${part.index !== undefined ? `-${part.index}` : ""}`}
					geometry={loadState.parts[part.id]}
					material={material}
					position={[part.positionMeters[0], part.positionMeters[1], part.positionMeters[2]]}
					rotation={[part.rotationRad[0], part.rotationRad[1], part.rotationRad[2]]}
					scale={part.scale ? [part.scale[0], part.scale[1], part.scale[2]] : undefined}
				/>
			))}
		</group>
	);
}
