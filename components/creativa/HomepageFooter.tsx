/* eslint-disable camelcase */
import { Box, Button, Stack, Typography } from "@mui/material";
import Link from "next/link";
import { HOME_CATALOG, HOME_GUIDES, HOME_SOCIALS, MACBOOK_MODEL_GUIDE } from "@/data/creativa/homepage";
import { CREATIVA_GALLERY } from "@/data/creativa/gallery";
import { trackCreativa } from "@/utils/creativa/analytics";

const linkGroups = [
	{
		heading: "Khám phá",
		items: [
			{ label: "Xem skin MacBook", href: HOME_CATALOG },
			{ label: "Thư viện", href: CREATIVA_GALLERY },
			{ label: "Hướng dẫn sử dụng", href: HOME_GUIDES },
		],
	},
	{
		heading: "Hỗ trợ & INUT",
		items: [
			{ label: "Tra cứu đơn hàng", href: "/creativa/order-tracking" },
			{ label: "Về INUT Design", href: "/" },
		],
	},
];

const footerLinkSx = {
	color: "inherit",
	px: 0,
	py: 0.5,
	minWidth: "auto",
	justifyContent: "flex-start",
	textTransform: "none",
	fontWeight: 600,
	fontSize: 15,
	"&:hover": { bgcolor: "transparent", textDecoration: "underline" },
};

export function CreativaHomepageFooter() {
	const hasSocials = HOME_SOCIALS.some((social) => social.href);

	return (
		<Box
			component="footer"
			sx={{
				bgcolor: "#fd4d01",
				color: "#24150f",
				px: { xs: 2, sm: 3, md: 5 },
				pt: { xs: 5, md: 7 },
				fontFamily: '"Nunito Sans", Roboto, sans-serif',
				"& .MuiTypography-root": { fontFamily: "inherit" },
			}}
		>
			<Box
				sx={{
					display: "grid",
					gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1.2fr) minmax(0, 1fr)" },
					gap: { xs: 4, md: 8 },
					alignItems: "start",
				}}
			>
				<Box>
					<Typography
						component="h2"
						sx={{ fontSize: { xs: 24, md: 32 }, fontWeight: 700, lineHeight: 1.2, maxWidth: 460 }}
					>
						Đúng dòng máy. Đúng chiếc skin.
					</Typography>
					<Typography sx={{ maxWidth: 440, mt: 1.5, opacity: 0.92 }}>
						Chưa rõ MacBook đời nào? Xem cách kiểm tra model trước khi chọn skin.
					</Typography>
					<Button
						component={Link}
						href={MACBOOK_MODEL_GUIDE}
						onClick={() =>
							trackCreativa("cta_click", { surface: "home_v2_footer", cta_name: "model_guide" })
						}
						sx={{ ...footerLinkSx, mt: 1.25, textDecoration: "underline", fontWeight: 700 }}
					>
						Xem cách kiểm tra model
					</Button>
					{hasSocials && (
						<Stack direction="row" flexWrap="wrap" gap={1} mt={3}>
							{HOME_SOCIALS.filter((social) => social.href).map((social) => (
								<Button
									key={social.id}
									component="a"
									href={social.href}
									target="_blank"
									rel="noopener noreferrer"
									variant="outlined"
									onClick={() => trackCreativa("social_click", { surface: "home_v2_footer", method: social.id })}
									sx={{ color: "inherit", borderColor: "currentColor", borderRadius: 20 }}
								>
									{social.label}
								</Button>
							))}
						</Stack>
					)}
				</Box>

				<Box
					sx={{
						display: "grid",
						gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
						gap: { xs: 3, sm: 4 },
					}}
				>
					{linkGroups.map((group) => (
						<Box key={group.heading}>
							<Typography
								variant="overline"
								sx={{ display: "block", fontWeight: 700, letterSpacing: ".1em", opacity: 0.8, mb: 1 }}
							>
								{group.heading}
							</Typography>
							<Stack alignItems="flex-start" gap={0.25}>
								{group.items.map((item) => (
									<Button
										key={item.href}
										component={Link}
										href={item.href}
										onClick={() =>
											trackCreativa("cta_click", { surface: "home_v2_footer", cta_name: item.href })
										}
										sx={footerLinkSx}
									>
										{item.label}
									</Button>
								))}
							</Stack>
						</Box>
					))}
				</Box>
			</Box>

			<Typography
				aria-label="INUT Creativa"
				sx={{
					fontSize: { xs: "16.5vw", md: "clamp(112px, 15.5vw, 220px)" },
					lineHeight: 0.95,
					fontWeight: 700,
					letterSpacing: "-.075em",
					color: "#fffcf2",
					mt: { xs: 5, md: 7 },
					mb: { xs: 2.5, md: 3 },
					userSelect: "none",
				}}
			>
				inut.creativa
			</Typography>
			<Stack
				direction={{ xs: "column", sm: "row" }}
				justifyContent="space-between"
				gap={0.5}
				sx={{ borderTop: "1px solid rgba(32,19,12,.3)", py: 2 }}
			>
				<Typography variant="caption">INUT Creativa - Một dự án thuộc INUT Design.</Typography>
				<Typography variant="caption">Một diện mạo mới. Một dấu ấn riêng.</Typography>
			</Stack>
		</Box>
	);
}
