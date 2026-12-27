import { useState, type RefObject } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/router";
import {
	Box,
	Button,
	Divider,
	Menu,
	MenuItem,
	Stack,
	Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import { getVariantLabel, type VariantSlotId } from "../image/variantComparison";
import { STAGE_BACKDROPS, type StageBackdropId } from "../preview/stageView";

type Props = {
	hasTwo: boolean;
	activeId: VariantSlotId;
	canCreateVariant: boolean;
	backdrop: StageBackdropId;
	onBackdropChange: (backdrop: StageBackdropId) => void;
	inspectionEnabled: boolean;
	pilotModeEnabled: boolean;
	moreButtonRef: RefObject<HTMLButtonElement | null>;
	onCreateB: () => void;
	onSelectVariant: (id: VariantSlotId) => void;
	onOpenCompare: () => void;
	onDeleteActiveVariant: () => void;
	onToggleInspection: () => void;
	onResetDesign: () => void;
};

export function BuilderTopBar({
	hasTwo,
	activeId,
	canCreateVariant,
	backdrop,
	onBackdropChange,
	inspectionEnabled,
	pilotModeEnabled,
	moreButtonRef,
	onCreateB,
	onSelectVariant,
	onOpenCompare,
	onDeleteActiveVariant,
	onToggleInspection,
	onResetDesign,
}: Props) {
	const router = useRouter();
	const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
	const menuOpen = Boolean(menuAnchor);
	const activeLabel = getVariantLabel(activeId);

	const closeMenu = () => setMenuAnchor(null);
	const handleGoBack = () => {
		if (typeof window !== "undefined") {
			const hasClientHistory =
				typeof window.history.state?.idx === "number" && window.history.state.idx > 0;
			let hasSameOriginReferrer = false;
			if (document.referrer) {
				try {
					hasSameOriginReferrer = new URL(document.referrer).origin === window.location.origin;
				} catch {
					hasSameOriginReferrer = false;
				}
			}
			if (hasClientHistory || (window.history.length > 1 && hasSameOriginReferrer)) {
				router.back();
				return;
			}
		}
		void router.push("/builder");
	};

	return (
		<Box
			component="header"
			data-builder-compact-header="true"
			sx={{
				height: { xs: 40, md: 42 },
				minHeight: { xs: 40, md: 42 },
				flex: { xs: "0 0 40px", md: "0 0 42px" },
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: 0.5,
				px: { xs: 0.5, md: 1.25 },
				bgcolor: "#14151b",
				borderBottom: "1px solid #262730",
				minWidth: 0,
			}}
		>
			<Stack direction="row" spacing={0.4} alignItems="center" sx={{ minWidth: 0, flex: "1 1 auto" }}>
				<Button
					type="button"
					onClick={handleGoBack}
					aria-label="Quay lại"
					sx={{
						minWidth: 32,
						width: 32,
						minHeight: 32,
						height: 32,
						p: 0,
						color: "#e6e7ee",
						borderRadius: 1,
						flexShrink: 0,
						"&:hover": { bgcolor: "#232530" },
						"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
					}}
				>
					<ArrowBackIcon sx={{ fontSize: 18 }} />
				</Button>
				<Box
					component={Link}
					href="/"
					aria-label="INUT Design"
					sx={{
						display: "inline-flex",
						alignItems: "center",
						textDecoration: "none",
						borderRadius: 1,
						px: 0.25,
						flexShrink: 0,
						"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
					}}
				>
					<Image
						src="/branding/logo.avif"
						alt="INUT Design"
						width={82}
						height={24}
						priority
						style={{ display: "block", height: 24, width: "auto", objectFit: "contain" }}
					/>
				</Box>
				<Typography
					component="h1"
					sx={{
						position: "absolute",
						width: 1,
						height: 1,
						overflow: "hidden",
						clip: "rect(0 0 0 0)",
						whiteSpace: "nowrap",
					}}
				>
					Thiết kế móc khóa mica — INUT Design
				</Typography>
			</Stack>

			<Stack direction="row" spacing={0.5} alignItems="center" flexShrink={0}>
				{hasTwo && (
					<Stack
						role="group"
						aria-label="Chọn phương án so sánh"
						direction="row"
						spacing={0.25}
						sx={{
							p: 0.25,
							bgcolor: "#1b1c24",
							border: "1px solid #343642",
							borderRadius: 1.5,
							flexShrink: 0,
						}}
					>
						{(["A", "B"] as const).map((slotId) => {
							const active = activeId === slotId;
							const label = getVariantLabel(slotId);
							return (
								<Button
									key={slotId}
									size="small"
									data-variant-slot={slotId}
									aria-label={label}
									aria-pressed={active}
									variant={active ? "contained" : "text"}
									onClick={() => onSelectVariant(slotId)}
									sx={{
										minWidth: { xs: 36, md: 44 },
										minHeight: 28,
										height: 28,
										px: { xs: 0.65, md: 0.9 },
										borderRadius: 1,
										bgcolor: active ? "#f47a28" : "transparent",
										color: active ? "#101116" : "#e8e9f0",
										fontWeight: active ? 750 : 600,
										fontSize: 11.5,
										textTransform: "none",
										whiteSpace: "nowrap",
										boxShadow: "none",
										"&:hover": {
											bgcolor: active ? "#ff8a36" : "#272936",
											boxShadow: "none",
										},
										"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 1 },
									}}
								>
									PA {slotId}
								</Button>
							);
						})}
					</Stack>
				)}

				<Button
					ref={moreButtonRef}
					data-builder-more-button="true"
					aria-haspopup="menu"
					aria-expanded={menuOpen}
					aria-controls={menuOpen ? "keychain-more-menu" : undefined}
					variant="outlined"
					endIcon={<KeyboardArrowDownIcon sx={{ fontSize: 16 }} />}
					onClick={(event) => setMenuAnchor(event.currentTarget)}
					sx={{
						minWidth: 36,
						minHeight: 30,
						height: 30,
						px: { xs: 0.9, md: 1.1 },
						borderRadius: 1.25,
						borderColor: menuOpen || inspectionEnabled ? "#f47a28" : "#3a3c48",
						bgcolor: menuOpen ? "#252734" : "#1c1e26",
						color: "#f5f6fa",
						fontWeight: 650,
						fontSize: 12,
						textTransform: "none",
						whiteSpace: "nowrap",
						flexShrink: 0,
						"&:hover": { borderColor: "#f47a28", bgcolor: "#252734" },
						"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
					}}
				>
					Thêm
					{pilotModeEnabled && (
						<Box
							component="span"
							data-pilot-toggle-badge="true"
							sx={{
								ml: 0.6,
								px: 0.55,
								py: 0.1,
								borderRadius: 0.75,
								bgcolor: "#f47a28",
								color: "#101116",
								fontSize: 10,
								fontWeight: 800,
								lineHeight: 1.2,
							}}
						>
							Pilot
						</Box>
					)}
				</Button>

				<Menu
					id="keychain-more-menu"
					anchorEl={menuAnchor}
					open={menuOpen}
					onClose={closeMenu}
					anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
					transformOrigin={{ vertical: "top", horizontal: "right" }}
					PaperProps={{
						sx: {
							mt: 0.75,
							minWidth: 248,
							bgcolor: "#1c1d24",
							color: "#f5f6fa",
							border: "1px solid #353744",
							borderRadius: 2,
							boxShadow: "0 12px 32px rgba(0, 0, 0, 0.45)",
							"& .MuiMenuItem-root": {
								minHeight: 44,
								fontSize: 13.5,
								fontWeight: 500,
								px: 1.75,
								"&:hover": { bgcolor: "#282a35" },
								"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: -2 },
							},
						},
					}}
				>
					{!hasTwo ? (
						<MenuItem
							disabled={!canCreateVariant}
							onClick={() => {
								closeMenu();
								onCreateB();
							}}
						>
							+ So sánh A/B
						</MenuItem>
					) : (
						[
							<MenuItem
								key="compare"
								onClick={() => {
									closeMenu();
									onOpenCompare();
								}}
							>
								Đối chiếu A/B
							</MenuItem>,
							<MenuItem
								key="delete"
								sx={{ color: "#ff9f96" }}
								onClick={() => {
									closeMenu();
									onDeleteActiveVariant();
								}}
							>
								Xóa {activeLabel}
							</MenuItem>,
						]
					)}

					<Divider sx={{ borderColor: "#2d2f3a", my: 0.5 }} />

					<Box sx={{ px: 1.75, py: 0.75 }}>
						<Typography
							variant="caption"
							sx={{ display: "block", color: "#b5b8c5", fontSize: 11.5, fontWeight: 600, mb: 0.6 }}
						>
							Nền sân khấu
						</Typography>
						<Stack
							role="group"
							aria-label="Nền sân khấu"
							direction="row"
							spacing={0.5}
						>
							{Object.values(STAGE_BACKDROPS).map((item) => {
								const active = backdrop === item.id;
								return (
									<Button
										key={item.id}
										size="small"
										aria-pressed={active}
										onClick={() => {
											onBackdropChange(item.id);
											closeMenu();
										}}
										sx={{
											flex: 1,
											minWidth: 0,
											minHeight: 44,
											px: 0.75,
											borderRadius: 1.25,
											border: "1px solid",
											borderColor: active ? "#f47a28" : "#3a3c48",
											bgcolor: active ? "#f47a28" : "#242630",
											color: active ? "#101116" : "#e8e9f0",
											fontWeight: active ? 750 : 600,
											fontSize: 12,
											textTransform: "none",
											whiteSpace: "nowrap",
											"&:hover": {
												bgcolor: active ? "#ff8a36" : "#2f313e",
											},
										}}
									>
										{item.label}
									</Button>
								);
							})}
						</Stack>
					</Box>

					<Divider sx={{ borderColor: "#2d2f3a", my: 0.5 }} />

					<MenuItem
						data-tech-inspection-toggle="true"
						aria-checked={inspectionEnabled}
						role="menuitemcheckbox"
						onClick={() => {
							closeMenu();
							onToggleInspection();
						}}
						sx={{ justifyContent: "space-between", gap: 1 }}
					>
						<span>
							Kỹ thuật (nháp)
							{pilotModeEnabled && (
								<Box
									component="span"
									sx={{
										ml: 0.75,
										px: 0.6,
										py: 0.1,
										borderRadius: 0.75,
										bgcolor: "#f47a28",
										color: "#101116",
										fontSize: 10.5,
										fontWeight: 800,
									}}
								>
									Pilot
								</Box>
							)}
						</span>
						<Typography
							component="span"
							variant="caption"
							sx={{
								color: inspectionEnabled ? "#ffd58a" : "#9ea1b0",
								fontWeight: 700,
								fontSize: 11,
							}}
						>
							{inspectionEnabled ? "Đang bật" : "Đang tắt"}
						</Typography>
					</MenuItem>

					<Divider sx={{ borderColor: "#2d2f3a", my: 0.5 }} />

					<MenuItem
						sx={{ color: "#ffbe8c" }}
						onClick={() => {
							closeMenu();
							onResetDesign();
						}}
					>
						Làm mới thiết kế
					</MenuItem>
				</Menu>
			</Stack>
		</Box>
	);
}
