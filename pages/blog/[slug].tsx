import { PostItem } from "@/components/blog";
import { Seo } from "@/components/common";
import MarkdownWrapper from "@/components/common/markdown/MarkdownWrapper";
import { MainLayout } from "@/components/layout";
import { Post } from "@/models";
import { getAllPostSlugs, getPostBySlug } from "@/utils";
import { SITE_URL } from "@/utils/siteUrl";
import { trackEvent } from "@/utils/analytics";
import { Box, Breadcrumbs, Container, Divider, Link as MuiLink, Typography } from "@mui/material";
import { GetStaticPaths, GetStaticProps, GetStaticPropsContext } from "next";
import Link from "next/link";
import Script from "next/script";
import React from "react";
import { validateStaticSlugs } from "@/server/static-paths";

export interface BlogPageProps {
	post: Post;
}

export default function BlogDetailPage({ post }: BlogPageProps) {
	React.useEffect(() => {
		if (post) {
			trackEvent("blog_post_view", {
				// eslint-disable-next-line camelcase
				post_title: post.title,
				// eslint-disable-next-line camelcase
				post_slug: post.slug,
			});
		}
	}, [post]);

	if (!post) return null;
	const postUrl = `${SITE_URL}/blog/${post.slug}`;
	const articleStructuredData = JSON.stringify({
		"@context": "https://schema.org",
		"@type": "BlogPosting",
		headline: post.title,
		description: post.description,
		datePublished: post.publishedDate,
		mainEntityOfPage: postUrl,
		...(post.ogImage ? { image: post.ogImage } : {}),
		author: post.author
			? {
					"@type": "Person",
					name: post.author.name,
					url: post.author.profileUrl || undefined,
				}
			: undefined,
		publisher: {
			"@type": "Organization",
			name: "INUT Design",
			logo: {
				"@type": "ImageObject",
				url: `${SITE_URL}/branding/logo.avif`,
			},
		},
	});

	return (
		<Box my={6}>
			<Seo
				data={{
					title: post.title + " - Blog - INUT Design",
					description: post.description,
					url: postUrl,
					thumbnailUrl:
						post.ogImage ||
						"https://res.cloudinary.com/dmspucdtf/image/upload/v1663573733/294864835_731768937929745_7146257828673250026_n_fv3uhz.webp",
					productStructuredData: articleStructuredData,
					breadcrumbs: [
						{ name: "Trang chủ", item: "/" },
						{ name: "Blog", item: "/blog" },
						{ name: post.title, item: `/blog/${post.slug}` },
					],
				}}
			/>

			<Container>
				<Breadcrumbs
					sx={{
						mb: 4,
					}}
				>
					<MuiLink component={Link} href={"/"}>Trang chủ</MuiLink>
					<MuiLink component={Link} href={"/blog"}>Blog</MuiLink>
					<Typography>{post.title}</Typography>
				</Breadcrumbs>
				<PostItem
					headingComponent="h1"
					showByline
					post={{
						id: post.id,
						slug: post.slug,
						title: post.title,
						description: "",
						publishedDate: post.publishedDate,
						tagList: post.tagList,
						author: post.author,
					}}
				/>

				<Divider />

				<MarkdownWrapper>
					<div
						dangerouslySetInnerHTML={{
							__html: post.htmlContent || "",
						}}
					></div>
				</MarkdownWrapper>
			</Container>

			<Script src="/prism.js" strategy="afterInteractive"></Script>
		</Box>
	);
}

BlogDetailPage.Layout = MainLayout;

export const getStaticPaths: GetStaticPaths = async () => {
	const slugs = validateStaticSlugs(await getAllPostSlugs(), "blog Markdown frontmatter");

	return {
		paths: slugs.map((slug) => ({ params: { slug } })),
		fallback: false,
	};
};

export const getStaticProps: GetStaticProps<BlogPageProps> = async (
	context: GetStaticPropsContext
) => {
	try {
		const slug = context.params?.slug;
		if (!slug) return { notFound: true };

		const post = await getPostBySlug(slug);
		if (!post || !post.htmlContent) return { notFound: true };

		return {
			props: {
				post,
			},
		};
	} catch (error) {
		console.error("Error loading blog post:", error);
		return { notFound: true };
	}
};
