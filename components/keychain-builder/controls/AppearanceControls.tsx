import { Box, Button, Stack, Typography } from "@mui/material";
import Image from "next/image";
import { ACRYLICS, RINGS, SIZES_CM } from "@/data/keychain/catalog";
import type { AcrylicId, KeychainConfig } from "../types";

type Props = {
	section: "shape" | "size" | "ring" | "material";
	config: KeychainConfig;
	onRing: (id: string) => void;
	onFrame: (id: string) => void;
	onSize: (cm: number) => void;
	onAcrylic: (id: AcrylicId) => void;
	onOpaque: (id: Exclude<AcrylicId, "clear">) => void;
	onMaterial: (material: Partial<KeychainConfig["material"]>) => void;
};

export function AppearanceControls({
	section,
	config,
	onRing,
	onSize,
	onAcrylic,
	onOpaque,
	onMaterial,
}: Props) {
	const renderSizeSection = () => (
		<Stack spacing={0.6}>
			<Typography variant="caption" sx={{ color: "#c5c8d4", fontSize: 12, fontWeight: 600 }}>
				Kích thước thành phẩm (cm)
			</Typography>
			<Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
				{SIZES_CM.map((size) => {
					const active = config.sizeCm === size;
					return (
						<Button
							key={size}
							aria-pressed={active}
							aria-label={`Kích thước ${size} cm`}
							onClick={() => onSize(size)}
							sx={{
								px: { xs: 1, md: 0.9 },
								minWidth: { xs: 44, md: 38 },
								minHeight: { xs: 44, md: 32 },
								border: "1px solid",
								borderColor: active ? "#f47a28" : "#3a3c48",
								color: active ? "#101116" : "#e6e7ee",
								bgcolor: active ? "#f47a28" : "#22232a",
								borderRadius: 1.25,
								fontSize: 12.5,
								fontWeight: active ? 750 : 600,
								textTransform: "none",
								"&:hover": {
									bgcolor: active ? "#ff8a36" : "#2c2e38",
									borderColor: "#f47a28",
								},
								"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
							}}
						>
							{size}
						</Button>
					);
				})}
			</Stack>
		</Stack>
	);

	const renderRingSection = () => (
		<Stack spacing={0.6}>
			<Typography variant="caption" sx={{ color: "#c5c8d4", fontSize: 12, fontWeight: 600 }}>
				Kiểu khoen
			</Typography>
			<Box
				sx={{
					display: "grid",
					gridTemplateColumns: { xs: "repeat(5, minmax(0, 1fr))", md: "repeat(5, minmax(0, 1fr))" },
					gap: 0.6,
				}}
			>
				{RINGS.map((ring) => {
					const active = config.ringId === ring.id;
					return (
						<Button
							key={ring.id}
							title={ring.label}
							aria-label={ring.label}
							aria-pressed={active}
							onClick={() => onRing(ring.id)}
							sx={{
								minWidth: 0,
								minHeight: { xs: 48, md: 42 },
								p: 0.5,
								bgcolor: active ? "rgba(244, 122, 40, 0.16)" : "#22232a",
								border: "2px solid",
								borderColor: active ? "#f47a28" : "#36373e",
								borderRadius: 1.5,
								"&:hover": { borderColor: "#f47a28", bgcolor: "#2a2b34" },
								"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
							}}
						>
							<Box sx={{ position: "relative", width: "100%", height: { xs: 30, md: 28 } }}>
								<Image
									src={ring.src}
									alt=""
									fill
									style={{ objectFit: "contain" }}
									unoptimized
									sizes="(min-width: 900px) 64px, 20vw"
								/>
							</Box>
						</Button>
					);
				})}
			</Box>
		</Stack>
	);

	if (section === "size") {
		return renderSizeSection();
	}

	if (section === "ring") {
		return renderRingSection();
	}

	if (section === "shape") {
		return (
			<Stack spacing={1} sx={{ mt: 0.75 }}>
				{renderRingSection()}
				{renderSizeSection()}
			</Stack>
		);
	}

	return (
		<Stack spacing={1.1}>
			<Stack spacing={0.6}>
				<Typography variant="caption" sx={{ color: "#c5c8d4", fontSize: 12, fontWeight: 600 }}>
					Chọn màu mica
				</Typography>
				<Box
					sx={{
						display: "grid",
						gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
						gap: 0.6,
						minWidth: 0,
					}}
				>
					{ACRYLICS.map((item) => {
						const active = config.acrylicId === item.id;
						return (
							<Button
								key={item.id}
								aria-pressed={active}
								onClick={() =>
									item.opaque && config.acrylicId === "clear"
										? onOpaque(item.id as Exclude<AcrylicId, "clear">)
										: onAcrylic(item.id)
								}
								sx={{
									minWidth: 0,
									minHeight: { xs: 44, md: 36 },
									px: 1,
									display: "flex",
									flexDirection: "row",
									justifyContent: "flex-start",
									gap: 0.75,
									whiteSpace: "nowrap",
									border: "1px solid",
									borderColor: active ? "#f47a28" : "#3a3c48",
									bgcolor: active ? "rgba(244, 122, 40, 0.16)" : "#22232a",
									color: active ? "#ffddb8" : "#e6e7ee",
									borderRadius: 1.25,
									fontSize: { xs: 12.5, md: 12 },
									fontWeight: active ? 700 : 500,
									lineHeight: 1.2,
									textTransform: "none",
									"&:hover": { borderColor: "#f47a28", bgcolor: "#2a2c36" },
									"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
								}}
							>
								<Box
									sx={{
										flex: "0 0 auto",
										width: 14,
										height: 14,
										borderRadius: "50%",
										bgcolor: item.color,
										border: "1px solid rgba(255,255,255,0.45)",
									}}
								/>
								<Box component="span" sx={{ whiteSpace: "nowrap" }}>
									{item.label}
								</Box>
							</Button>
						);
					})}
				</Box>
			</Stack>

			<Stack spacing={0.6}>
				<Typography variant="caption" sx={{ color: "#c5c8d4", fontSize: 12, fontWeight: 600 }}>
					Độ dày mica
				</Typography>
				<Stack direction="row" spacing={0.6} flexWrap="wrap" useFlexGap>
					{([2, 3, 5] as const).map((thicknessMm) => {
						const active = config.material.thicknessMm === thicknessMm;
						return (
							<Button
								key={thicknessMm}
								aria-pressed={active}
								onClick={() => onMaterial({ thicknessMm })}
								sx={{
									minWidth: { xs: 68, md: 58 },
									minHeight: { xs: 44, md: 34 },
									px: 1.25,
									border: "1px solid",
									borderColor: active ? "#f47a28" : "#3a3c48",
									color: active ? "#101116" : "#e6e7ee",
									bgcolor: active ? "#f47a28" : "#22232a",
									borderRadius: 1.25,
									fontSize: 12.5,
									fontWeight: active ? 750 : 600,
									textTransform: "none",
									"&:hover": {
										bgcolor: active ? "#ff8a36" : "#2c2e38",
										borderColor: "#f47a28",
									},
									"&:focus-visible": { outline: "2px solid #f47a28", outlineOffset: 2 },
								}}
							>
								{thicknessMm} mm
							</Button>
						);
					})}
				</Stack>
			</Stack>
		</Stack>
	);
}
