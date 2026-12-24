import { useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import {
	EquirectangularReflectionMapping,
	PMREMGenerator,
	type DataTexture,
	type Texture,
	type WebGLCubeRenderTarget,
} from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { KEYCHAIN_HDRI_URL } from "./hardware3d";

export type Preview3DEnvironmentStatus = "loading" | "ready" | "error";

export type Preview3DEnvironmentProps = {
	url?: string;
	onStatusChange?: (status: Preview3DEnvironmentStatus) => void;
};

/**
 * Lazily fetches the self-hosted HDRI environment map, generates a PMREM texture,
 * and attaches it to `scene.environment` only (leaving `scene.background` untouched).
 * Disposes source texture, PMREM generator, and render target on unmount/cancel,
 * and reports errors via `onStatusChange` so fallback lighting remains active.
 */
export function Preview3DEnvironment({
	url = KEYCHAIN_HDRI_URL,
	onStatusChange,
}: Preview3DEnvironmentProps) {
	const { gl, scene, invalidate } = useThree();
	const statusCallbackRef = useRef(onStatusChange);

	useEffect(() => {
		statusCallbackRef.current = onStatusChange;
	}, [onStatusChange]);

	useEffect(() => {
		let cancelled = false;
		let sourceTexture: DataTexture | null = null;
		let envRenderTarget: WebGLCubeRenderTarget | null = null;
		let appliedTexture: Texture | null = null;
		let pmremGenerator: PMREMGenerator | null = null;
		const previousEnvironment = scene.environment;

		const disposeSource = () => {
			if (sourceTexture) {
				sourceTexture.dispose();
				sourceTexture = null;
			}
		};
		const disposePmrem = () => {
			if (pmremGenerator) {
				pmremGenerator.dispose();
				pmremGenerator = null;
			}
		};
		const disposeTarget = () => {
			if (envRenderTarget) {
				envRenderTarget.dispose();
				envRenderTarget = null;
			}
		};

		let initialContext: WebGLRenderingContext | WebGL2RenderingContext | null = null;
		try {
			initialContext = gl.getContext();
		} catch {
			initialContext = null;
		}
		if (!initialContext || initialContext.isContextLost()) {
			statusCallbackRef.current?.("error");
			return undefined;
		}

		statusCallbackRef.current?.("loading");

		const loadEnvironment = async () => {
			try {
				pmremGenerator = new PMREMGenerator(gl);
				pmremGenerator.compileEquirectangularShader();

				const loader = new HDRLoader();
				const loadedTexture = await loader.loadAsync(url);

				if (cancelled) {
					loadedTexture.dispose();
					return;
				}

				const currentContext = gl.getContext();
				if (!currentContext || currentContext.isContextLost()) {
					loadedTexture.dispose();
					disposePmrem();
					statusCallbackRef.current?.("error");
					return;
				}

				sourceTexture = loadedTexture;
				sourceTexture.mapping = EquirectangularReflectionMapping;

				envRenderTarget = pmremGenerator.fromEquirectangular(sourceTexture);
				disposeSource();
				disposePmrem();

				if (cancelled) {
					disposeTarget();
					return;
				}

				appliedTexture = envRenderTarget.texture;
				scene.environment = appliedTexture;
				invalidate();
				statusCallbackRef.current?.("ready");
			} catch {
				disposeSource();
				disposePmrem();
				disposeTarget();
				if (!cancelled) {
					statusCallbackRef.current?.("error");
					invalidate();
				}
			}
		};

		void loadEnvironment();

		return () => {
			cancelled = true;
			if (appliedTexture && scene.environment === appliedTexture) {
				scene.environment = previousEnvironment;
				invalidate();
			}
			appliedTexture = null;
			disposeSource();
			disposePmrem();
			disposeTarget();
		};
	}, [gl, invalidate, scene, url]);

	return null;
}
