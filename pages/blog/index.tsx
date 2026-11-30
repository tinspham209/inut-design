import { bannerApi } from "@/api-client/banner";
import { sanityImageUrl } from "@/api-client/sanity-image";
import { PostItem } from "@/components/blog";
import { Seo } from "@/components/common";
import { HeroImage } from "@/components/home";
import { MainLayout } from "@/components/layout";
import { Post } from "@/models";
import { Banner } from "@/models/banner";
import { NextPageWithLayout } from "@/models/common";
import { getPostListSummary } from "@/utils";
import { trackEvent } from "@/utils/analytics";
import { Box, Breadcrumbs, Container, Divider, Link as MuiLink, Typography } from "@mui/material";
import Link from "next/link";
import { GetStaticProps } from "next";
import dynamic from "next/dynamic";
const CountUp = dynamic(() => import("react-countup").then((module) => module.default), {
	ssr: false,
});

const BlogContainer: NextPageWithLayout = ({ posts, banner }: Props) => {
	const handlePostClick = (post: Post) => {
		trackEvent("blog_post_click", {
			// eslint-disable-next-line camelcase
			post_title: post.title,
			// eslint-disable-next-line camelcase
			post_slug: post.slug,
		});
	};
	return (
		<Box component={"section"} bgcolor="secondary.dark" pt={4} pb={4}>
			<Seo
				data={{
					title: "Blog - INUT Design",
					description:
						"Thiết kế & In ấn - Skin Laptop - Sticker - Decal - Thiệp - Card - Tem Nhãn, skin laptop da nang, skin laptop đà nẵng",
					url: "https://inutdesign.com/blog",
					thumbnailUrl: sanityImageUrl(banner.image, "seo") || "/branding/ogImage.avif",
				}}
			/>

			<HeroImage imgUrl={sanityImageUrl(banner.image, "hero")} />
			<Container>
				<Box>
					<Breadcrumbs>
						<MuiLink component={Link} href={"/"}>
							Trang chủ
						</MuiLink>

						<Typography color="text.primary">Blog</Typography>
					</Breadcrumbs>
					<Box mt={3}>
						<Typography variant="h1" fontWeight="bold" textAlign="center">
							Blog (<CountUp end={posts.length} duration={1} />)
						</Typography>
					</Box>
					<Box component="ul" sx={{ listStyleType: "none", p: 0, mt: 3 }}>
						{posts.map((post) => (
							<li key={post.id}>
								<MuiLink
									onClick={() => handlePostClick(post)}
									component={Link}
									href={`/blog/${post.slug}`}
								>
									<PostItem post={post} />
								</MuiLink>

								<Divider sx={{ my: 3 }} />
							</li>
						))}
					</Box>
				</Box>
			</Container>
		</Box>
	);
};

BlogContainer.Layout = MainLayout;

type Props = {
	posts: Post[];
	banner: Banner;
};

export const getStaticProps: GetStaticProps<Props> = async () => {
	const posts = await getPostListSummary();
	const banner: Banner = await bannerApi.getBannerPage("blogs-page");

	return {
		props: {
			posts: posts.sort((a, b) => (a.publishedDate < b.publishedDate ? 1 : -1)),
			banner: banner ? banner[0] : [],
		},
	};
};

export default BlogContainer;
