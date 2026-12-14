/* eslint-disable camelcase */
import {
	Accordion,
	AccordionDetails,
	AccordionSummary,
	Alert,
	Box,
	Button,
	Grid,
	Stack,
	Typography,
} from "@mui/material";
import { keyframes } from "@mui/material/styles";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import AddIcon from "@mui/icons-material/Add";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { ConceptImage } from "@/components/creativa/ConceptImage";
import { CreativaDesignCard } from "@/components/creativa/DesignCard";
import {
	HOME_CATALOG,
	HOME_DETAILS,
	HOME_GUIDES,
	MACBOOK_MODEL_GUIDE,
	HOME_STYLES,
} from "@/data/creativa/homepage";
import { CREATIVA_GALLERY, GALLERY_TEASER } from "@/data/creativa/gallery";
import type { CreativaCatalogPage } from "@/models/creativa";
import { trackCreativa } from "@/utils/creativa/analytics";

const orange = "#ae3500";
const blue = "#cbe7f7";
const brown = "#49261d";
const cream = "#fffcf2";
const headingFont = '"Be Vietnam Pro", Roboto, Arial, sans-serif';
const section = { px: { xs: 2, sm: 3, md: 5 }, py: { xs: 5, md: 8 } };
const tickerMove = keyframes`
	from { transform: translateX(0); }
	to { transform: translateX(-50%); }
`;
const trustItems = ["Chọn họa tiết", "Đúng dòng máy", "Thêm màu riêng"];
const title = {
	fontFamily: headingFont,
	fontSize: { xs: 28, sm: 34, md: 46 },
	fontWeight: 700,
	letterSpacing: "-.045em",
	lineHeight: 1.15,
};

function HomeLink({
	children,
	name,
	href = HOME_CATALOG,
	outlined = false,
}: {
	children: ReactNode;
	name: string;
	href?: string;
	outlined?: boolean;
}) {
	return (
		<Button
				
				variant={outlined ? "outlined" : "text"}
				endIcon={<ArrowForwardIcon />}
				onClick={() => trackCreativa("cta_click", { surface: "home_v2", cta_name: name })}
				sx={{
					color: brown,
					fontFamily: '"Be Vietnam Pro", Roboto, sans-serif',
					fontSize: { xs: 13, md: 13 },
					minHeight: 44,
					fontWeight: 700,
					borderColor: orange,
					borderRadius: 20,
					px: outlined ? 2.5 : 0,
					bgcolor: outlined ? cream : "transparent",
					"&:hover": { borderColor: orange, bgcolor: outlined ? "#fff" : "transparent" },
				}}
			 component={Link} href={href}>
				{children}
			</Button>
	);
}

function Products({
	catalog,
	error,
}: {
	catalog: CreativaCatalogPage | null;
	error: string | null;
}) {
	const impressed = useRef(new Set<string>());
	useEffect(() => {
		if (!catalog) return;
		const unseen = catalog.items
			.map((product, index) => ({ product, index }))
			.filter(({ product }) => !impressed.current.has(product._id));
		if (!unseen.length) return;
		unseen.forEach(({ product }) => impressed.current.add(product._id));
		trackCreativa(
			"view_item_list",
			{
				surface: "home",
				item_list_id: "creativa_home_skin_laptop",
				item_count: unseen.length,
				item_positions: unseen.map(({ index }) => index).join(","),
				price_basis: catalog.fromPrice !== null ? "from_active_coverage" : "unavailable",
			},
			unseen.map(({ product, index }) => ({
				item_id: product._id,
				item_name: product.name,
				item_category: "skin-laptop",
				item_list_id: "creativa_home_skin_laptop",
				index,
				quantity: 1,
				...(catalog.fromPrice !== null && { price: catalog.fromPrice }),
			}))
		);
	}, [catalog]);
	return (
		<Box component="section" aria-labelledby="v2-products" sx={section}>
			<Stack
				direction={{ xs: "column", sm: "row" }}
				justifyContent="space-between"
				alignItems={{ xs: "flex-start", sm: "center" }}
				gap={{ xs: 0, sm: 1 }}
				mb={1}
				sx={{ "& > .MuiButton-root": { flexShrink: 0, whiteSpace: "nowrap" } }}
			>
				<Typography component="h2" id="v2-products" sx={title}>
					Bạn thấy mình trong mẫu nào?
				</Typography>
				<HomeLink name="view_all">Xem tất cả</HomeLink>
			</Stack>
			<Typography sx={{ maxWidth: 620, mb: 3 }}>
				Caro vui mắt, sọc nhẹ nhàng hay hoa lá ngẫu hứng. Chọn họa tiết khiến bạn muốn mở máy mỗi
				ngày.
			</Typography>
			{error ? (
				<Alert severity="error">{error} Mở danh mục để thử lại.</Alert>
			) : !catalog?.items.length ? (
				<Alert severity="info">
					Bộ sưu tập đang được chuẩn bị. Sản phẩm sẽ hiển thị khi được công bố.
				</Alert>
			) : (
				<Grid container spacing={{ xs: 1.5, md: 3 }}>
					{catalog.items.map((product, index) => (
						<Grid item xs={6} md={3} key={product._id}>
							<CreativaDesignCard
								product={product}
								fromPrice={catalog.fromPrice}
								position={index}
								surface="home"
							/>
						</Grid>
					))}
				</Grid>
			)}
		</Box>
	);
}

export function CreativaHomepage({
	catalog,
	catalogError,
	styleSlugs,
	teaserSlugs,
}: {
	catalog: CreativaCatalogPage | null;
	catalogError: string | null;
	styleSlugs: string[];
	teaserSlugs: string[];
}) {
	const styles = HOME_STYLES.filter(({ slug }) => styleSlugs.includes(slug));
	const teaser = GALLERY_TEASER.filter(({ slug }) => teaserSlugs.includes(slug));
	return (
		<Box
			sx={{
				bgcolor: cream,
				color: brown,
				fontFamily: '"Nunito Sans", Roboto, Arial, sans-serif',
				"& .MuiTypography-root": { fontFamily: "inherit" },
				"& .MuiTypography-root:is(h1, h2)": {
					fontFamily: headingFont,
				},
				"& a:not(.MuiButton-root)": { color: brown },
			}}
		>
			<Box
				component="section"
				aria-labelledby="v2-hero"
				sx={{ position: "relative", bgcolor: "#e9e5e0" }}
			>
				<Box
					sx={{
						position: "relative",
						height: { xs: 440, sm: 560, md: "min(53vw, 760px)" },
						minHeight: { md: 580 },
					}}
				>
					<Image
						src="/creativa/homepage/hero.jpg"
						alt="Người ngồi trên sofa cùng các mẫu MacBook kẻ sọc, caro và hoa"
						fill
						style={{ objectFit: "cover", objectPosition: "center" }}
						priority
						sizes="100vw"
					/>
					<Box
						sx={{
							position: "absolute",
							inset: 0,
							background:
								"linear-gradient(180deg,rgba(255,252,242,.55),transparent 40%,rgba(73,38,29,.05))",
						}}
					/>
					<Box
						sx={{
							position: "absolute",
							top: { xs: 18, md: 26 },
							left: { xs: 16, md: 40 },
							right: 16,
						}}
					>
						<Typography
							component="h1"
							id="v2-hero"
							sx={{
								...title,
								fontSize: { xs: "12vw", sm: "11.5vw", md: "10.5vw" },
								whiteSpace: "nowrap",
								letterSpacing: "-.055em",
								color: "#fd4d01",
								lineHeight: 1,
							}}
						>
							Skin MacBook
						</Typography>
						<Typography
							sx={{ fontSize: { xs: 15, md: 23 }, fontWeight: 700, fontStyle: "italic", mt: 0.5 }}
						>
							Đổi skin. Bật cá tính.
						</Typography>
					</Box>
					<Box sx={{ position: "absolute", left: { xs: 16, md: 40 }, bottom: { xs: 18, md: 35 } }}>
						<HomeLink name="hero_shop" outlined>
							Chọn skin hợp gu
						</HomeLink>
					</Box>
				</Box>
				<Box sx={{ py: 2, bgcolor: "#fff", overflow: "hidden" }}>
					<Box
						sx={{
							display: "flex",
							width: "max-content",
							minWidth: "200%",
							animation: `${tickerMove} 22s linear infinite`,
							"&:hover": { animationPlayState: "paused" },
							"@media (prefers-reduced-motion: reduce)": {
								animation: "none",
								width: "100%",
								minWidth: 0,
							},
						}}
					>
						{[0, 1].map((copy) => (
							<Stack
								key={copy}
								direction="row"
								aria-hidden={copy === 1 ? true : undefined}
								sx={{
									width: "50%",
									flexShrink: 0,
									"@media (prefers-reduced-motion: reduce)": {
										width: "100%",
										...(copy === 1 && { display: "none" }),
									},
								}}
							>
								{trustItems.map((item) => (
									<Typography
										key={item}
										sx={{
											textAlign: "center",
											fontSize: { xs: 10, sm: 12 },
											fontWeight: 700,
											lineHeight: 1.3,
											flex: 1,
											whiteSpace: "nowrap",
											px: 1,
										}}
									>
										{item}
									</Typography>
								))}
							</Stack>
						))}
					</Box>
				</Box>
			</Box>

			<Box component="section" sx={{ ...section, bgcolor: blue, textAlign: "center" }}>
				<Typography component="h2" sx={{ ...title, color: orange, maxWidth: 760, mx: "auto" }}>
					MacBook cũng có outfit riêng.
				</Typography>
				<Typography sx={{ maxWidth: 760, mx: "auto", mt: 2, mb: 2, fontSize: { xs: 14, md: 16 } }}>
					Tối giản hôm nay, nổi bật ngày mai. Một chiếc skin cũng đủ để chiếc MacBook quen thuộc
					mang màu sắc của bạn.
				</Typography>
				<HomeLink name="manifesto" outlined>
					Khám phá bộ sưu tập
				</HomeLink>
			</Box>

			<Box component="section" aria-labelledby="v2-models" sx={section}>
				<Typography variant="overline" sx={{ letterSpacing: ".12em", fontWeight: 700 }}>
					CHỌN ĐÚNG DÒNG MÁY
				</Typography>
				<Typography component="h2" id="v2-models" sx={{ ...title, mb: 1.5 }}>
					Trước hết, bạn dùng MacBook nào?
				</Typography>
				<Typography sx={{ mb: 2, color: "text.secondary" }}>
					Neo, Air hay Pro? Mở mẫu bạn thích, rồi kiểm tra tùy chọn dòng máy trước khi đặt.
				</Typography>
				<Stack
					direction={{ xs: "column", sm: "row" }}
					alignItems={{ xs: "flex-start", sm: "center" }}
					gap={{ xs: 0.5, sm: 2 }}
				>
					<HomeLink name="model_catalog" outlined>
						Xem mẫu rồi chọn model
					</HomeLink>
					<HomeLink name="model_guide" href={MACBOOK_MODEL_GUIDE}>
						Chưa biết model máy?
					</HomeLink>
				</Stack>
			</Box>

			{styles.length > 0 && (
				<Box component="section" aria-labelledby="v2-style" sx={{ ...section, pt: { xs: 1, md: 3 } }}>
					<Typography component="h2" id="v2-style" sx={{ ...title, mb: 1.5 }}>
						{styles.length === 3 ? "Cùng một góc, ba kiểu skin." : "Chọn họa tiết bạn thích."}
					</Typography>
					<Typography sx={{ mb: 2.5, color: "text.secondary" }}>
						Ảnh phối cảnh minh họa. Mở từng mẫu để xem ảnh sản phẩm và tùy chọn dòng máy.
					</Typography>
					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: { sm: "repeat(3, minmax(0, 1fr))" },
							gridAutoColumns: { xs: "76%", sm: "auto" },
							gridAutoFlow: { xs: "column", sm: "row" },
							gap: { xs: 1.5, sm: 2.5 },
							overflowX: { xs: "auto", sm: "visible" },
							scrollSnapType: { xs: "x mandatory", sm: "none" },
							p: 0.75,
							m: -0.75,
						}}
					>
						{styles.map(({ slug, title: name, image }) => (
							<Box
								key={slug}
								component={Link}
								href={`${HOME_CATALOG}/${slug}`}
								onClick={() =>
									trackCreativa("cta_click", {
										surface: "home_v2",
										cta_name: "style_catalog",
										target: slug,
									})
								}
								sx={{
									display: "block",
									minWidth: 0,
									scrollSnapAlign: "start",
									textDecoration: "none",
									"&:hover h3": { textDecoration: "underline" },
									"&:focus-visible": { outline: `2px solid ${orange}`, outlineOffset: 4 },
								}}
							>
								<Box sx={{ position: "relative", aspectRatio: "3 / 4", bgcolor: blue }}>
									<Image
										src={image}
										unoptimized
										alt=""
										fill
										style={{ objectFit: "cover", objectPosition: "50% 58%" }}
										sizes="(min-width: 600px) 33vw, 76vw"
									/>
								</Box>
								<Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} mt={1.25}>
									<Typography component="h3" sx={{ fontSize: 17, fontWeight: 700 }}>
										{name}
									</Typography>
									<ArrowForwardIcon sx={{ color: orange }} />
								</Stack>
							</Box>
						))}
					</Box>
				</Box>
			)}

			<Box
				component="section"
				aria-labelledby="v2-outfit"
				sx={{ display: "grid", gridTemplateColumns: { md: "1fr 1fr" }, bgcolor: "#e8f4fa" }}
			>
				<ConceptImage
					src="/creativa/homepage/editorial.jpg"
					alt="MacBook họa tiết sọc được sử dụng tại bàn làm việc"
					aspect="4 / 3"
				/>
				<Stack alignItems="flex-start" justifyContent="center" gap={2} sx={section}>
					<Typography component="h2" id="v2-outfit" sx={title}>
						Từng họa tiết đều có điều để kể.
					</Typography>
					<Typography sx={{ maxWidth: 500 }}>
						Tụi mình tin một ô caro, vài đường kẻ hay nhành hoa cũng đủ tạo khác biệt. INUT Creativa
						làm skin để bạn mang cái gu ấy đi khắp nơi.
					</Typography>
					<HomeLink name="outfit">Gặp INUT Creativa</HomeLink>
				</Stack>
			</Box>

			<Products catalog={catalog} error={catalogError} />

			{teaser.length > 0 && (
				<Box component="section" aria-labelledby="v2-lifestyle" sx={{ ...section, bgcolor: "#e8f4fa" }}>
					<Typography component="h2" id="v2-lifestyle" sx={title}>
						Nhìn gần từng họa tiết.
					</Typography>
					<Typography sx={{ my: 1.5 }}>
						Từ caro đỏ đến sọc nhẹ, xem các phối cảnh minh họa trong gallery Creativa.
					</Typography>
					<Grid container spacing={{ xs: 1, md: 2 }} sx={{ maxWidth: 780 }}>
						{teaser.map((photo) => (
							<Grid item xs={4} key={photo.id}>
								<Box sx={{ position: "relative", aspectRatio: "3 / 4", overflow: "hidden", bgcolor: cream }}>
									<Image src={photo.image} alt={`Phối cảnh skin ${photo.name}`} unoptimized fill
										style={{ objectFit: "cover", objectPosition: "50% 58%" }} />
								</Box>
							</Grid>
						))}
					</Grid>
					<Box mt={2}>
						<HomeLink name="gallery_open" href={CREATIVA_GALLERY} outlined>Xem gallery skin</HomeLink>
					</Box>
				</Box>
			)}

			<Box
				component="section"
				aria-labelledby="v2-details"
				sx={{
					...section,
					display: "grid",
					gridTemplateColumns: { md: "1.1fr 1fr" },
					gap: { xs: 3, md: 6 },
					alignItems: "start",
				}}
			>
				<Box>
					<Typography component="h2" id="v2-details" sx={{ ...title, mb: 3 }}>
						Skin INUT có gì hay?
					</Typography>
					{HOME_DETAILS.map((detail) => (
						<Accordion
							key={detail.id}
							disableGutters
							elevation={0}
							onChange={(_, expanded) =>
								trackCreativa("cta_click", {
									surface: "home_v2_details",
									cta_name: "detail_toggle",
									target: detail.id,
									action: expanded ? "expand" : "collapse",
								})
							}
							sx={{
								bgcolor: "transparent",
								borderTop: "1px solid #bca89e",
								"&:before": { display: "none" },
								"&:last-of-type": { borderBottom: "1px solid #bca89e" },
							}}
						>
							<AccordionSummary
								expandIcon={<AddIcon />}
								id={`v2-${detail.id}`}
								aria-controls={`v2-${detail.id}-content`}
								sx={{ px: 0, minHeight: 58 }}
							>
								<Typography component="h3" sx={{ fontWeight: 700, fontSize: { xs: 14, md: 16 } }}>
									{detail.title}
								</Typography>
							</AccordionSummary>
							<AccordionDetails sx={{ px: 0, pb: 3 }}>
								<Typography>
									{detail.id === "application" ? (
										<>
											Cứ xem{" "}
											<Link
												href={HOME_GUIDES}
												onClick={() =>
													trackCreativa("cta_click", {
														surface: "home_v2_details",
														cta_name: "application_guide",
													})
												}
											>
												hướng dẫn
											</Link>{" "}
											và căn mép từng chút một. Bạn có thể hỏi INUT nếu cần hỗ trợ.
										</>
									) : (
										detail.content
									)}
								</Typography>
							</AccordionDetails>
						</Accordion>
					))}
					<Box mt={2}>
						<HomeLink name="details" href={HOME_GUIDES}>
							Xem thêm câu hỏi
						</HomeLink>
					</Box>
				</Box>
				<ConceptImage
					src="/creativa/homepage/creative.jpg"
					alt="Cận cảnh MacBook dán skin kẻ sọc bên ly cà phê"
					aspect="1"
				/>
			</Box>
		</Box>
	);
}
