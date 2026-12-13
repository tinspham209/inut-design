import { Seo } from "@/components/common";
import { MainLayout } from "@/components/layout";
import { NextPageWithLayout } from "@/models/common";
import { COLOR_CODE, trackEvent, trackOutboundClick, trackUmamiEvent } from "@/utils";
import {
	AccountBalanceOutlined,
	ArrowForward,
	AssignmentTurnedInOutlined,
	AutoAwesomeOutlined,
	CardGiftcardOutlined,
	DesignServicesOutlined,
	EmailOutlined,
	FactCheckOutlined,
	LaptopMacOutlined,
	LocalPrintshopOutlined,
	LocationOnOutlined,
	PaletteOutlined,
	PhoneOutlined,
	ScheduleOutlined,
	VerifiedOutlined,
} from "@mui/icons-material";
import {
	Box,
	Breadcrumbs,
	Button,
	Chip,
	Container,
	Divider,
	Grid,
	Link as MuiLink,
	Paper,
	Stack,
	Typography,
} from "@mui/material";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";

const PAGE_PATH = "/about-us";
const PAGE_TITLE = "Về chúng tôi - INUT Design";
const MAPS_URL = "https://maps.app.goo.gl/dAdKSbnBEvarx6LK8";

const SERVICE_PILLARS = [
	{
		title: "Sticker & Decal theo yêu cầu",
		description:
			"In UV kết hợp cán màng bảo vệ và cắt kỹ thuật số cho Sticker Diecut, Sticker Sheet A5/A6, Sticker Pack đóng gói sẵn và Sticker Magnet nam châm dẻo.",
		href: "/services/sticker",
		cta: "Xem dòng Sticker",
		icon: AutoAwesomeOutlined,
	},
	{
		title: "Sản phẩm cá nhân hóa & INUT Creativa",
		description:
			"Skin Laptop cắt CNC theo từng model máy, Skin Nút Phím (MACNUT), Skin Điện Thoại, Bật Lửa Custom và bộ sưu tập Skin MacBook tại INUT Creativa.",
		href: "/services/ca-nhan-hoa",
		cta: "Khám phá cá nhân hóa",
		icon: LaptopMacOutlined,
	},
	{
		title: "Quà lưu niệm & Merchandise",
		description:
			"Sản xuất pin cài áo mica, móc khóa mica, acrylic magnet in UV, postcard, thank card – gift card và in ảnh kỹ thuật số cho artist, fandom và thương hiệu.",
		href: "/services/an-pham-luu-niem",
		cta: "Xem sản phẩm lưu niệm",
		icon: CardGiftcardOutlined,
	},
	{
		title: "Ấn phẩm thương hiệu, sự kiện & F&B",
		description:
			"Từ card visit, catalogue – brochure, voucher – vé mời, tem nhãn bao bì đến menu, hashtag cầm tay, banner – standee cho quán, cửa hàng và doanh nghiệp.",
		href: "/services",
		cta: "Xem tất cả dịch vụ",
		icon: LocalPrintshopOutlined,
	},
];

const WORKFLOW_STEPS = [
	{
		step: "01",
		title: "Tiếp nhận nhu cầu & kiểm tra file",
		description:
			"Rà soát độ phân giải, hệ màu, vùng an toàn, bleed hoặc đường cắt (cutline) và tư vấn chất liệu phù hợp với bề mặt sử dụng thực tế.",
		icon: DesignServicesOutlined,
	},
	{
		step: "02",
		title: "Duyệt mẫu trước khi sản xuất",
		description:
			"INUT chỉ tiến hành sản xuất sau khi khách hàng xác nhận nội dung, kích thước, số lượng, chất liệu, màu sắc và quy cách gia công trên bản duyệt.",
		icon: AssignmentTurnedInOutlined,
	},
	{
		step: "03",
		title: "Sản xuất & kiểm soát màu sắc",
		description:
			"Cam kết độ tương đồng màu sắc khoảng 90–95% theo đặc thù chất liệu và công nghệ in; khuyến nghị duyệt mẫu in thực tế với đơn yêu cầu khắt khe về màu.",
		icon: PaletteOutlined,
	},
	{
		step: "04",
		title: "Kiểm tra & hỗ trợ sau bàn giao",
		description:
			"Kiểm tra sản phẩm và phản hồi kèm hình ảnh/video trong 03 ngày kể từ khi nhận hàng (sau 03 ngày không tiếp nhận khiếu nại theo chính sách duyệt in); hỗ trợ đổi hàng trong 07 ngày với lỗi kỹ thuật in/cắt hoặc sai quy cách đã duyệt.",
		icon: FactCheckOutlined,
	},
];

const STUDIO_INFO = [
	{
		label: "Đơn vị chủ quản",
		value: "Công ty TNHH INUT DESIGN (MST: 0402325801)",
		icon: AccountBalanceOutlined,
	},
	{
		label: "Xưởng & Địa chỉ liên hệ",
		value: "K574/5 Ông Ích Khiêm, Tổ 22, Phường Hải Châu, Thành phố Đà Nẵng",
		href: MAPS_URL,
		external: true,
		icon: LocationOnOutlined,
	},
	{
		label: "Giờ làm việc",
		value: "08:00 – 17:30 (Thứ 2 đến Thứ 7)",
		icon: ScheduleOutlined,
	},
	{
		label: "Hotline / Zalo",
		value: "0327 124 321",
		href: "tel:0327124321",
		external: true,
		icon: PhoneOutlined,
	},
	{
		label: "Email",
		value: "inutstudio.dn@gmail.com",
		href: "mailto:inutstudio.dn@gmail.com",
		external: true,
		icon: EmailOutlined,
	},
];

const organizationStructuredData = JSON.stringify({
	"@context": "https://schema.org",
	"@type": "Organization",
	name: "Công ty TNHH INUT DESIGN",
	alternateName: "INUT Design",
	url: "https://inutdesign.com",
	logo: "https://inutdesign.com/branding/logo.avif",
	email: "inutstudio.dn@gmail.com",
	telephone: "+84327124321",
	taxID: "0402325801",
	address: {
		"@type": "PostalAddress",
		streetAddress: "K574/5 Ông Ích Khiêm, Tổ 22, Phường Hải Châu",
		addressLocality: "Đà Nẵng",
		addressCountry: "VN",
	},
	sameAs: ["https://www.facebook.com/inutdesign"],
	hasMerchantReturnPolicy: {
		"@type": "MerchantReturnPolicy",
		merchantReturnLink: "https://inutdesign.com/policies-terms/chinh-sach-bao-hanh-doi-tra",
	},
});

const AboutUsPage: NextPageWithLayout = () => {
	const hasTrackedRef = useRef(false);

	useEffect(() => {
		if (hasTrackedRef.current) return;
		hasTrackedRef.current = true;

		trackEvent("about_us_view", {
			category: "engagement",
			label: "about_us_page",
			// eslint-disable-next-line camelcase
			page_path: PAGE_PATH,
			// eslint-disable-next-line camelcase
			page_title: PAGE_TITLE,
		});
		trackUmamiEvent("about_us_view", { pagePath: PAGE_PATH });
	}, []);

	const handleNavClick = (label: string, target: string) => {
		trackEvent("about_us_cta_click", {
			category: "engagement",
			label,
			// eslint-disable-next-line camelcase
			page_path: target,
		});
		trackUmamiEvent("about_us_cta_click", { label, target });
	};

	return (
		<>
			<Seo
				data={{
					title: PAGE_TITLE,
					description:
						"Tìm hiểu về Công ty TNHH INUT DESIGN tại Đà Nẵng: đơn vị thiết kế & in ấn sticker, sản phẩm cá nhân hóa, merchandise mica và ấn phẩm thương hiệu theo yêu cầu.",
					url: `https://inutdesign.com${PAGE_PATH}`,
					thumbnailUrl: "/branding/ogImage.avif",
					productStructuredData: organizationStructuredData,
					breadcrumbs: [
						{ name: "Trang chủ", item: "/" },
						{ name: "Về chúng tôi", item: PAGE_PATH },
					],
				}}
			/>

			<Box component="section" sx={{ bgcolor: COLOR_CODE.INK, color: COLOR_CODE.WHITE }} pt={4} pb={10}>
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
						<Typography sx={{ color: COLOR_CODE.WHITE }}>Về chúng tôi</Typography>
					</Breadcrumbs>

					{/* Hero */}
					<Grid container spacing={{ xs: 4, md: 6 }} alignItems="center" mb={8}>
						<Grid item xs={12} md={7}>
							<Chip
								label="CÔNG TY TNHH INUT DESIGN · ĐÀ NẴNG"
								size="small"
								sx={{
									mb: 2.5,
									bgcolor: "rgba(255, 77, 0, 0.14)",
									color: COLOR_CODE.PRIMARY,
									fontWeight: 700,
									letterSpacing: "0.06em",
									border: `1px solid rgba(255, 77, 0, 0.35)`,
								}}
							/>
							<Typography
								variant="h2"
								component="h1"
								sx={{
									color: COLOR_CODE.WHITE,
									fontSize: { xs: "2rem", sm: "2.5rem", md: "3rem" },
									lineHeight: 1.15,
									mb: 2.5,
								}}
							>
								Thiết kế & in ấn theo yêu cầu, chỉn chu từ bản duyệt đến thành phẩm
							</Typography>
							<Typography
								variant="body1"
								sx={{
									color: COLOR_CODE.TEXT_SOFT,
									fontSize: { xs: "1rem", md: "1.08rem" },
									lineHeight: 1.75,
									mb: 4,
									maxWidth: 620,
								}}
							>
								INUT Design là xưởng thiết kế và in ấn trực tiếp tại Đà Nẵng, đồng hành cùng khách
								hàng cá nhân, artist, local brand, cửa hàng F&amp;B và doanh nghiệp trên toàn quốc.
								Chúng tôi tập trung vào tư vấn đúng chất liệu, kiểm tra file kỹ trước khi in và minh
								bạch quy cách cho từng đơn hàng — từ số lượng ít đến sản xuất theo chiến dịch.
							</Typography>

							<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
								<Button
									component={Link}
									href="/services"
									variant="contained"
									size="large"
									endIcon={<ArrowForward />}
									onClick={() => handleNavClick("explore_services", "/services")}
									sx={{
										bgcolor: COLOR_CODE.PRIMARY,
										color: COLOR_CODE.WHITE,
										px: 3.5,
										py: 1.4,
										"&:hover": { bgcolor: COLOR_CODE.PRIMARY_HOVER },
									}}
								>
									Khám phá dịch vụ
								</Button>
								<Button
									component={Link}
									href="/contact"
									variant="outlined"
									size="large"
									onClick={() => handleNavClick("contact_studio", "/contact")}
									sx={{
										borderColor: COLOR_CODE.INK_4,
										color: COLOR_CODE.WHITE,
										px: 3.5,
										py: 1.4,
										"&:hover": {
											borderColor: COLOR_CODE.PRIMARY,
											bgcolor: "rgba(255, 77, 0, 0.08)",
										},
									}}
								>
									Liên hệ tư vấn
								</Button>
							</Stack>
						</Grid>

						<Grid item xs={12} md={5}>
							<Paper
								elevation={0}
								sx={{
									p: { xs: 3, md: 4 },
									borderRadius: 4,
									bgcolor: COLOR_CODE.INK_2,
									border: `1px solid ${COLOR_CODE.INK_4}`,
								}}
							>
								<Stack spacing={3} alignItems="flex-start">
									<Image
										src="/branding/logo.avif"
										width={194}
										height={60}
										unoptimized
										alt="Logo INUT Design"
										priority
									/>
									<Typography
										variant="body1"
										sx={{ color: COLOR_CODE.WHITE, fontWeight: 600, lineHeight: 1.6 }}
									>
										Sticker · Skin Laptop · Quà lưu niệm Mica · Ấn phẩm thương hiệu &amp; sự kiện
									</Typography>
									<Divider flexItem sx={{ borderColor: COLOR_CODE.INK_4 }} />
									<Stack spacing={1.5} width="100%">
										<Stack direction="row" spacing={1.5} alignItems="center">
											<VerifiedOutlined sx={{ color: COLOR_CODE.PRIMARY, fontSize: 20 }} />
											<Typography variant="body2" sx={{ color: COLOR_CODE.TEXT_SOFT }}>
												Hỗ trợ kiểm tra file in, cutline và tư vấn chất liệu trước khi sản xuất
											</Typography>
										</Stack>
										<Stack direction="row" spacing={1.5} alignItems="center">
											<VerifiedOutlined sx={{ color: COLOR_CODE.PRIMARY, fontSize: 20 }} />
											<Typography variant="body2" sx={{ color: COLOR_CODE.TEXT_SOFT }}>
												Nhận đơn trực tiếp tại Đà Nẵng &amp; gửi hàng toàn quốc
											</Typography>
										</Stack>
										<Stack direction="row" spacing={1.5} alignItems="center">
											<VerifiedOutlined sx={{ color: COLOR_CODE.PRIMARY, fontSize: 20 }} />
											<Typography variant="body2" sx={{ color: COLOR_CODE.TEXT_SOFT }}>
												Chính sách duyệt in &amp; đổi trả công khai, rõ trách nhiệm
											</Typography>
										</Stack>
									</Stack>
								</Stack>
							</Paper>
						</Grid>
					</Grid>

					{/* Service Pillars */}
					<Box mb={9}>
						<Typography
							variant="subtitle2"
							sx={{ color: COLOR_CODE.PRIMARY, mb: 1 }}
						>
							Lĩnh vực thực hiện
						</Typography>
						<Typography
							variant="h3"
							component="h2"
							sx={{ color: COLOR_CODE.WHITE, mb: 1.5, fontSize: { xs: "1.65rem", md: "2.1rem" } }}
						>
							Các nhóm sản phẩm &amp; dịch vụ chính tại INUT Design
						</Typography>
						<Typography
							variant="body1"
							sx={{ color: COLOR_CODE.TEXT_MUTED, mb: 4, maxWidth: 720, lineHeight: 1.7 }}
						>
							Mỗi nhóm sản phẩm có yêu cầu kỹ thuật riêng về chất liệu, hệ màu và cách gia công.
							Bạn có thể chọn trực tiếp danh mục phù hợp hoặc gửi nhu cầu để đội ngũ tư vấn phương
							án tối ưu.
						</Typography>

						<Grid container spacing={2.5}>
							{SERVICE_PILLARS.map((pillar) => {
								const IconComponent = pillar.icon;
								return (
									<Grid item xs={12} sm={6} key={pillar.href}>
										<Paper
											elevation={0}
											sx={{
												p: { xs: 3, md: 3.5 },
												height: "100%",
												borderRadius: 3,
												bgcolor: COLOR_CODE.INK_2,
												border: `1px solid ${COLOR_CODE.INK_4}`,
												display: "flex",
												flexDirection: "column",
												justifyContent: "space-between",
												transition: "border-color 0.2s ease, transform 0.2s ease",
												"&:hover": {
													borderColor: COLOR_CODE.PRIMARY,
													transform: "translateY(-3px)",
												},
											}}
										>
											<Box>
												<Box
													sx={{
														display: "inline-flex",
														p: 1.25,
														borderRadius: 2,
														bgcolor: "rgba(255, 77, 0, 0.12)",
														color: COLOR_CODE.PRIMARY,
														mb: 2,
													}}
												>
													<IconComponent fontSize="medium" />
												</Box>
												<Typography
													variant="h5"
													component="h3"
													sx={{ color: COLOR_CODE.WHITE, mb: 1.25, fontSize: "1.2rem" }}
												>
													{pillar.title}
												</Typography>
												<Typography
													variant="body2"
													sx={{ color: COLOR_CODE.TEXT_SOFT, lineHeight: 1.7, mb: 2.5 }}
												>
													{pillar.description}
												</Typography>
											</Box>
											<MuiLink
												component={Link}
												href={pillar.href}
												underline="none"
												onClick={() => handleNavClick(pillar.title, pillar.href)}
												sx={{
													display: "inline-flex",
													alignItems: "center",
													gap: 0.75,
													color: COLOR_CODE.PRIMARY,
													fontWeight: 700,
													fontSize: "0.92rem",
													"&:hover": { color: COLOR_CODE.PRIMARY_HOVER },
												}}
											>
												{pillar.cta}
												<ArrowForward sx={{ fontSize: 16 }} />
											</MuiLink>
										</Paper>
									</Grid>
								);
							})}
						</Grid>
					</Box>

					{/* Process & Commitments */}
					<Box mb={9}>
						<Typography
							variant="subtitle2"
							sx={{ color: COLOR_CODE.PRIMARY, mb: 1 }}
						>
							Quy trình &amp; Tiêu chuẩn
						</Typography>
						<Typography
							variant="h3"
							component="h2"
							sx={{ color: COLOR_CODE.WHITE, mb: 1.5, fontSize: { xs: "1.65rem", md: "2.1rem" } }}
						>
							Cách INUT Design kiểm soát chất lượng từng đơn hàng
						</Typography>
						<Typography
							variant="body1"
							sx={{ color: COLOR_CODE.TEXT_MUTED, mb: 4, maxWidth: 740, lineHeight: 1.7 }}
						>
							Thay vì hứa hẹn chung chung, INUT áp dụng quy trình duyệt file rõ ràng và chính sách
							minh bạch để bạn yên tâm từ lúc gửi artwork đến khi nhận thành phẩm.
						</Typography>

						<Grid container spacing={2.5} mb={3}>
							{WORKFLOW_STEPS.map((item) => {
								const StepIcon = item.icon;
								return (
									<Grid item xs={12} sm={6} md={3} key={item.step}>
										<Paper
											elevation={0}
											sx={{
												p: 3,
												height: "100%",
												borderRadius: 3,
												bgcolor: COLOR_CODE.INK_3,
												border: `1px solid ${COLOR_CODE.INK_4}`,
											}}
										>
											<Stack
												direction="row"
												justifyContent="space-between"
												alignItems="center"
												mb={2}
											>
												<Typography
													variant="h4"
													sx={{ color: COLOR_CODE.PRIMARY, fontWeight: 800 }}
												>
													{item.step}
												</Typography>
												<StepIcon sx={{ color: COLOR_CODE.TEXT_MUTED }} />
											</Stack>
											<Typography
												variant="subtitle1"
												component="h3"
												sx={{ color: COLOR_CODE.WHITE, mb: 1, fontSize: "1.02rem" }}
											>
												{item.title}
											</Typography>
											<Typography
												variant="body2"
												sx={{ color: COLOR_CODE.TEXT_SOFT, lineHeight: 1.65 }}
											>
												{item.description}
											</Typography>
										</Paper>
									</Grid>
								);
							})}
						</Grid>

						<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
							<MuiLink
								component={Link}
								href="/policies-terms/chinh-sach-duyet-in-va-san-xuat"
								underline="hover"
								sx={{ color: COLOR_CODE.PRIMARY, fontWeight: 600 }}
							>
								Đọc Chính sách duyệt in &amp; sản xuất →
							</MuiLink>
							<MuiLink
								component={Link}
								href="/policies-terms/chinh-sach-bao-hanh-doi-tra"
								underline="hover"
								sx={{ color: COLOR_CODE.PRIMARY, fontWeight: 600 }}
							>
								Đọc Chính sách bảo hành &amp; đổi trả →
							</MuiLink>
						</Stack>
					</Box>

					{/* Studio & Legal Info */}
					<Paper
						elevation={0}
						sx={{
							p: { xs: 3, md: 5 },
							borderRadius: 4,
							bgcolor: COLOR_CODE.INK_2,
							border: `1px solid ${COLOR_CODE.INK_4}`,
						}}
					>
						<Grid container spacing={4} alignItems="flex-start">
							<Grid item xs={12} md={5}>
								<Typography variant="subtitle2" sx={{ color: COLOR_CODE.PRIMARY, mb: 1 }}>
									Thông tin pháp lý &amp; liên hệ
								</Typography>
								<Typography
									variant="h4"
									component="h2"
									sx={{ color: COLOR_CODE.WHITE, mb: 2, fontSize: { xs: "1.5rem", md: "1.85rem" } }}
								>
									Ghé xưởng hoặc nhắn INUT để được tư vấn trực tiếp
								</Typography>
								<Typography
									variant="body2"
									sx={{ color: COLOR_CODE.TEXT_SOFT, lineHeight: 1.75, mb: 3 }}
								>
									Bạn cần xem mẫu chất liệu trực tiếp tại Đà Nẵng, kiểm tra file thiết kế hoặc nhận
									báo giá cho đơn hàng sắp tới? Kết nối với đội ngũ INUT Design qua các kênh chính
									thức hoặc xem đầy đủ hồ sơ doanh nghiệp.
								</Typography>
								<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
									<Button
										component={Link}
										href="/contact"
										variant="contained"
										onClick={() => handleNavClick("bottom_contact", "/contact")}
										sx={{
											bgcolor: COLOR_CODE.PRIMARY,
											color: COLOR_CODE.WHITE,
											"&:hover": { bgcolor: COLOR_CODE.PRIMARY_HOVER },
										}}
									>
										Kênh liên hệ
									</Button>
									<Button
										component={Link}
										href="/policies-terms/thong-tin-doanh-nghiep"
										variant="outlined"
										onClick={() =>
											handleNavClick("company_legal_info", "/policies-terms/thong-tin-doanh-nghiep")
										}
										sx={{
											borderColor: COLOR_CODE.INK_4,
											color: COLOR_CODE.WHITE,
											"&:hover": {
												borderColor: COLOR_CODE.PRIMARY,
												bgcolor: "rgba(255, 77, 0, 0.08)",
											},
										}}
									>
										Hồ sơ doanh nghiệp
									</Button>
								</Stack>
							</Grid>

							<Grid item xs={12} md={7}>
								<Stack spacing={2}>
									{STUDIO_INFO.map((item) => {
										const InfoIcon = item.icon;
										return (
											<Stack
												key={item.label}
												direction="row"
												spacing={2}
												alignItems="flex-start"
												sx={{
													p: 2,
													borderRadius: 2.5,
													bgcolor: COLOR_CODE.INK_3,
													border: `1px solid ${COLOR_CODE.INK_4}`,
												}}
											>
												<InfoIcon sx={{ color: COLOR_CODE.PRIMARY, mt: 0.25, flexShrink: 0 }} />
												<Box>
													<Typography
														variant="caption"
														sx={{
															color: COLOR_CODE.TEXT_MUTED,
															textTransform: "uppercase",
															letterSpacing: "0.06em",
															fontWeight: 700,
															display: "block",
															mb: 0.25,
														}}
													>
														{item.label}
													</Typography>
													{item.href ? (
														<MuiLink
															href={item.href}
															target={item.external ? "_blank" : undefined}
															rel={item.external ? "noopener noreferrer" : undefined}
															underline="hover"
															onClick={() => {
																if (item.external && item.href) {
																	trackOutboundClick(item.href);
																}
															}}
															sx={{ color: COLOR_CODE.WHITE, fontWeight: 500, wordBreak: "break-word" }}
														>
															{item.value}
														</MuiLink>
													) : (
														<Typography variant="body2" sx={{ color: COLOR_CODE.WHITE, fontWeight: 500 }}>
															{item.value}
														</Typography>
													)}
												</Box>
											</Stack>
										);
									})}
								</Stack>
							</Grid>
						</Grid>
					</Paper>
				</Container>
			</Box>
		</>
	);
};

AboutUsPage.Layout = MainLayout;

export default AboutUsPage;
