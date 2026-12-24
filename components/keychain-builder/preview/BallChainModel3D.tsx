/* eslint-disable react/no-unknown-property */
import { useEffect, useMemo, useRef } from "react";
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

const UP_AXIS = new Vector3(0, 1, 0);

/**
 * Renders a static procedural silver ball-chain (`ring-06`) inspired by the instanced
 * primitive architecture of MIT-licensed `kevintngo/pocketling` (`src/device/chain.ts`),
 * without physics or idle animation loops: 3 draw calls total (`InstancedMesh` beads,
 * `InstancedMesh` connector wires, and `CapsuleGeometry` top barrel clasp).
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

	const layout = useMemo(
		() => buildBallChainLayout(frame, sizeCm, { thicknessMm }),
		[frame, sizeCm, thicknessMm],
	);

	const geometries = useMemo(() => {
		const dims = BALL_CHAIN_DIMENSIONS_MM;
		const capsuleCylinderLengthMm = Math.max(0.1, dims.claspLengthMm - dims.claspRadiusMm * 2);
		return {
			bead: new SphereGeometry(dims.beadRadiusMm, 16, 12),
			link: new CylinderGeometry(dims.wireRadiusMm, dims.wireRadiusMm, 1, 8, 1, false),
			clasp: new CapsuleGeometry(dims.claspRadiusMm, capsuleCylinderLengthMm, 6, 16),
		};
	}, []);

	const material = useMemo(() => {
		const params = resolveHardwareMaterialProps("silver", false);
		return new MeshStandardMaterial({
			color: params.color,
			metalness: params.metalness,
			roughness: params.roughness,
			envMapIntensity: params.envMapIntensity,
		});
	}, []);

	useEffect(() => {
		return () => {
			geometries.bead.dispose();
			geometries.link.dispose();
			geometries.clasp.dispose();
		};
	}, [geometries]);

	useEffect(() => {
		return () => {
			material.dispose();
		};
	}, [material]);

	useEffect(() => {
		const params = resolveHardwareMaterialProps("silver", envReady);
		material.color.set(params.color);
		material.metalness = params.metalness;
		material.roughness = params.roughness;
		material.envMapIntensity = params.envMapIntensity;
		invalidate();
	}, [envReady, invalidate, material]);

	useEffect(() => {
		const beadMesh = beadMeshRef.current;
		const linkMesh = linkMeshRef.current;
		const dummyMatrix = new Matrix4();
		const position = new Vector3();
		const direction = new Vector3();
		const quaternion = new Quaternion();
		const scale = new Vector3(1, 1, 1);

		if (beadMesh) {
			layout.beads.forEach((bead, index) => {
				position.set(bead.positionMm[0], bead.positionMm[1], bead.positionMm[2]);
				quaternion.identity();
				scale.set(1, 1, 1);
				dummyMatrix.compose(position, quaternion, scale);
				beadMesh.setMatrixAt(index, dummyMatrix);
			});
			beadMesh.instanceMatrix.needsUpdate = true;
			beadMesh.computeBoundingSphere();
		}

		if (linkMesh) {
			layout.links.forEach((link, index) => {
				position.set(link.midpointMm[0], link.midpointMm[1], link.midpointMm[2]);
				direction.set(link.direction[0], link.direction[1], link.direction[2]).normalize();
				quaternion.setFromUnitVectors(UP_AXIS, direction);
				scale.set(1, link.lengthMm, 1);
				dummyMatrix.compose(position, quaternion, scale);
				linkMesh.setMatrixAt(index, dummyMatrix);
			});
			linkMesh.instanceMatrix.needsUpdate = true;
			linkMesh.computeBoundingSphere();
		}

		invalidate();
	}, [invalidate, layout]);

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
				args={[geometries.bead, material, layout.beads.length]}
				frustumCulled={false}
			/>
			<instancedMesh
				ref={linkMeshRef}
				dispose={null}
				name="ball-chain-links"
				args={[geometries.link, material, layout.links.length]}
				frustumCulled={false}
			/>
			<mesh
				dispose={null}
				name="ball-chain-clasp"
				geometry={geometries.clasp}
				material={material}
				position={[layout.clasp.positionMm[0], layout.clasp.positionMm[1], layout.clasp.positionMm[2]]}
				rotation={[0, 0, Math.PI / 2]}
			/>
		</group>
	);
}
