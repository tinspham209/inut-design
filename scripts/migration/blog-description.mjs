import { fromHtml } from "hast-util-from-html";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";

const markdownToHtmlCompiler = unified()
	.use(remarkParse)
	.use(remarkGfm)
	.use(remarkRehype, { allowDangerousHtml: true })
	.use(rehypeStringify, { allowDangerousHtml: true });

const descriptionSanitizeSchema = {
	...defaultSchema,
	strip: [
		...(defaultSchema.strip || []),
		"style",
		"iframe",
		"object",
		"embed",
		"svg",
		"math",
		"noscript",
		"template",
		"textarea",
		"title",
		"audio",
		"video",
		"canvas",
		"head",
	],
};

const descriptionSanitizer = unified().use(rehypeSanitize, descriptionSanitizeSchema);

const BLOCK_TAGS = new Set([
	"p",
	"div",
	"section",
	"article",
	"header",
	"footer",
	"aside",
	"nav",
	"blockquote",
	"pre",
	"h1",
	"h2",
	"h3",
	"h4",
	"h5",
	"h6",
	"ul",
	"ol",
	"li",
	"dl",
	"dt",
	"dd",
	"table",
	"thead",
	"tbody",
	"tfoot",
	"tr",
	"td",
	"th",
	"hr",
	"br",
]);

function extractReadableText(node) {
	if (!node) return "";
	if (node.type === "text") return node.value || "";
	if (node.type === "element") {
		const tag = typeof node.tagName === "string" ? node.tagName.toLowerCase() : "";
		if (tag === "img") {
			const alt = node.properties?.alt;
			return typeof alt === "string" && alt.trim() ? ` ${alt} ` : "";
		}
		if (tag === "br" || tag === "hr") return " ";
		const inner = (node.children || []).map(extractReadableText).join("");
		return BLOCK_TAGS.has(tag) ? ` ${inner} ` : inner;
	}
	if (Array.isArray(node.children)) {
		return node.children.map(extractReadableText).join("");
	}
	return "";
}

/**
 * Converts Markdown/HTML blog description or excerpt text into clean readable plain text.
 * Preserves link labels, image alt text, decoded entities, Unicode, and literal text while
 * removing Markdown syntax, link destinations, unsafe HTML, and redundant whitespace.
 */
export function toPlainTextDescription(rawSource) {
	if (typeof rawSource !== "string" || !rawSource.trim()) return "";
	const compiledHtml = String(markdownToHtmlCompiler.processSync(rawSource));
	const fragment = fromHtml(compiledHtml, { fragment: true });
	const sanitizedTree = descriptionSanitizer.runSync(fragment);
	return extractReadableText(sanitizedTree).replace(/\s+/g, " ").trim();
}

/**
 * Resolves clean metadata description using frontmatter description first,
 * then falling back to cleaned excerpt, or empty string when neither yields text.
 */
export function resolveBlogDescription(frontmatterDescription, excerpt) {
	const cleanedDescription = toPlainTextDescription(frontmatterDescription);
	if (cleanedDescription) return cleanedDescription;
	return toPlainTextDescription(excerpt);
}
