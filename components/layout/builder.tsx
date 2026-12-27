import { Box } from "@mui/material";
import { Header } from "@/components/common";
import type { LayoutProps } from "@/models";

export function BuilderLayout({ children }: LayoutProps) {
	return <>
		<Header />
		<Box component="main" sx={{ pt: "72px", height: { md: "100vh" }, minHeight: "100vh", boxSizing: "border-box", overflow: { md: "hidden" }, overflowX: "hidden" }}>{children}</Box>
	</>;
}

/** Compact route-specific layout for /builder/keychain: omits the 72px site header so the 48px builder bar and canvas dominate. */
export function KeychainBuilderLayout({ children }: LayoutProps) {
	return (
		<Box
			component="main"
			data-keychain-compact-layout="true"
			sx={{
				height: { xs: "100dvh", md: "100dvh" },
				minHeight: "100dvh",
				bgcolor: "#101116",
				boxSizing: "border-box",
				overflow: "hidden",
			}}
		>
			{children}
		</Box>
	);
}
