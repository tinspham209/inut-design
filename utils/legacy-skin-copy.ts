import type { Product } from "@/models/products";

type SkinCopy = { name: string; description: string };

const designCopy: Record<string, SkinCopy & { imageRefs: string[] }> = {
	"nui-va-may-2": {
		name: "Núi và mây – Núi non, mặt trời cam",
		description: "Mẫu skin laptop tông kem với núi non, mặt trời cam trên mặt lưng; họa tiết núi nhẹ nhàng trên bàn phím và khu vực kê tay.",
		imageRefs: [
			"image-944835a4a477e494a565d2f6c159941f9dc43fab-1280x720-webp",
			"image-86070b1a27e98a0cd47470d3951fdd0f07aa3139-1280x720-webp",
		],
	},
	"nui-va-may-3": {
		name: "Núi và mây – Gấu trên nền xanh đậm",
		description: "Mẫu skin laptop nền xanh đậm, minh họa gấu và gấu trúc bên những tán cây trên mặt lưng; bàn phím phối nhiều màu.",
		imageRefs: [
			"image-c2a85efa3fee2c334cf0cc43196172e8e94cad2e-1280x720-webp",
			"image-601710678e186f70d6aaa442411db45b8978adbd-1280x720-webp",
		],
	},
};

// Only disambiguate the two verified legacy entries while their CMS copy and
// reference photos still match. Later editorial or artwork changes take precedence.
export function getLegacySkinCopy(product: Pick<Product, "slug" | "name" | "details" | "image">): SkinCopy | undefined {
	if (!Object.prototype.hasOwnProperty.call(designCopy, product.slug.current)) return undefined;
	const entry = designCopy[product.slug.current];
	if (
		!entry ||
		product.name !== "Núi và mây" ||
		product.details !== "Skin laptop Núi và mây" ||
		!entry.imageRefs.every((ref) => product.image.some((image) => image.asset?._ref === ref))
	) {
		return undefined;
	}
	return { name: entry.name, description: entry.description };
}
