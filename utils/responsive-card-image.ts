import cardImageVariants from "@/data/card-image-variants.json";

type CardImageVariant = {
	src: string;
	srcSet?: string;
};

const variants = cardImageVariants as Record<string, string>;
const widths = [320, 640, 960];

export function responsiveCardImage(src: string): CardImageVariant {
	const asset = variants[src];
	if (!asset) return { src, srcSet: undefined };
	const publicPaths = widths.map(
		(width) => `/assets/card-images/${asset}-${width}w.avif`,
	);
	return {
		src: publicPaths[0],
		srcSet: publicPaths.map((url, index) => `${url} ${widths[index]}w`).join(", "),
	};
}
