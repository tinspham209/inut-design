import { sanityImageUrl } from "@/api-client/sanity-image";

type SnapshotImageRef = {
	_type?: string;
	asset?: { _type?: string; _ref?: string; [key: string]: unknown };
	[key: string]: unknown;
};

type SnapshotTransform = {
	xMm?: unknown;
	yMm?: unknown;
	scale?: unknown;
	rotation?: unknown;
	flipX?: unknown;
	[key: string]: unknown;
};

type SnapshotFace = {
	image?: SnapshotImageRef;
	processedImage?: SnapshotImageRef;
	useProcessed?: unknown;
	transform?: SnapshotTransform;
	url?: string;
	processedUrl?: string;
	[key: string]: unknown;
};

type SnapshotShape = {
	type?: unknown;
	frameId?: unknown;
	paddingMm?: unknown;
	smoothness?: unknown;
	[key: string]: unknown;
};

type SnapshotMaterial = {
	thicknessMm?: unknown;
	[key: string]: unknown;
};

type SnapshotConfig = {
	version?: unknown;
	ringId?: unknown;
	shape?: SnapshotShape;
	sizeCm?: unknown;
	cutBorderPx?: unknown;
	acrylicId?: unknown;
	material?: SnapshotMaterial;
	printSides?: unknown;
	backMode?: unknown;
	front?: SnapshotFace;
	backCustom?: SnapshotFace;
	[key: string]: unknown;
};

function toSnapshotImageRef(image: SnapshotImageRef | undefined) {
	if (!image || typeof image !== "object") return undefined;
	return {
		...(image._type !== undefined ? { _type: image._type } : {}),
		...(image.asset && typeof image.asset === "object"
			? {
					asset: {
						...(image.asset._type !== undefined ? { _type: image.asset._type } : {}),
						...(image.asset._ref !== undefined ? { _ref: image.asset._ref } : {}),
					},
				}
			: {}),
	};
}

function toSnapshotTransform(transform: SnapshotTransform | undefined) {
	if (!transform || typeof transform !== "object") return undefined;
	return {
		...(transform.xMm !== undefined ? { xMm: transform.xMm } : {}),
		...(transform.yMm !== undefined ? { yMm: transform.yMm } : {}),
		...(transform.scale !== undefined ? { scale: transform.scale } : {}),
		...(transform.rotation !== undefined ? { rotation: transform.rotation } : {}),
		...(transform.flipX !== undefined ? { flipX: transform.flipX } : {}),
	};
}

function toSnapshotFace(face: SnapshotFace | undefined) {
	if (!face || typeof face !== "object") return undefined;
	const image = toSnapshotImageRef(face.image);
	const processedImage = toSnapshotImageRef(face.processedImage);
	const transform = toSnapshotTransform(face.transform);
	return {
		...(image !== undefined ? { image } : {}),
		...(processedImage !== undefined ? { processedImage } : {}),
		...(face.useProcessed !== undefined ? { useProcessed: face.useProcessed } : {}),
		...(transform !== undefined ? { transform } : {}),
	};
}

function toSnapshotShape(shape: SnapshotShape | undefined) {
	if (!shape || typeof shape !== "object") return undefined;
	if (shape.type === "frame") {
		return {
			type: "frame" as const,
			...(shape.frameId !== undefined ? { frameId: shape.frameId } : {}),
		};
	}
	if (shape.type === "die-cut") {
		return {
			type: "die-cut" as const,
			...(shape.paddingMm !== undefined ? { paddingMm: shape.paddingMm } : {}),
			...(shape.smoothness !== undefined ? { smoothness: shape.smoothness } : {}),
		};
	}
	return shape.type !== undefined ? { type: shape.type } : {};
}

/** Allowlist canonical KeychainConfig fields; CDN URLs are derived on read. */
export function toSnapshotConfig(config: SnapshotConfig) {
	if (!config || typeof config !== "object") return {};
	const shape = toSnapshotShape(config.shape);
	const front = toSnapshotFace(config.front);
	const backCustom = config.backMode === "custom" ? toSnapshotFace(config.backCustom) : undefined;
	const material =
		config.material && typeof config.material === "object"
			? {
					...(config.material.thicknessMm !== undefined
						? { thicknessMm: config.material.thicknessMm }
						: {}),
				}
			: undefined;

	return {
		...(config.version !== undefined ? { version: config.version } : {}),
		...(config.ringId !== undefined ? { ringId: config.ringId } : {}),
		...(shape !== undefined ? { shape } : {}),
		...(config.sizeCm !== undefined ? { sizeCm: config.sizeCm } : {}),
		...(config.cutBorderPx !== undefined ? { cutBorderPx: config.cutBorderPx } : {}),
		...(config.acrylicId !== undefined ? { acrylicId: config.acrylicId } : {}),
		...(material !== undefined ? { material } : {}),
		...(config.printSides !== undefined ? { printSides: config.printSides } : {}),
		...(config.backMode !== undefined ? { backMode: config.backMode } : {}),
		...(front !== undefined ? { front } : {}),
		...(backCustom !== undefined ? { backCustom } : {}),
	};
}

function deriveAlphaSafeDesignUrl(image: SnapshotImageRef | undefined): string | undefined {
	if (!image) return undefined;
	const ref = image.asset?._ref;
	const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
	const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET;
	if (typeof ref === "string" && projectId && dataset) {
		const match = ref.match(/^image-([a-f0-9]+)-(\d+x\d+)-(png|jpe?g|webp)$/i);
		if (match) {
			const [, hash, dims, ext] = match;
			const normalizedExt = ext.toLowerCase() === "jpeg" ? "jpg" : ext.toLowerCase();
			return `https://cdn.sanity.io/images/${projectId}/${dataset}/${hash}-${dims}.${normalizedExt}`;
		}
	}
	return sanityImageUrl(image, "design");
}

/** Add derived Sanity CDN preview URLs expected by canvas renderers. */
export function hydrateSnapshotConfig(config: SnapshotConfig) {
	const hydrated = { ...config };
	for (const key of ["front", "backCustom"] as const) {
		const face = hydrated[key] as SnapshotFace | undefined;
		if (!face) continue;
		hydrated[key] = {
			...face,
			...(face.image ? { url: deriveAlphaSafeDesignUrl(face.image) } : {}),
			...(face.processedImage
				? { processedUrl: deriveAlphaSafeDesignUrl(face.processedImage) }
				: {}),
		};
	}
	return hydrated;
}
