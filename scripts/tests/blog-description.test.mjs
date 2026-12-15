import assert from "node:assert/strict";
import test from "node:test";
import { resolveBlogDescription, toPlainTextDescription } from "../migration/blog-description.mjs";
import { compileBlogPost } from "../migration/generate-blog-data.mjs";

test("toPlainTextDescription converts Markdown, HTML, entities, whitespace, Unicode, literals, and long text", () => {
	const cases = [
		{
			name: "emphasis and inline code",
			input: "**INUT Design** cung cấp *nam châm*, ***phiên bản mới***, ~~cũ~~ và `acrylic`.",
			expected: "INUT Design cung cấp nam châm, phiên bản mới, cũ và acrylic.",
		},
		{
			name: "links keep labels and drop destination URLs",
			input: 'Xem [Acrylic Magnet](https://inutdesign.com/services/an-pham-luu-niem/acrylic-magnet "INUT") và [bài hướng dẫn](/blog/acrylic).',
			expected: "Xem Acrylic Magnet và bài hướng dẫn.",
		},
		{
			name: "reference-style links keep labels and drop reference definitions",
			input: "Tham khảo [mẫu thiết kế][1] ngay.\n\n[1]: https://inutdesign.com/mau",
			expected: "Tham khảo mẫu thiết kế ngay.",
		},
		{
			name: "images extract alt text and omit images without alt",
			input: "Mẫu ![Acrylic magnet tròn](https://example.com/a.png) và ![](https://example.com/empty.png) đẹp.",
			expected: "Mẫu Acrylic magnet tròn và đẹp.",
		},
		{
			name: "safe HTML tags preserve readable text and nested Markdown",
			input: '<b>Chữ đậm</b>, <strong>INUT</strong>, <a href="https://inutdesign.com">liên kết</a>, <img src="x" alt="Ảnh sản phẩm" onerror="alert(1)"> và <em>hello **world**</em>.',
			expected: "Chữ đậm, INUT, liên kết, Ảnh sản phẩm và hello world.",
		},
		{
			name: "unsafe HTML elements, comments, and event handlers are stripped",
			input: '<script>alert("xss")</script>Nội dung thật<!-- ghi chú --><style>body{display:none}</style><iframe src="https://bad.test">fallback</iframe><svg onload="alert(1)"><text>svg</text></svg><noscript>nojs</noscript>',
			expected: "Nội dung thật",
		},
		{
			name: "inline unsafe script inside paragraph strips script content",
			input: '![](https://example.com/noalt.png)   <script>bad()</script>   Văn bản hợp lệ',
			expected: "Văn bản hợp lệ",
		},
		{
			name: "HTML entities are decoded and escaped brackets/stars remain literal",
			input: "INUT &amp; Bạn &nbsp; &ndash; &mdash; &copy; &lt;tag&gt; \\*sao\\* \\[ngoặc\\]",
			expected: "INUT & Bạn – — © <tag> *sao* [ngoặc]",
		},
		{
			name: "multiline blocks, headings, lists, and breaks normalize whitespace",
			input: "# Tiêu đề\n\nĐoạn 1\n\n- Mục một\n- Mục hai\n\nA<br>B",
			expected: "Tiêu đề Đoạn 1 Mục một Mục hai A B",
		},
		{
			name: "literal symbols, underscores, and Vietnamese Unicode are preserved",
			input: "Giá 1 < 2, file_name_v2.pdf, C#, 100%, Tiếng Việt có dấu: ă, â, đ, ê, ô, ơ, ư, ỹ ✨",
			expected: "Giá 1 < 2, file_name_v2.pdf, C#, 100%, Tiếng Việt có dấu: ă, â, đ, ê, ô, ơ, ư, ỹ ✨",
		},
		{
			name: "long description over 160 characters is not truncated",
			input: "**Acrylic magnet** ".repeat(15) + "kết thúc đầy đủ.",
			expected: "Acrylic magnet ".repeat(15) + "kết thúc đầy đủ.",
		},
	];

	for (const testCase of cases) {
		assert.equal(toPlainTextDescription(testCase.input), testCase.expected, testCase.name);
	}
	assert.ok(toPlainTextDescription("**Acrylic magnet** ".repeat(15)).length > 160);
});

test("resolveBlogDescription applies frontmatter precedence, markup-only fallback, and empty handling", () => {
	const cases = [
		{
			name: "explicit frontmatter description wins over excerpt",
			description: "Mô tả **riêng** [xem](/blog/a)",
			excerpt: "Excerpt **dự phòng**",
			expected: "Mô tả riêng xem",
		},
		{
			name: "empty or whitespace frontmatter falls back to cleaned excerpt",
			description: "   \n\t  ",
			excerpt: "\nTại **INUT Design**, bạn có thể in [Acrylic magnet](/services/an-pham-luu-niem/acrylic-magnet).\n\n",
			expected: "Tại INUT Design, bạn có thể in Acrylic magnet.",
		},
		{
			name: "markup-only frontmatter falls back to cleaned excerpt",
			description: "---\n![](https://example.com/a.png) <script>alert(1)</script> [ ](https://x.com)",
			excerpt: "Nội dung **excerpt** thật",
			expected: "Nội dung excerpt thật",
		},
		{
			name: "missing frontmatter falls back to cleaned excerpt",
			description: undefined,
			excerpt: "Đoạn **tóm tắt** đầu bài",
			expected: "Đoạn tóm tắt đầu bài",
		},
		{
			name: "both sources empty or markup-only return empty string",
			description: "<span></span><!-- comment -->",
			excerpt: "![](https://example.com/noalt.png)\n\n---",
			expected: "",
		},
		{
			name: "both sources nullish return empty string",
			description: null,
			excerpt: undefined,
			expected: "",
		},
	];

	for (const testCase of cases) {
		assert.equal(
			resolveBlogDescription(testCase.description, testCase.excerpt),
			testCase.expected,
			testCase.name,
		);
	}
});

test("compileBlogPost cleans description while preserving raw excerpt and compiled htmlContent", async () => {
	const rawExcerpt = "\n**Acrylic magnet** tại [INUT](https://inutdesign.com)!\n\n";
	const sourceWithExcerptOnly = [
		"---",
		'slug: "sample-post"',
		'title: "Sample Post"',
		'date: "2026-10-08T00:00:00.000Z"',
		'author: "INUT"',
		'author_title: "Team"',
		'author_url: "https://inutdesign.com"',
		'author_image_url: "https://inutdesign.com/branding/pwa-icon-192.avif"',
		"tags:",
		'  - "magnet"',
		"---",
		rawExcerpt + "<!-- truncate-->****",
		"",
		"## Nội dung chính",
		"",
		"Đoạn văn **chi tiết**.",
	].join("\n");

	const compiledFallback = await compileBlogPost("2026-10-08-sample-post.md", sourceWithExcerptOnly);
	assert.equal(compiledFallback.excerpt, rawExcerpt);
	assert.equal(compiledFallback.description, "Acrylic magnet tại INUT!");
	assert.match(compiledFallback.htmlContent, /<h2 id="nội-dung-chính">/);
	assert.match(compiledFallback.htmlContent, /<strong>chi tiết<\/strong>/);

	const sourceWithExplicitDesc = sourceWithExcerptOnly.replace(
		'slug: "sample-post"',
		'slug: "sample-post"\ndescription: "Mô tả **riêng** [tại đây](/blog/sample-post)"',
	);
	const compiledExplicit = await compileBlogPost("2026-10-08-sample-post.md", sourceWithExplicitDesc);
	assert.equal(compiledExplicit.excerpt, rawExcerpt);
	assert.equal(compiledExplicit.description, "Mô tả riêng tại đây");
	assert.equal(compiledExplicit.htmlContent, compiledFallback.htmlContent);

	const sourceWithNoUsableDesc = [
		"---",
		'slug: "empty-post"',
		'title: "Empty Desc Post"',
		'date: "2026-10-08T00:00:00.000Z"',
		'author: "INUT"',
		'author_title: "Team"',
		'author_url: "https://inutdesign.com"',
		'author_image_url: "https://inutdesign.com/branding/pwa-icon-192.avif"',
		'description: "<!-- hidden -->"',
		"tags:",
		'  - "magnet"',
		"---",
		"![](https://example.com/a.png)<!-- truncate-->****",
		"",
		"Thân bài vẫn có nội dung.",
	].join("\n");
	const compiledEmpty = await compileBlogPost("2026-10-08-empty-post.md", sourceWithNoUsableDesc);
	assert.equal(compiledEmpty.description, "");
	assert.equal(compiledEmpty.excerpt, "![](https://example.com/a.png)");
	assert.match(compiledEmpty.htmlContent, /Thân bài vẫn có nội dung\./);
});

test("utils/posts preserves list excerpt vs clean detail description and Seo handles empty description", async () => {
	const { register } = await import("node:module");
	const { pathToFileURL } = await import("node:url");
	register("./scripts/typescript-loader.mjs", pathToFileURL("./"));

	const [{ getPostBySlug, getPostListSummary }, React, { renderToStaticMarkup }, { HeadManagerContext }, { Seo }] =
		await Promise.all([
			import("../../utils/posts.ts"),
			import("react"),
			import("react-dom/server"),
			import("next/dist/shared/lib/head-manager-context.shared-runtime.js"),
			import("../../components/common/seo.tsx"),
		]);

	const detailPost = await getPostBySlug("tai-sao-chon-inut-design-cho-nhu-cau-in-an-da-nang");
	const listPosts = await getPostListSummary();
	const listPost = listPosts.find((p) => p.slug === "tai-sao-chon-inut-design-cho-nhu-cau-in-an-da-nang");

	assert.ok(detailPost);
	assert.ok(listPost);
	assert.ok(!detailPost.description.includes("**"));
	assert.ok(detailPost.description.length > 160);
	assert.ok(listPost.description.includes("**INUT Design**"));

	const conciseDetailPost = await getPostBySlug("acrylic-magnet-la-gi-nam-cham-mica-luu-niem");
	const conciseListPost = listPosts.find((p) => p.slug === "acrylic-magnet-la-gi-nam-cham-mica-luu-niem");
	assert.ok(conciseDetailPost);
	assert.ok(conciseListPost);
	assert.ok(!conciseDetailPost.description.includes("**"));
	assert.ok(conciseDetailPost.description.length >= 130 && conciseDetailPost.description.length <= 155);
	assert.ok(conciseListPost.description.includes("**Acrylic magnet**"));

	const headElements = [];
	const headManager = {
		updateHead: (tags) => {
			for (const el of tags) headElements.push(el);
		},
		mountedInstances: new Set(),
	};
	const postUrl = "https://inutdesign.com/blog/empty-desc";
	renderToStaticMarkup(
		React.default.createElement(
			HeadManagerContext.Provider,
			{ value: headManager },
			React.default.createElement(Seo, {
				data: {
					title: "Empty Desc Post - Blog - INUT Design",
					description: "",
					url: postUrl,
					thumbnailUrl: "https://inutdesign.com/branding/ogImage.avif",
					productStructuredData: JSON.stringify({
						"@context": "https://schema.org",
						"@type": "BlogPosting",
						headline: "Empty Desc Post",
						description: "",
						mainEntityOfPage: postUrl,
					}),
					breadcrumbs: [
						{ name: "Trang chủ", item: "/" },
						{ name: "Blog", item: "/blog" },
						{ name: "Empty Desc Post", item: "/blog/empty-desc" },
					],
				},
			}),
		),
	);
	const headHtml = renderToStaticMarkup(
		React.default.createElement(React.default.Fragment, null, ...headElements),
	);
	assert.match(headHtml, /<meta name="description" content=""\s*\/>/);
	assert.match(headHtml, /<meta property="og:description" content=""\s*\/>/);
	assert.match(headHtml, /<meta property="twitter:description" content=""\s*\/>/);
	assert.ok(headHtml.includes('"description":""'));
	assert.match(headHtml, /<link rel="canonical" href="https:\/\/inutdesign\.com\/blog\/empty-desc"\s*\/>/);
});
