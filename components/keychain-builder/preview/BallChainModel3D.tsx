/* eslint-disable react/no-unknown-property */
import { useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import {
	CapsuleGeometry,
	CylinderGeometry,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	SphereGeometry,
	Vector3,
	type InstancedMesh,
} from "three";
import type { FrameSvgData } from "../geometry/frameSvg";
import { BALL_CHAIN_DIMENSIONS_MM, buildBallChainLayout } from "./hardware3d";
import { resolveHardwareMaterialProps } from "./HardwareModel3D";

export type BallChainModel3DProps = {
	sizeCm: number;
	frame: FrameSvgData;
	thicknessMm?: number;
	envReady?: boolean;
};

/** Fixed upper-bound capacity for `InstancedMesh` buffers across all frames, sizes, and thicknesses. */
export const BALL_CHAIN_MAX_BEADS = 96;
export const BALL_CHAIN_MAX_LINKS = 97;

const UP_AXIS = new Vector3(0, 1, 0);

type BallChainResources = {
	beadGeometry: SphereGeometry;
	linkGeometry: CylinderGeometry;
	claspGeometry: CapsuleGeometry;
	material: MeshStandardMaterial;
};

/**
 * Renders a static procedural silver ball-chain (`ring-06`) inspired by the instanced
 * primitive architecture of MIT-licensed `kevintngo/pocketling` (`src/device/chain.ts`),
 * without physics or idle animation loops: 3 draw calls total (`InstancedMesh` beads,
 * `InstancedMesh` connector wires, and `CapsuleGeometry` top barrel clasp).
 * GPU geometries and materials are allocated and disposed inside a single `useEffect`
 * lifecycle so React Strict Mode double-mount/unmount cycles never reference disposed objects.
 */
export function BallChainModel3D({
	sizeCm,
	frame,
	thicknessMm = 3,
	envReady = false,
}: BallChainModel3DProps) {
	const { invalidate } = useThree();
	const beadMeshRef = useRef<InstancedMesh | null>(null);
	const linkMeshRef = useRef<InstancedMesh | null>(null);
	const [resources, setResources] = useState<BallChainResources | null>(null);

	const layout = useMemo(
		() => buildBallChainLayout(frame, sizeCm, { thicknessMm }),
		[frame, sizeCm, thicknessMm],
	);

	useEffect(() => {
		const dims = BALL_CHAIN_DIMENSIONS_MM;
		const capsuleCylinderLengthMm = Math.max(0.1, dims.claspLengthMm - dims.claspRadiusMm * 2);
		const params = resolveHardwareMaterialProps("silver", false);

		const created: BallChainResources = {
			beadGeometry: new SphereGeometry(dims.beadRadiusMm, 16, 12),
			linkGeometry: new CylinderGeometry(dims.wireRadiusMm, dims.wireRadiusMm, 1, 8, 1, false),
			claspGeometry: new CapsuleGeometry(dims.claspRadiusMm, capsuleCylinderLengthMm, 6, 16),
			material: new MeshStandardMaterial({
				color: params.color,
				metalness: params.metalness,
				roughness: params.roughness,
				envMapIntensity: params.envMapIntensity,
			}),
		};
		setResources(created);

		return () => {
			setResources((current) => (current === created ? null : current));
			created.beadGeometry.dispose();
			created.linkGeometry.dispose();
			created.claspGeometry.dispose();
			created.material.dispose();
		};
	}, []);

	useEffect(() => {
		if (!resources) return;
		const params = resolveHardwareMaterialProps("silver", envReady);
		resources.material.color.set(params.color);
		resources.material.metalness = params.metalness;
		resources.material.roughness = params.roughness;
		resources.material.envMapIntensity = params.envMapIntensity;
		invalidate();
	}, [envReady, invalidate, resources]);

	useEffect(() => {
		if (!resources) return;
		const beadMesh = beadMeshRef.current;
		const linkMesh = linkMeshRef.current;
		const dummyMatrix = new Matrix4();
		const position = new Vector3();
		const direction = new Vector3();
		const quaternion = new Quaternion();
		const scale = new Vector3(1, 1, 1);

		if (beadMesh) {
			const beadCount = Math.min(layout.beads.length, BALL_CHAIN_MAX_BEADS);
			for (let index = 0; index < beadCount; index += 1) {
				const bead = layout.beads[index];
				position.set(bead.positionMm[0], bead.positionMm[1], bead.positionMm[2]);
				quaternion.identity();
				scale.set(1, 1, 1);
				dummyMatrix.compose(position, quaternion, scale);
				beadMesh.setMatrixAt(index, dummyMatrix);
			}
			beadMesh.count = beadCount;
			beadMesh.instanceMatrix.needsUpdate = true;
			beadMesh.computeBoundingSphere();
		}

		if (linkMesh) {
			const linkCount = Math.min(layout.links.length, BALL_CHAIN_MAX_LINKS);
			for (let index = 0; index < linkCount; index += 1) {
				const link = layout.links[index];
				position.set(link.midpointMm[0], link.midpointMm[1], link.midpointMm[2]);
				direction.set(link.direction[0], link.direction[1], link.direction[2]).normalize();
				quaternion.setFromUnitVectors(UP_AXIS, direction);
				scale.set(1, link.lengthMm, 1);
				dummyMatrix.compose(position, quaternion, scale);
				linkMesh.setMatrixAt(index, dummyMatrix);
			}
			linkMesh.count = linkCount;
			linkMesh.instanceMatrix.needsUpdate = true;
			linkMesh.computeBoundingSphere();
		}

		invalidate();
	}, [invalidate, layout, resources]);

	if (!resources) {
		return null;
	}

	return (
		<group
			dispose={null}
			name="keychain-ball-chain-3d"
			position={[layout.anchor.x, layout.anchor.y, layout.anchor.z]}
		>
			<instancedMesh
				ref={beadMeshRef}
				dispose={null}
				name="ball-chain-beads"
				args={[resources.beadGeometry, resources.material, BALL_CHAIN_MAX_BEADS]}
				frustumCulled={false}
			/>
			<instancedMesh
				ref={linkMeshRef}
				dispose={null}
				name="ball-chain-links"
				args={[resources.linkGeometry, resources.material, BALL_CHAIN_MAX_LINKS]}
				frustumCulled={false}
			/>
			<mesh
				dispose={null}
				name="ball-chain-clasp"
				geometry={resources.claspGeometry}
				material={resources.material}
				position={[layout.clasp.positionMm[0], layout.clasp.positionMm[1], layout.clasp.positionMm[2]]}
				rotation={[0, 0, Math.PI / 2]}
			/>
		</group>
	);
}
