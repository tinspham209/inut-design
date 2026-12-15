import { ServiceCard, ServiceCardProps } from "@/components/common/ServiceCard";
import { MainLayout } from "@/components/layout";
import { findRouteByPath, mapChildRoutesToCards } from "@/lib/routeMapToCards";
import { NextPageWithLayout } from "@/models/common";
import { COLOR_CODE } from "@/utils";
import { Box, Breadcrumbs, Button, Container, Grid, Link as MuiLink, Typography } from "@mui/material";
import Link from "next/link";
import React from "react";
import { Seo } from "@/components/common";
import { GetStaticPaths, GetStaticProps } from "next";
import { ROUTE_LIST, RouteItem } from "@/components/common/header/routes";
import { validateStaticPathSegments } from "@/server/static-paths";

interface Props {
	currentPath: string;
	currentRoute: RouteItem;
	cards: ServiceCardProps[];
}

const STICKER_HUB_PATH = "/services/sticker";
const STICKER_HUB_TITLE = "In sticker theo yêu cầu tại Đà Nẵng";
const STICKER_CARD_DESCRIPTIONS: Record<string, string> = {
	"/services/sticker/sticker-sheet":
		"Nhiều hình chung một tờ đế, bóc từng miếng. Hợp làm sticker trang trí hoặc gom tem cho bộ đóng gói.",
	"/services/sticker/sticker-diecut":
		"Từng miếng rời cắt theo viền artwork. Chọn khi cần phát, tặng kèm hoặc bán lẻ từng hình.",
	"/services/sticker/sticker-pack":
		"Nhiều hình sticker cắt rời đóng chung thành một bộ. Hợp cho artist, merch và quà tặng theo chủ đề.",
	"/services/sticker/sticker-magnet":
		"Nam châm dẻo in hình, không dùng keo. Chọn khi cần tháo đổi trên bề mặt có thể giữ nam châm.",
};

const ServiceDynamicPage: NextPageWithLayout<Props> = ({ currentPath, currentRoute, cards }) => {
	if (!currentRoute) {
		return null;
	}

	const isStickerHub = currentPath === STICKER_HUB_PATH;

	return (
		<Box component="section" sx={{ bgcolor: COLOR_CODE.INK }} pt={4} pb={10} minHeight="60vh">
			<Seo
				data={{
					title: isStickerHub
						? `${STICKER_HUB_TITLE} | INUT Design`
						: `${currentRoute.label} - Dịch vụ -  INUT Design`,
					description: isStickerHub
						? "Chọn Sticker Sheet, Diecut, Pack hoặc Sticker Magnet theo cách sử dụng. Xem mẫu và gửi kích thước, số lượng để INUT Design Đà Nẵng tư vấn in."
						: currentRoute.meta?.description ||
							`Khám phá các dịch vụ ${currentRoute.label} chuyên nghiệp tại INUT Design Đà Nẵng.`,
					url: `https://inutdesign.com${currentPath}`,
					thumbnailUrl: isStickerHub
						? "/services/sticker/thumbnail/root.avif"
						: currentRoute.meta?.image || "/branding/ogImage.avif",
					breadcrumbs: [
						{ name: "Trang chủ", item: "/" },
						{ name: "Dịch vụ", item: "/services" },
						{ name: currentRoute.label, item: currentPath },
					],
				}}
			/>

			<Container maxWidth="lg">
				<Breadcrumbs sx={{ mb: 4 }}>
					<MuiLink
						sx={{ color: COLOR_CODE.TEXT_MUTED }}
						underline="hover"
						component={Link}
						href="/"
					>
						Trang chủ
					</MuiLink>
					<MuiLink
						sx={{ color: COLOR_CODE.TEXT_MUTED }}
						underline="hover"
						component={Link}
						href="/services"
					>
						Dịch vụ
					</MuiLink>
					<Typography sx={{ color: COLOR_CODE.WHITE }}>{currentRoute.label}</Typography>
				</Breadcrumbs>

				<Box mb={6}>
					<Typography
						variant="h3"
						component="h1"
						fontWeight="800"
						gutterBottom
						sx={{ color: COLOR_CODE.WHITE }}
					>
						{isStickerHub ? STICKER_HUB_TITLE : currentRoute.label}
					</Typography>
					<Typography
						variant="h6"
						component="p"
						sx={{ color: COLOR_CODE.TEXT_MUTED, maxWidth: 800, fontWeight: 400 }}
					>
						{isStickerHub
							? "Đặt in sticker tại INUT Design cho bao bì, quà tặng hoặc bộ merch. Chọn theo cách bạn muốn dùng: bóc từ tờ, phát từng miếng, đóng thành bộ hay gắn bằng nam châm."
							: currentRoute.meta?.description}
					</Typography>
				</Box>

				{isStickerHub && (
					<Typography
						component="h2"
						variant="h5"
						fontWeight={700}
						sx={{ color: COLOR_CODE.WHITE, mb: 2 }}
					>
						Bạn cần in loại sticker nào?
					</Typography>
				)}

				{cards.length > 0 ? (
					<Grid container spacing={1}>
						{cards.map((card) => (
							<Grid item key={card.href} xs={12} sm={6} md={3}>
								<ServiceCard
									{...card}
									headingComponent={isStickerHub ? "h3" : "h2"}
									description={
										isStickerHub
											? STICKER_CARD_DESCRIPTIONS[card.href] || card.description
											: card.description
									}
								/>
							</Grid>
						))}
					</Grid>
				) : (
					<Box
						sx={{
							p: 8,
							textAlign: "center",
							bgcolor: COLOR_CODE.INK_3,
							borderRadius: 4,
							border: `2px dashed ${COLOR_CODE.INK_4}`,
						}}
					>
						<Typography variant="body1" sx={{ color: COLOR_CODE.TEXT_MUTED }}>
							Đang cập nhật thêm các nội dung cho dịch vụ này...
						</Typography>
					</Box>
				)}

				{isStickerHub && (
					<Box component="section" sx={{ mt: 5 }}>
						<Typography
							component="h2"
							variant="h5"
							fontWeight={700}
							sx={{ color: COLOR_CODE.WHITE, mb: 1 }}
						>
							Cần báo giá in sticker?
						</Typography>
						<Typography sx={{ color: COLOR_CODE.TEXT_MUTED, maxWidth: 680, mb: 2 }}>
							Cho xưởng biết kích thước, số lượng và bạn sẽ dán hoặc phát sticker như thế nào.
							Nếu đã có file thiết kế, ghi rõ để xưởng tư vấn quy cách trước khi in.
						</Typography>
						<Button component={Link} href="/contact/form" variant="contained" color="primary">
							Gửi yêu cầu báo giá sticker
						</Button>
					</Box>
				)}
			</Container>
		</Box>
	);
};

export const getStaticPaths: GetStaticPaths = async () => {
	const paths: { params: { slug: string[] } }[] = [];

	/**
	 * Helper function to recursively find all branch routes under /services
	 */
	const extractPaths = (routes: RouteItem[]) => {
		for (const route of routes) {
			const pathSegments = route.path.split("/").filter(Boolean);
			// We only care about /services/* paths that have children (category pages)
			if (pathSegments[0] === "services" && pathSegments.length > 1 && route.children) {
				// The slug should be the segments AFTER /services
				const slug = pathSegments.slice(1);
				paths.push({ params: { slug } });
			}

			if (route.children) {
				extractPaths(route.children);
			}
		}
	};

	extractPaths(ROUTE_LIST);

	return {
		paths: validateStaticPathSegments(
			paths.map((entry) => entry.params.slug),
			"services route tree"
		).map((slug) => ({ params: { slug } })),
		fallback: false, // Or 'blocking' if you expect more routes to be added dynamically
	};
};

export const getStaticProps: GetStaticProps<Props> = async ({ params }) => {
	const slug = params?.slug as string[];
	const currentPath = `/services/${slug.join("/")}`;
	const currentRoute = findRouteByPath(currentPath);

	if (!currentRoute) {
		return {
			notFound: true,
		};
	}

	const cards = mapChildRoutesToCards(currentPath);

	return {
		props: {
			currentPath,
			currentRoute,
			cards,
		},
	};
};

ServiceDynamicPage.Layout = MainLayout;

export default ServiceDynamicPage;
