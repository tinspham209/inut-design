/* eslint-disable camelcase */
import {
	AppBar,
	Badge,
	Box,
	Button,
	Container,
	Drawer,
	IconButton,
	Stack,
	TextField,
	Toolbar,
	Typography,
	Alert,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import CloseIcon from "@mui/icons-material/Close";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { useHydratedCreativaCart } from "@/hooks/creativa/useBrowserState";
import { trackCreativa } from "@/utils/creativa/analytics";
import { creativaSearchSchema } from "@/utils/creativa/forms";
import { CreativaHomepageFooter } from "@/components/creativa/HomepageFooter";

export const CREATIVA_NAV = [
	{ label: "Skin MacBook", href: "/creativa/skin-laptop" },
	{ label: "Thư viện", href: "/creativa/gallery" },
	{ label: "Hướng dẫn", href: "/creativa/skin-laptop/huong-dan-su-dung" },
	{ label: "Tra cứu đơn", href: "/creativa/order-tracking" },
];
export const CREATIVA_FOOTER = [
	{ label: "INUT Creativa", href: "/creativa" },
	...CREATIVA_NAV,
	{ label: "INUT Design", href: "/" },
];

export function CreativaStoreHeader() {
	const { items, hydrated, warning } = useHydratedCreativaCart();
	const [open, setOpen] = useState(false);
	const form = useForm({
		defaultValues: { query: "" },
		resolver: yupResolver(creativaSearchSchema),
	});
	const { ref, ...queryField } = form.register("query");
	const router = useRouter();
	const homepage = router.pathname === "/creativa";
	const navItems = CREATIVA_NAV;
	const navigation = (href: string) => {
		setOpen(false);
		trackCreativa("cta_click", { cta_name: "navigation", surface: "header" });
		void router.push(href);
	};
	return (
		<AppBar
			position="sticky"
			color="transparent"
			elevation={0}
			sx={{
				bgcolor: homepage ? "#fffcf2" : "background.default",
				color: "text.primary",
				borderBottom: "1px solid",
				borderColor: "divider",
			}}
		>
			<Toolbar sx={{ justifyContent: "space-between", minHeight: { xs: 56, md: 64 }, gap: 1 }}>
				<IconButton
					aria-label="Mở danh mục"
					onClick={() => setOpen(true)}
					sx={{ display: { md: "none" } }}
				>
					<MenuIcon />
				</IconButton>
				<Stack
					direction="row"
					alignItems="center"
					gap={{ md: 0.5, lg: 1 }}
					sx={{ display: { xs: "none", md: "flex" }, flex: 1, minWidth: { md: "max-content" } }}
				>
					{navItems.map((item) => (
						<Button
							key={item.label}
							onClick={() => navigation(item.href)}
							sx={{
								textTransform: "none",
								whiteSpace: "nowrap",
								flexShrink: 0,
								minWidth: "auto",
								px: { md: 0.75, lg: 1.25 },
								fontSize: { md: 13, lg: 14 },
							}}
						>
							{item.label}
						</Button>
					))}
				</Stack>
				<Typography
						onClick={() =>
							trackCreativa("cta_click", { surface: "header", cta_name: "brand_home" })
						}
						sx={{
							fontWeight: 800,
							letterSpacing: "-.06em",
							fontSize: { xs: 22, md: 26 },
							color: "primary.main",
							textDecoration: "none",
							whiteSpace: "nowrap",
							flexShrink: 0,
						}}
					 component={Link} href="/creativa">
						inut.creativa
					</Typography>
				<Stack
					direction="row"
					alignItems="center"
					gap={1}
					sx={{ flex: { md: 1 }, minWidth: 0, justifyContent: "flex-end" }}
				>
					<Box
						component="form"
						sx={{ display: { xs: "none", lg: "block" } }}
						noValidate
						onSubmit={form.handleSubmit(({ query }) => {
							void router.push({
								pathname: "/creativa/skin-laptop",
								query: query.trim() ? { q: query.trim() } : {},
							});
						})}
					>
						<TextField
							{...queryField}
							inputRef={ref}
							size="small"
							label="Tìm mẫu skin"
							sx={{ width: { lg: 170, xl: 220 } }}
							error={!!form.formState.errors.query}
							helperText={form.formState.errors.query?.message}
							inputProps={{ maxLength: 80 }}
						/>
					</Box>
					<IconButton aria-label="Giỏ hàng Creativa" onClick={() => navigation("/creativa/cart")}>
						<Badge
							badgeContent={hydrated ? items.reduce((sum, item) => sum + item.quantity, 0) : 0}
							color="primary"
						>
							<ShoppingBagOutlinedIcon />
						</Badge>
					</IconButton>
				</Stack>
			</Toolbar>
			{warning && (
				<Alert severity="warning" sx={{ borderRadius: 0 }}>
					{warning}
				</Alert>
			)}
			<Drawer anchor="left" open={open} onClose={() => setOpen(false)}>
				<Stack p={3} gap={2} width={290}>
					<IconButton
						aria-label="Đóng danh mục"
						onClick={() => setOpen(false)}
						sx={{ alignSelf: "flex-end" }}
					>
						<CloseIcon />
					</IconButton>
					<Typography fontWeight={800}>INUT Creativa</Typography>
					{navItems.map((item) => (
						<Button key={item.label} onClick={() => navigation(item.href)}>
							{item.label}
						</Button>
					))}
				</Stack>
			</Drawer>
		</AppBar>
	);
}

export function CreativaStoreFooter() {
	const homepage = useRouter().pathname === "/creativa";
	if (homepage) return <CreativaHomepageFooter />;
	return (
		<Box
			component="footer"
			sx={{
				bgcolor: "background.paper",
				borderTop: "1px solid",
				borderColor: "divider",
				py: { xs: 2.5, md: 3 },
				mt: "auto",
			}}
		>
			<Container maxWidth="xl">
				<Stack
					direction={{ xs: "column", md: "row" }}
					justifyContent="space-between"
					alignItems={{ xs: "flex-start", md: "center" }}
					gap={2}
				>
					<Box>
						<Typography fontSize={20} fontWeight={800} color="primary.main">
							inut.creativa
						</Typography>
						<Typography variant="body2">Một nhánh thương hiệu của INUT Design.</Typography>
					</Box>
					<Stack direction="row" flexWrap="wrap" gap={{ xs: 1.5, md: 3 }}>
						{CREATIVA_FOOTER.map((item) => (
							<Typography
								key={item.href}
								component={Link}
								href={item.href}
								onClick={() =>
									trackCreativa("cta_click", { surface: "footer", cta_name: item.href })
								}
								sx={{ color: "inherit", textDecoration: "underline", whiteSpace: "nowrap" }}
							>
								{item.label}
							</Typography>
						))}
					</Stack>
				</Stack>
			</Container>
		</Box>
	);
}
