import { lightersApi } from "@/api-client/lighters";
import { sanityImageUrl } from "@/api-client/sanity-image";
import { Seo } from "@/components/common";
import BlockContentWrapper from "@/components/common/block-content";
import { MainLayout } from "@/components/layout";
import { validateStaticSlugs } from "@/server/static-paths";
import ActionButtons from "@/components/lighter-detail/ActionButtons";
import BreadcrumbsNav from "@/components/lighter-detail/BreadcrumbsNav";
import DescriptionAccordion from "@/components/lighter-detail/DescriptionAccordion";
import InfoPanel from "@/components/lighter-detail/InfoPanel";
import PriceAccordion from "@/components/lighter-detail/PriceAccordion";
import RelatedProducts from "@/components/lighter-detail/RelatedProducts";
import { StaticContentEachPage } from "@/models";
import { LighterProduct, LighterProductWithType, LighterType } from "@/models/cart";
import { NextPageWithLayout } from "@/models/common";
import { trackViewProduct } from "@/utils/analytics";
import { formatPrice, getPriceTierOptions } from "@/utils/priceCalculator";
import { COLOR_CODE } from "@/utils";
import { Box, Card, CardContent, Container, Grid, Typography } from "@mui/material";
import { GetStaticPaths, GetStaticProps } from "next";
import dynamic from "next/dynamic";
import React from "react";
// Removed legacy Seo usage; using SEOHead component for meta + structured data

// Dynamically import Gallery (depends on carousel & lightbox which are browser only)
const Gallery = dynamic(() => import("@/components/lighter-detail/Gallery"), { ssr: false });

type Props = {
	lighter: LighterProductWithType;
	lighters: LighterProduct[];
	lighterType: LighterType | null;
	staticContent?: StaticContentEachPage;
};

const LighterDetail: NextPageWithLayout = ({
	lighter,
	lighters,
	lighterType,
	staticContent,
}: Props) => {
	const priceTiers = React.useMemo(() => {
		if (!lighterType?.priceTiers) return [];
		return getPriceTierOptions(lighterType.priceTiers);
	}, [lighterType]);

	const priceRange = React.useMemo(() => {
		if (!lighterType?.priceTiers || lighterType.priceTiers.length === 0) {
			return { min: "Liên hệ", max: "Liên hệ" };
		}
		const prices = lighterType.priceTiers.map((tier) => tier.price);
		return { min: formatPrice(Math.min(...prices)), max: formatPrice(Math.max(...prices)) };
	}, [lighterType]);

	const [quantity, setQuantity] = React.useState(
		priceTiers.length > 0 ? priceTiers[0].quantity : 1
	);

	const galleryImages = React.useMemo(() => {
		return lighter.image.map((img) => ({
			_key: img._key,
			url: sanityImageUrl(img, "thumbnail"),
			alt: lighter.name,
			thumbUrl: sanityImageUrl(img, "small"),
		}));
	}, [lighter.image, lighter.name]);

	const relatedProducts = React.useMemo(() => {
		return lighters.slice(0, 12).map((product) => ({
			_id: product._id,
			name: product.name,
			slug: product.slug,
			image: product.image,
			imageUrl: sanityImageUrl(product.image[0], "card"),
		}));
	}, [lighters]);

	type SanityChild = { text?: string };
	const productStructuredData = React.useMemo(() => {
		const descriptionText = lighter.details
			? lighter.details[0]?.children?.map((c: SanityChild) => c.text || "").join(" ")
			: "";
		return JSON.stringify({
			"@context": "https://schema.org/",
			"@type": "Product",
			name: lighter.name,
			image: galleryImages.slice(0, 1).map((img) => img.url),
			description: descriptionText,
			sku: `INUT-L-${lighter._id}`,
			brand: { "@type": "Brand", name: "INUT Design" },
			offers: {
				"@type": "AggregateOffer",
				lowPrice:
					priceTiers.length > 0 ? Math.min(...priceTiers.map((tier) => tier.price)) : undefined,
				highPrice:
					priceTiers.length > 0 ? Math.max(...priceTiers.map((tier) => tier.price)) : undefined,
				priceCurrency: "VND",
				offerCount: priceTiers.length,
				availability: "https://schema.org/InStock",
				url: `https://inutdesign.com/san-pham/lighters/${lighter.slug.current}`,
			},
		});
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [lighter.name, lighter.details, galleryImages, priceTiers, lighter._id, lighter.slug.current]);

	// Track product view on mount
	React.useEffect(() => {
		if (lighter && lighterType) {
			const avgPrice =
				priceTiers.length > 0
					? priceTiers.reduce((sum, tier) => sum + tier.price, 0) / priceTiers.length
					: 0;
			trackViewProduct({
				id: lighter._id,
				name: lighter.name,
				category: "Lighters",
				variant: lighterType.name,
				price: avgPrice,
			});
		}
	}, [lighter, lighterType, priceTiers]);

	return (
		<>
			<Seo
				data={{
					title: `${lighter.name} - Bật lửa - Sản phẩm - INUT Design`,
					description: `${lighter.name} - ${lighterType?.name || "Bật lửa Custom"}. Giá từ ${
						priceRange.min
					} - ${priceRange.max}`,
					url: `https://inutdesign.com/san-pham/lighters/${lighter.slug.current}`,
					thumbnailUrl: galleryImages[0]?.url,
					productStructuredData: productStructuredData,
					breadcrumbs: [
						{ name: "Trang chủ", item: "/" },
						{ name: "Sản phẩm", item: "/san-pham" },
						{ name: "Lighters", item: "/san-pham/lighters" },
						{ name: lighter.name, item: `/san-pham/lighters/${lighter.slug.current}` },
					],
				}}
			/>
			<Box component="section" sx={{ pt: 2, bgcolor: COLOR_CODE.INK }}>
				<Container maxWidth="lg">
					<BreadcrumbsNav lighterName={lighter.name} lighterSlug={lighter.slug.current} />
					<Grid container spacing={3}>
						<Grid item xs={12} md={6}>
							<Gallery images={galleryImages} productName={lighter.name} />
							<Card
								sx={{
									mt: 3,
									borderRadius: 2,
									bgcolor: COLOR_CODE.INK_3,
									border: `1px solid ${COLOR_CODE.INK_4}`,
								}}
							>
								<CardContent>
									<Typography
										variant="subtitle1"
										fontWeight={600}
										gutterBottom
										sx={{ color: COLOR_CODE.WHITE }}
									>
										Cam Kết Mua Sản Phẩm tại INUT
									</Typography>
									<Box mt={1}>
										<BlockContentWrapper blocks={staticContent?.camKetMuaHang} />
									</Box>
								</CardContent>
							</Card>
						</Grid>
						<Grid item xs={12} md={6}>
							<Box
								sx={{
									position: { md: "sticky" },
									top: { md: 90 },
									border: `1px solid ${COLOR_CODE.INK_4}`,
									borderRadius: 2,
									p: 2.5,
									backgroundColor: COLOR_CODE.INK_3,
								}}
							>
								<InfoPanel lighter={lighter} lighterType={lighterType} priceRange={priceRange} />
								<Box mb={1}>
									<DescriptionAccordion
										details={lighter.details}
										lighterTypeDescription={lighterType?.description}
									/>
									<PriceAccordion
										priceTiers={priceTiers}
										quantity={quantity}
										setQuantity={setQuantity}
									/>
								</Box>

								<ActionButtons lighter={lighter} lighterType={lighterType} quantity={quantity} />
							</Box>
						</Grid>
					</Grid>
				</Container>
			</Box>
			<RelatedProducts products={relatedProducts} />
		</>
	);
};

interface LighterSlugDoc {
	_id?: string;
	slug: { current: string } | null;
	lighterType?: { _id?: string } | null;
}
export const getStaticPaths: GetStaticPaths = async () => {
	const lighters: LighterSlugDoc[] = await lightersApi.getAllLighterSlugs();
	const slugs = validateStaticSlugs(lighters, "Sanity lighterProducts", {
		requiredRelations: ["lighterType"],
	});
	return { paths: slugs.map((slug) => ({ params: { slug } })), fallback: false };
};

export const getStaticProps: GetStaticProps<Props> = async ({ params }) => {
	const slug = params?.slug as string;
	if (!slug) {
		return { notFound: true };
	}
	try {
		const lighter = await lightersApi.getLighterWithTypeBySlug(slug);
		if (!lighter) {
			return { notFound: true };
		}
		const { lighters, staticContent } = await lightersApi.getRelatedPageContent();
		const lighterType: LighterType | null = lighter.lighterTypeDetails || null;

		return {
			props: {
				lighter,
				lighters: lighters.filter((l: LighterProduct) => !l._id.includes("drafts")),
				lighterType,
				staticContent,
			},
		};
	} catch (error) {
		console.error("Error in getStaticProps", error);
		return { notFound: true };
	}
};

LighterDetail.Layout = MainLayout;
export default LighterDetail;
