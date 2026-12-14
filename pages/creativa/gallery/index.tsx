/* eslint-disable camelcase */
import { Box, Button, Container, ImageList, ImageListItem, Stack, Typography } from "@mui/material";
import type { GetStaticProps } from "next";
import Image from "next/image";
import Link from "next/link";
import { CreativaBreadcrumbs } from "@/components/creativa/Breadcrumbs";
import { CreativaSeo } from "@/components/creativa/Seo";
import { CreativaLayout } from "@/components/layout";
import { CREATIVA_GALLERY, GALLERY_PHOTOS } from "@/data/creativa/gallery";
import { HOME_CATALOG } from "@/data/creativa/homepage";
import type { NextPageWithLayout } from "@/models/common";
import { validateStaticSlugs } from "@/server/static-paths";
import { trackCreativa } from "@/utils/creativa/analytics";

type Props = { productIds: Record<string, string> };

const SkinGallery: NextPageWithLayout<Props> = ({ productIds }) => {
	const photos = GALLERY_PHOTOS.filter(({ slug }) => !!productIds[slug]);

	return (
		<>
			<CreativaSeo
				title="Gallery skin MacBook"
				path={CREATIVA_GALLERY}
				description="Từ bàn làm việc buổi sáng, tách cà phê giờ nghỉ đến những chuyến đi mỗi ngày — ngắm nhìn skin MacBook INUT Creativa trong từng khoảnh khắc đời thường."
				noindex={!photos.length}
			/>
			<Container maxWidth="xl" sx={{ py: { xs: 1.5, md: 2.5 }, px: { xs: 1.5, md: 3 } }}>
				<CreativaBreadcrumbs ancestors={[{ href: "/creativa", label: "Creativa" }]} current="Gallery" />
				<Box sx={{ mt: 0.5, mb: 1.5, maxWidth: 680 }}>
					<Typography component="h1" sx={{ fontSize: { xs: 24, md: 32 }, fontWeight: 700, lineHeight: 1.15 }}>
						MacBook theo bạn qua từng góc quen.
					</Typography>
					<Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
						Từ bàn làm việc buổi sáng, tách cà phê giờ nghỉ đến những chuyến đi ngang phố — mỗi họa tiết đều mang một câu chuyện riêng.
					</Typography>
				</Box>

				{photos.length > 0 ? (
					<ImageList
						variant="masonry"
						cols={4}
						gap={10}
						sx={{
							m: 0,
							columnCount: { xs: "2 !important", sm: "3 !important", md: "4 !important" },
							columnGap: { xs: "8px !important", md: "12px !important" },
						}}
					>
						{photos.map((photo) => (
							<ImageListItem
								key={photo.id}
								sx={{
									mb: { xs: "8px !important", md: "12px !important" },
									borderRadius: 1,
									overflow: "hidden",
									bgcolor: "#efe6db",
								}}
							>
								<Box
									component={Link}
									href={`${HOME_CATALOG}/${photo.slug}`}
									aria-label={`Xem ${photo.name}`}
									onClick={() =>
										trackCreativa("cta_click", {
											surface: "gallery",
											cta_name: "gallery_product",
											product_id: productIds[photo.slug],
											target: photo.slug,
											gallery_image: photo.id,
										})
									}
									sx={{
										display: "block",
										position: "relative",
										lineHeight: 0,
										"&:focus-visible": { outline: "2px solid currentColor", outlineOffset: 2 },
										"& .gallery-pill": { opacity: { xs: 0.9, md: 0 }, transition: "opacity .2s ease" },
										"@media (hover: hover)": { "&:hover .gallery-pill": { opacity: 1 } },
									}}
								>
									<Image
										src={photo.image}
										alt={photo.alt}
										width={photo.width}
										height={photo.height}
										unoptimized
										sizes="(min-width: 900px) 25vw, (min-width: 600px) 33vw, 50vw"
										style={{ width: "100%", height: "auto", display: "block" }}
									/>
									<Typography
										className="gallery-pill"
										component="span"
										sx={{
											position: "absolute",
											left: 8,
											bottom: 8,
											px: 1,
											py: 0.35,
											borderRadius: 10,
											bgcolor: "rgba(255, 252, 242, 0.9)",
											color: "#24150f",
											fontSize: 11,
											fontWeight: 700,
											lineHeight: 1.2,
											pointerEvents: "none",
										}}
									>
										{photo.name}
									</Typography>
								</Box>
							</ImageListItem>
						))}
					</ImageList>
				) : (
					<Stack alignItems="flex-start" sx={{ my: 3 }} spacing={1}>
						<Typography>Gallery đang được cập nhật. Bạn vẫn có thể xem các mẫu đang bán.</Typography>
						<Button component={Link} href={HOME_CATALOG} variant="outlined">
							Xem tất cả mẫu skin
						</Button>
					</Stack>
				)}
			</Container>
		</>
	);
};

SkinGallery.Layout = CreativaLayout;

export const getStaticProps: GetStaticProps<Props> = async () => {
	const { creativaCatalogApi } = await import("@/api-client/creativa-catalog");
	const slugs = [...new Set(GALLERY_PHOTOS.map(({ slug }) => slug))];
	try {
		const products = await creativaCatalogApi.getPublishedCards(slugs);
		validateStaticSlugs(products, "Sanity Creativa gallery");
		return { props: { productIds: Object.fromEntries(products.map((item) => [item.slug.current, item._id])) } };
	} catch {
		return { props: { productIds: {} } };
	}
};

export default SkinGallery;
