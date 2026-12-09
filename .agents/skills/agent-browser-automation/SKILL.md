---
name: agent-browser-automation
description: "Use whenever you need to verify UI changes in the browser, run regression tests on critical flows (cart, checkout, blog), take screenshots for proof, or interact with web pages programmatically. This skill leverages the `agent-browser` CLI. Always use this when the user asks to 'verify in the browser', 'check the page', 'test the flow', 'take a screenshot', or whenever a code change should be visually confirmed. Also use for reading external docs or checking competitor pages."
---

# Agent Browser Automation Skill

## Prerequisite

The `agent-browser` CLI must be installed before use. If it's not available, run:

```bash
agent-browser install
```

Verify installation with `agent-browser --version`. If the command is not found, ask the user to install it first.

## When to use

Use this skill for:

- **UI Verification**: Confirming visual changes after styling updates.
- **Regression Testing**: Ensuring business-critical flows (cart, checkout, blog, product pages) still work.
- **Mobile & SEO Verification**: Confirming `320x700` and `390x844` responsive layouts (`nonTableOverflow === 0`, `brokenImgs === 0`, single `h1`, canonical, `robots`).
- **Content Exploration**: Reading external documentation or competitor pages for inspiration.
- **Dynamic Content Checks**: Verifying Sanity data renders correctly in the browser.

## Step-by-step workflow

1. **Start/Ensure Local Dev Server (Vinext / Vite)**

   - For local INUT Design verification, start Vite bound explicitly to IPv4 so `127.0.0.1` requests never hit `ERR_CONNECTION_REFUSED` (Vite defaults to IPv6 `::1` without `--host`):
     ```bash
     ./node_modules/.bin/vite dev --host 127.0.0.1 --port 3123
     ```
     (Or reuse an existing `pnpm dev:vinext` server on `http://localhost:3001`.)
   - Always register a `trap 'agent-browser close >/dev/null 2>&1 || true; kill $SERVER_PID >/dev/null 2>&1 || true' EXIT` handler in scripts so neither Chromium nor Vite leaks after exit.

2. **Initialize Browser Session**

   - `agent-browser set viewport 320 700` (or `390 844`, `1280 900`)
   - `agent-browser open http://127.0.0.1:3123/<route>` (or `https://inutdesign.com/<route>` for live post-deploy checks)
   - `agent-browser wait --load domcontentloaded && agent-browser wait 700`

3. **Explore and Interact**

   - **Snapshot**: `agent-browser snapshot -i` to see the accessibility tree with refs (`@e1`, `@e2`, etc.).
   - **Click**: `agent-browser click @ref` to interact with elements.
   - **Type**: `agent-browser type @ref "text"` to fill forms.
   - **Scroll**: `agent-browser scroll down` or `agent-browser scroll up`.

4. **Verify and Assert**

   - **DOM / Responsive / SEO Eval**:
     ```bash
     agent-browser eval '(() => {
       const h1s = document.querySelectorAll("h1").length;
       const imgs = [...document.querySelectorAll("img")];
       const brokenImgs = imgs.filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute("src"));
       const vw = document.documentElement.clientWidth;
       const nonTableOverflow = [...document.querySelectorAll("body *")].filter(el => {
         if (el.closest("table")) return false;
         const r = el.getBoundingClientRect();
         return r.width > 0 && r.right > vw + 2;
       }).length;
       const canonical = document.querySelector("link[rel=canonical]")?.getAttribute("href") || "";
       const robots = document.querySelector("meta[name=robots]")?.getAttribute("content") || "";
       return JSON.stringify({ h1s, brokenImgs: brokenImgs.length, nonTableOverflow, canonical, robots });
     })()'
     ```
   - **Screenshot**: `agent-browser screenshot path/to/image.png` for visual proof.
   - **Snapshot Check**: Use the snapshot output to confirm text presence or element visibility.

5. **Clean up**
   - Always run `agent-browser close` to terminate the session and free resources.

## Common Flow Examples

### Verify Lighters Catalog & Cart Functionality (Read-Only / No Real Order Submit)

1. `agent-browser open http://127.0.0.1:3123/san-pham/lighters`
2. `agent-browser snapshot -i` (Find a product / "Add to Cart" button ref)
3. `agent-browser click @ref`
4. `agent-browser open http://127.0.0.1:3123/checkout/lighters`
5. `agent-browser snapshot -i` (Verify item and subtotal render; do not submit production orders)

### Check Blog & Mobile Rendering

1. `agent-browser set viewport 320 700`
2. `agent-browser open http://127.0.0.1:3123/blog`
3. `agent-browser snapshot -i` (Find a blog post link ref)
4. `agent-browser click @ref`
5. Wait for load and run the DOM/overflow/image/canonical eval check at `320x700` and `390x844`.

## Guardrails

- **Token Efficiency**: Always use `snapshot -i` to get the compact accessibility tree instead of full DOM.
- **Wait for Load**: Use `wait --load domcontentloaded` plus a short settle wait (`600`–`800` ms) before evaluating layout or taking screenshots.
- **Relative Refs**: Refs can change after page updates/navigations. Always take a fresh snapshot before interacting.
- **No Production Side Effects**: Never submit real orders, contact forms, or notifications during smoke verification.
