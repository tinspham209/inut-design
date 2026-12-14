/* eslint-disable camelcase */
import { Box, Button, Container, Stack, Typography } from "@mui/material";
import type { GetStaticProps } from "next";
import Image from "next/image";
import Link from "next/link";
import { CreativaBreadcrumbs } from "@/components/creativa/Breadcrumbs";
import { CreativaSeo } from "@/components/creativa/Seo";
import { CreativaLayout } from "@/components/layout";
import { CREATIVA_GALLERY, GALLERY_SCENES } from "@/data/creativa/gallery";
import { HOME_CATALOG } from "@/data/creativa/homepage";
import type { NextPageWithLayout } from "@/models/common";
import { validateStaticSlugs } from "@/server/static-paths";
import { trackCreativa } from "@/utils/creativa/analytics";

type Props = { productIds: Record<string, string> };

const SkinGallery: NextPageWithLayout<Props> = ({ productIds }) => {
	const scenes = GALLERY_SCENES.map((scene) => ({
		...scene,
		photos: scene.photos.filter(({ slug }) => !!productIds[slug]),
	})).filter((scene) => scene.photos.length > 0);

	return (
		<>
			<CreativaSeo
				title="Gallery skin MacBook"
				path={CREATIVA_GALLERY}
				description="Xem skin MacBook INUT Creativa trong góc làm việc, buổi nghỉ ở nhà và khi mang máy theo. Mở từng ảnh để xem đúng mẫu."
				noindex={!scenes.length}
			/>
			<Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
				<CreativaBreadcrumbs ancestors={[{ href: "/creativa", label: "Creativa" }]} current="Gallery" />
				<Stack spacing={1.25} sx={{ mt: { xs: 3, md: 5 }, maxWidth: 700 }}>
					<Typography component="h1" sx={{ fontSize: { xs: 30, md: 48 }, fontWeight: 700 }}>
						Skin MacBook trong góc của bạn
					</Typography>
					<Typography color="text.secondary">
						Từ bàn làm việc đến lúc mang máy ra ngoài, mỗi góc nhìn cho thấy họa tiết theo một cách khác.
						Đây là ảnh phối cảnh minh họa, không phải ảnh khách gửi. Mở ảnh để xem đúng mẫu và chọn dòng máy.
					</Typography>
				</Stack>
				{scenes.length > 1 && (
					<Stack component="nav" aria-label="Bối cảnh ảnh" direction="row" gap={1} flexWrap="wrap" mt={2.5}>
						{scenes.map((scene) => (
							<Button key={scene.id} component="a" href={`#${scene.id}`} variant="outlined">
								{scene.label}
							</Button>
						))}
					</Stack>
				)}
				{scenes.map((scene) => (
					<Box component="section" key={scene.id} id={scene.id} aria-labelledby={`${scene.id}-title`}
						sx={{ mt: { xs: 5, md: 7 }, scrollMarginTop: 90 }}>
						<Typography component="h2" id={`${scene.id}-title`} sx={{ fontSize: { xs: 23, md: 30 }, fontWeight: 700 }}>
							{scene.title}
						</Typography>
						<Typography color="text.secondary" sx={{ mt: 0.75, mb: 2.5 }}>{scene.description}</Typography>
						<Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" }, gap: { xs: 1.25, md: 2.5 } }}>
							{scene.photos.map((photo) => (
								<Box
									key={photo.id}
									component={Link}
									href={`${HOME_CATALOG}/${photo.slug}`}
									onClick={() => trackCreativa("cta_click", {
										surface: "gallery",
										cta_name: "gallery_product",
										item_id: productIds[photo.slug],
										target: photo.slug,
										gallery_image: photo.id,
									})}
									sx={{
										display: "block", minWidth: 0, color: "text.primary", textDecoration: "none",
										"&:hover .gallery-card-label": { textDecoration: "underline" },
										"&:focus-visible": { outline: "2px solid currentColor", outlineOffset: 3 },
									}}
								>
									<Box sx={{ position: "relative", aspectRatio: "3 / 4", bgcolor: "#efe6db", overflow: "hidden", borderRadius: 1 }}>
										<Image src={photo.image} alt={photo.alt} unoptimized fill style={{ objectFit: "cover", objectPosition: "50% 58%" }} />
									</Box>
									<Typography className="gallery-card-label" component="span" sx={{ display: "block", mt: 0.75, fontSize: { xs: 13, sm: 15 }, fontWeight: 700 }}>
										Xem {photo.name}
									</Typography>
									<Typography component="span" variant="caption" color="text.secondary" sx={{ display: "block" }}>
										{photo.caption}
									</Typography>
								</Box>
							))}
						</Box>
					</Box>
				))}
				<Stack alignItems="flex-start" sx={{ my: 5 }} spacing={1}>
					{!scenes.length && <Typography>Gallery đang được cập nhật. Bạn vẫn có thể xem các mẫu đang bán.</Typography>}
					<Button component={Link} href={HOME_CATALOG} variant="outlined">Xem tất cả mẫu skin</Button>
				</Stack>
			</Container>
		</>
	);
};

SkinGallery.Layout = CreativaLayout;

export const getStaticProps: GetStaticProps<Props> = async () => {
	const { creativaCatalogApi } = await import("@/api-client/creativa-catalog");
	const slugs = [...new Set(GALLERY_SCENES.flatMap(({ photos }) => photos.map(({ slug }) => slug)))];
	try {
		const products = await creativaCatalogApi.getPublishedCards(slugs);
		validateStaticSlugs(products, "Sanity Creativa gallery");
		return { props: { productIds: Object.fromEntries(products.map((item) => [item.slug.current, item._id])) } };
	} catch {
		return { props: { productIds: {} } };
	}
};

export default SkinGallery;
