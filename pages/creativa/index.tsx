import type { GetStaticProps } from "next";
import Head from "next/head";
import { CreativaLayout } from "@/components/layout";
import { CreativaSeo } from "@/components/creativa/Seo";
import { CreativaHomepage } from "@/components/creativa/Homepage";
import { GALLERY_TEASER } from "@/data/creativa/gallery";
import { HOME_FEATURED_SLUGS, HOME_STYLES } from "@/data/creativa/homepage";
import type { NextPageWithLayout } from "@/models/common";
import type { CreativaCatalogPage } from "@/models/creativa";
import { CreativaError } from "@/utils/creativa/contracts";
import { validateStaticSlugs } from "@/server/static-paths";

type Props = {
	catalog: CreativaCatalogPage | null;
	catalogError: string | null;
	styleSlugs: string[];
	teaserSlugs: string[];
};

const CreativaHome: NextPageWithLayout<Props> = ({ catalog, catalogError, styleSlugs, teaserSlugs }) => (
	<>
		<Head>
			{/* Fonts are scoped to this marketing draft rather than every storefront page. */}
			{/* eslint-disable-next-line @next/next/no-page-custom-font */}
			<link
				href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600;700&family=Nunito+Sans:wght@400;600;700&display=swap"
				rel="stylesheet"
			/>
		</Head>
		<CreativaSeo
			title="Skin MacBook — Đổi skin. Bật cá tính."
			path="/creativa"
			description="Khám phá skin MacBook INUT Creativa: chọn thiết kế hợp gu, đúng dòng máy và phạm vi dán dành cho bạn."
		/>
		<CreativaHomepage
			catalog={catalog}
			catalogError={catalogError}
			styleSlugs={styleSlugs}
			teaserSlugs={teaserSlugs}
		/>
	</>
);

CreativaHome.Layout = CreativaLayout;

export const getStaticProps: GetStaticProps<Props> = async () => {
	const { creativaCatalogApi } = await import("@/api-client/creativa-catalog");
	try {
		const catalog = await creativaCatalogApi.getPage();
		validateStaticSlugs(catalog.items, "Sanity Creativa homepage");
		const bySlug = new Map(catalog.items.map((product) => [product.slug.current, product]));
		const desired = [...new Set([...HOME_FEATURED_SLUGS, ...[...HOME_STYLES, ...GALLERY_TEASER].map(({ slug }) => slug)])];
		const missing = catalog.cursor ? desired.filter((slug) => !bySlug.has(slug)) : [];
		if (missing.length) {
			try {
				const additional = await creativaCatalogApi.getPublishedCards(missing);
				validateStaticSlugs(additional, "Sanity Creativa homepage featured cards");
				for (const product of additional) bySlug.set(product.slug.current, product);
			} catch {
				// Keep browsing available if the optional curated-card read fails.
			}
		}
		const featured = HOME_FEATURED_SLUGS.flatMap((slug) => {
			const product = bySlug.get(slug);
			return product ? [product] : [];
		});
		const featuredIds = new Set(featured.map((product) => product._id));
		const items = [...featured, ...catalog.items.filter((product) => !featuredIds.has(product._id))];
		const styleSlugs = HOME_STYLES.filter(({ slug }) => bySlug.has(slug)).map(({ slug }) => slug);
		return {
			props: {
				catalog: { ...catalog, items: items.slice(0, 4), cursor: null },
				catalogError: null,
				styleSlugs,
				teaserSlugs: [...new Set(GALLERY_TEASER.filter(({ slug }) => bySlug.has(slug)).map(({ slug }) => slug))],
			},
		};
	} catch (failure) {
		console.error("[Creativa homepage] Rendering unavailable catalog.", {
			code: failure instanceof CreativaError ? failure.code : "CATALOG_UNAVAILABLE",
		});
		return {
			props: {
				catalog: null,
				styleSlugs: [],
				teaserSlugs: [],
				catalogError:
					failure instanceof CreativaError ? failure.message : "Không thể tải bộ sưu tập lúc này.",
			},
		};
	}
};

export default CreativaHome;
