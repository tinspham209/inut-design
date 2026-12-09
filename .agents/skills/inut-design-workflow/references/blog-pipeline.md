# Blog rendering & precompile pipeline

Posts live in `blog/YYYY-MM-DD-slug.md` with `slug`, quoted `title`, `tags`,
quoted ISO `date`, and author metadata (`author_image_url:
https://inutdesign.com/branding/pwa-icon-192.avif`). Do not rename existing
posts without redirects.

## Deterministic precompile & search artifacts

Blog Markdown is precompiled at build/migration time into two generated files:
1. `pnpm migration:blog-data` (`scripts/migration/generate-blog-data.mjs`) compiles
   all `blog/*.md` files with `gray-matter` + `unified`/`remark`/`rehype`
   (including HTML sanitization self-check and `author_image_url` fallback guard
   against the retired 404 Cloudinary URL) into `data/blog-posts.json`.
2. `pnpm migration:search-index` (`scripts/migration/generate-search-index.mjs`)
   rebuilds `public/search-index.json` (combining static routes, product pages,
   blog posts, and Sanity catalog data).

Any blog addition or edit MUST regenerate both artifacts so the post appears in
`/blog`, `/blog/[slug]`, `/sitemap.xml` (on build), and `/search`.

## Rendering & mobile invariants

- `components/common/markdown/MarkdownWrapper.tsx` wraps rendered post HTML;
  preserve `& table { overflow: auto; display: block; }` and `& a { overflowWrap:
  "anywhere"; wordBreak: "break-word"; }` so long URLs never cause horizontal
  overflow on 320px/390px viewports.
- Parser edits must preserve existing posts, `<!-- truncate-->****` excerpt
  markers, frontmatter, sanitization rules, routing, and list/detail behavior.
- Prose/editorial rules live in [inut-content-writer](../../inut-content-writer/SKILL.md),
  not a second competing contract.
- Rendering/runtime edits require `pnpm lint`, `pnpm exec tsc --noEmit`,
  `pnpm build:vinext`, and browser checks at `320x700` and `390x844`; prose-only
  edits use `validate-blog.mjs` plus artifact regeneration and browser check.
