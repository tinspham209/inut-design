import { Seo } from "@/components/common";
import { ProductPageData } from "@/models/product-page";
import { trackViewProduct } from "@/utils/analytics";
import { Box, Container, Link as MuiLink, Stack, Typography } from "@mui/material";
import Link from "next/link";
import React, { useEffect } from "react";
import { ProductPageTemplateV1 } from "./v1/ProductPageTemplateV1";
import { ProductPageTemplateV2 } from "./v2/ProductPageTemplateV2";
import { ProductPageTemplateV3 } from "./v3/ProductPageTemplateV3";

/**
 * ProductLayoutVersion defines the available UI variants for product pages.
 */
export type ProductLayoutVersion = "v1" | "v2" | "v3";

interface ProductPageTemplateProps {
	data: ProductPageData;
	version?: ProductLayoutVersion;
}

/**
 * ProductPageTemplate acts as the main entry point for product pages.
 * It dynamically renders the appropriate version-specific layout based on the version prop.
 */
export const ProductPageTemplate: React.FC<ProductPageTemplateProps> = ({
	data,
	version = "v1",
}) => {
	useEffect(() => {
		trackViewProduct({
			id: data.id,
			name: data.name,
			category: data.category,
		});
	}, [data, version]);

	const renderSeo = () => (
		<Seo
			data={{
				title: data.seo.title,
				description: data.seo.description,
				url: data.seo.url,
				thumbnailUrl: data.seo.thumbnailUrl,
				productStructuredData: data.seo.productStructuredData,
				breadcrumbs: data.seo.breadcrumbs,
				canonical: data.seo.canonical,
				noindex: data.seo.noindex,
			}}
		/>
	);

	const renderLayout = () => {
		switch (version) {
			case "v3":
				return <ProductPageTemplateV3 data={data} />;
			case "v2":
				return <ProductPageTemplateV2 data={data} />;
			case "v1":
			default:
				return <ProductPageTemplateV1 data={data} />;
		}
	};

	return (
		<>
			{renderSeo()}
			{renderLayout()}
			{data.guides && data.guides.length > 0 && (
				<Box component="aside" sx={{ bgcolor: "background.paper", py: 5, px: 2 }}>
					<Container maxWidth="md">
						<Typography variant="h2" fontWeight={800} mb={2}>
							Hướng dẫn chọn đúng quy cách
						</Typography>
						<Stack spacing={1.5}>
							{data.guides.map((guide) => (
								<MuiLink
									key={guide.href}
									component={Link}
									href={guide.href}
									underline="hover"
								>
									{guide.label}
								</MuiLink>
							))}
						</Stack>
					</Container>
				</Box>
			)}
		</>
	);
};
