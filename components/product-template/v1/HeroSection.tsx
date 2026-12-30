import { Box, Button, Chip, Container, Grid, Stack, Typography } from "@mui/material";
import { COLOR_CODE } from "@/utils/theme";
import Image from "next/image";
import React from "react";

interface HeroSectionProps {
	title: string;
	description: string;
	image: string;
	chips?: string[];
	ctaLabel?: string;
	builderCta?: { label: string; href: string; description: string };
}

export const HeroSection: React.FC<HeroSectionProps> = ({
	title,
	description,
	image,
	chips = [],
	ctaLabel = "Đặt in ngay",
	builderCta,
}) => {
	return (
		<Box
			sx={{
				bgcolor: COLOR_CODE.INK,
				color: "white",
				overflow: "hidden",
			}}
		>
			<Container sx={{ py: { xs: 4, md: 6 } }}>
				<Grid container spacing={{ xs: 4, md: 8 }} alignItems="center">
					<Grid item xs={12} md={6}>
						<Stack spacing={{ xs: 2, md: 3 }}>
							{chips.length > 0 && (
								<Stack direction="row" spacing={1} flexWrap="wrap">
									{chips.map((chip, index) => (
										<Chip
											key={index}
											label={chip}
											size="small"
											sx={{
												bgcolor: "primary.main",
												color: "white",
												fontWeight: 600,
												fontSize: "0.7rem",
												height: 20,
											}}
										/>
									))}
								</Stack>
							)}
							<Typography
								variant="h3"
								component="h1"
								fontWeight={800}
								lineHeight={1.2}
								sx={{ fontSize: { xs: "1.75rem", md: "2.5rem" } }}
							>
								{title}
							</Typography>
							<Typography
								variant="body1"
								sx={{
									color: "rgba(255,255,255,0.8)",
									fontSize: { xs: "0.875rem", md: "1rem" },
									maxWidth: 500,
								}}
							>
								{description}
							</Typography>
							{builderCta && (
								<Typography variant="body1" sx={{ color: "rgba(255,255,255,0.8)", maxWidth: 500 }}>
									{builderCta.description}
								</Typography>
							)}
							<Stack
								direction={{ xs: "column", sm: "row" }}
								spacing={2}
								useFlexGap={!!builderCta}
								sx={{
									pt: { xs: 1, md: 2 },
									...(builderCta && { flexWrap: "wrap", "& > *": { flexShrink: 0 } }),
								}}
							>
								{builderCta && (
									<Button
										variant="contained"
										color="primary"
										size="large"
										href={builderCta.href}
										sx={{
											fontWeight: 700,
											px: 4,
											color: "#111",
											bgcolor: "#ff4d00",
											"&:hover": { bgcolor: "#ff6a2a" },
											"&:focus-visible": { outline: "3px solid white", outlineOffset: 3 },
										}}
									>
										{builderCta.label}
									</Button>
								)}
								<Button
									variant={builderCta ? "outlined" : "contained"}
									color="primary"
									size="large"
									href="#order"
									sx={{
										fontWeight: 700,
										px: 4,
										textTransform: "uppercase",
										fontSize: "0.9rem",
									}}
								>
									{ctaLabel}
								</Button>
								<Button
									variant="outlined"
									size="large"
									href="#gallery"
									sx={{
										borderColor: "rgba(255,255,255,0.3)",
										color: "white",
										fontWeight: 700,
										px: 4,
										textTransform: "uppercase",
										fontSize: "0.9rem",
										"&:hover": {
											borderColor: "white",
											bgcolor: "rgba(255,255,255,0.1)",
										},
									}}
								>
									Xem mẫu sản phẩm
								</Button>
							</Stack>
						</Stack>
					</Grid>
					<Grid item xs={12} md={6}>
						<Box
							sx={{
								position: "relative",
								width: "100%",
								pt: "75%", // 4:3 Aspect Ratio
								borderRadius: 2,
								overflow: "hidden",
								boxShadow: "0 20px 40px rgba(0,0,0,0.4)",
							}}
						>
							<Image
								src={image}
								alt={title}
								fill
								sizes="(min-width: 900px) 50vw, 100vw"
								style={{ objectFit: "cover" }}
								unoptimized
								priority={true}
							/>
						</Box>
					</Grid>
				</Grid>
			</Container>
		</Box>
	);
};
