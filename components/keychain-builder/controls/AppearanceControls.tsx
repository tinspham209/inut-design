import { Box, Button, Stack, Typography } from "@mui/material";
import Image from "next/image";
import { ACRYLICS, RINGS, SIZES_CM } from "@/data/keychain/catalog";
import type { AcrylicId, KeychainConfig } from "../types";

type Props = {
	section: "shape" | "material";
	config: KeychainConfig;
	onRing: (id: string) => void;
	onFrame: (id: string) => void;
	onSize: (cm: number) => void;
	onAcrylic: (id: AcrylicId) => void;
	onOpaque: (id: Exclude<AcrylicId, "clear">) => void;
	onMaterial: (material: Partial<KeychainConfig["material"]>) => void;
};

export function AppearanceControls({ section, config, onRing, onSize, onAcrylic, onOpaque, onMaterial }: Props) {
	if (section === "shape")
		return (
			<Stack spacing={{ xs: 0.75, md: 0.3 }} sx={{ mt: { xs: 0.75, md: 0.3 } }}>
				<Typography variant="caption" color="grey.400" sx={{ fontSize: 10.5 }}>Kiểu khoen</Typography>
				<Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(5, minmax(0, 1fr))", md: "repeat(10, minmax(0, 1fr))" }, gap: { xs: 0.35, md: 0.25 }, "& button": { minHeight: { xs: 36, md: 28 } } }}>
					{RINGS.map((ring) => <Button key={ring.id} title={ring.label} aria-label={ring.label} aria-pressed={config.ringId === ring.id} onClick={() => onRing(ring.id)} sx={{ minWidth: 0, minHeight: { xs: 36, md: 28 }, p: { xs: 0.3, md: 0.2 }, bgcolor: "#22232a", border: "1px solid", borderColor: config.ringId === ring.id ? "#f47a28" : "#36373e", borderRadius: 1 }}><Box sx={{ position: "relative", width: "100%", height: { xs: 26, md: 22 } }}><Image src={ring.src} alt="" fill style={{ objectFit: "contain" }} unoptimized sizes="(min-width: 900px) 42px, 100%" /></Box></Button>)}
				</Box>
				<Typography variant="caption" color="grey.400" sx={{ fontSize: 10.5 }}>Kích thước thành phẩm (cm)</Typography>
				<Stack direction="row" spacing={{ xs: 0.35, md: 0.25 }} flexWrap="wrap" useFlexGap>
					{SIZES_CM.map((size) => <Button key={size} aria-pressed={config.sizeCm === size} onClick={() => onSize(size)} sx={{ px: { xs: 0.75, md: 0.55 }, minWidth: { xs: 34, md: 26 }, minHeight: { xs: 32, md: 24 }, border: "1px solid", borderColor: config.sizeCm === size ? "#f47a28" : "#36373e", color: config.sizeCm === size ? "#ffad69" : "#d0d0d5", bgcolor: "#22232a", borderRadius: 1, fontSize: 10.5 }}>{size}</Button>)}
				</Stack>
			</Stack>
		);

	return (
		<Stack spacing={{ xs: 0.4, md: 0.3 }}>
			<Typography variant="caption" color="grey.400" sx={{ fontSize: 10.5 }}>Chọn màu mica</Typography>
			<Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 80px), 1fr))", gap: { xs: 0.35, md: 0.25 }, mt: 0.25, minWidth: 0 }}>
				{ACRYLICS.map((item) => <Button key={item.id} aria-pressed={config.acrylicId === item.id} onClick={() => item.opaque && config.acrylicId === "clear" ? onOpaque(item.id as Exclude<AcrylicId, "clear">) : onAcrylic(item.id)} sx={{ minWidth: 0, minHeight: { xs: 32, md: 26 }, px: 0.45, display: "flex", flexDirection: "row", justifyContent: "flex-start", gap: 0.4, whiteSpace: "nowrap", overflow: "hidden", border: "1px solid", borderColor: config.acrylicId === item.id ? "#f47a28" : "#36373e", bgcolor: "#22232a", color: "#d0d0d5", borderRadius: 1, fontSize: { xs: 10, md: 9.5 }, lineHeight: 1.1 }}><Box sx={{ flex: "0 0 auto", width: { xs: 14, md: 11 }, height: { xs: 14, md: 11 }, borderRadius: "50%", bgcolor: item.color, border: "1px solid #ffffff55" }} /><Box component="span" sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{item.label}</Box></Button>)}
			</Box>
			<Typography variant="caption" color="grey.400" sx={{ mt: { xs: 0.35, md: 0.2 }, fontSize: 10.5 }}>Độ dày</Typography>
			<Stack direction="row" spacing={{ xs: 0.35, md: 0.25 }} flexWrap="wrap" useFlexGap>
				{([2, 3, 5] as const).map((thicknessMm) => <Button key={thicknessMm} aria-pressed={config.material.thicknessMm === thicknessMm} onClick={() => onMaterial({ thicknessMm })} sx={{ minWidth: { xs: 44, md: 40 }, minHeight: { xs: 32, md: 24 }, px: 0.65, border: "1px solid", borderColor: config.material.thicknessMm === thicknessMm ? "#f47a28" : "#36373e", color: config.material.thicknessMm === thicknessMm ? "#ffad69" : "#d0d0d5", bgcolor: "#22232a", borderRadius: 1, fontSize: 10.5 }}>{thicknessMm} mm</Button>)}
			</Stack>
		</Stack>
	);
}
