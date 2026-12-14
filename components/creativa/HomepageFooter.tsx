/* eslint-disable camelcase */
import { Box, Button, Stack, Typography } from "@mui/material";
import Link from "next/link";
import { HOME_CATALOG, HOME_GUIDES, HOME_SOCIALS, MACBOOK_MODEL_GUIDE } from "@/data/creativa/homepage";
import { CREATIVA_GALLERY } from "@/data/creativa/gallery";
import { trackCreativa } from "@/utils/creativa/analytics";

const links = [
	{ label: "Xem skin MacBook", href: HOME_CATALOG },
	{ label: "Gallery skin", href: CREATIVA_GALLERY },
	{ label: "Hướng dẫn sử dụng", href: HOME_GUIDES },
	{ label: "Tra cứu đơn hàng", href: "/creativa/order-tracking" },
	{ label: "Về INUT Design", href: "/" },
];

export function CreativaHomepageFooter() {
	return (
		<Box
			component="footer"
			sx={{
				bgcolor: "#fd4d01",
				color: "#24150f",
				px: { xs: 2, md: 5 },
				pt: { xs: 5, md: 7 },
				fontFamily: '"Nunito Sans", Roboto, sans-serif',
				"& .MuiTypography-root": { fontFamily: "inherit" },
			}}
		>
			<Box sx={{ display: "grid", gridTemplateColumns: { md: "1fr 1fr" }, gap: { xs: 5, md: 9 } }}>
				{HOME_SOCIALS.some((social) => social.href) && (
					<Box>
						<Typography component="h2" sx={{ fontSize: 28, fontWeight: 700 }}>
							Theo dõi INUT Creativa
						</Typography>
						<Stack direction="row" flexWrap="wrap" gap={1} mt={2}>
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
					</Box>
				)}
				<Box>
					<Typography
						component="h2"
						sx={{ fontSize: { xs: 24, md: 30 }, fontWeight: 700, lineHeight: 1.2 }}
					>
						Đúng dòng máy. Đúng chiếc skin.
					</Typography>
					<Typography sx={{ maxWidth: 440, mt: 2 }}>
						Chưa rõ MacBook đời nào? Xem cách kiểm tra model trước khi chọn skin.
					</Typography>
					<Button
							
							onClick={() =>
								trackCreativa("cta_click", { surface: "home_v2_footer", cta_name: "model_guide" })
							}
							sx={{ color: "inherit", px: 0, mt: 1, textDecoration: "underline" }}
						 component={Link} href={MACBOOK_MODEL_GUIDE}>
							Xem cách kiểm tra model
						</Button>
					<Stack alignItems="flex-start" mt={2}>
						{links.map((item) => (
							<Button
									
									onClick={() =>
										trackCreativa("cta_click", { surface: "home_v2_footer", cta_name: item.href })
									}
									sx={{ color: "inherit", px: 0 }}
								 component={Link} key={item.href} href={item.href}>
									{item.label}
								</Button>
						))}
					</Stack>
				</Box>
			</Box>
			<Typography
				aria-label="INUT Creativa"
				sx={{
					fontSize: "17.5vw",
					lineHeight: 1,
					fontWeight: 700,
					letterSpacing: "-.075em",
					color: "#fffcf2",
					mt: { xs: 6, md: 9 },
					mb: 3,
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
