import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const browser = "agent-browser";
const baseUrl = process.env.KEYCHAIN_BASE_URL || "http://127.0.0.1:3000";
const route = new URL("/builder/keychain", baseUrl).toString();
const builderRoot = `document.querySelector('[aria-label="Bản xem trước móc khóa"]')?.closest('.MuiContainer-root')`;
const session = execFileSync(
	browser,
	["session", "id", "--scope", "worktree", "--prefix", "keychain-phase1"],
	{ encoding: "utf8" }
).trim();
const run = (...args) =>
	execFileSync(browser, ["--session", session, ...args], {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	}).trim();
const evaluate = (expression) => run("eval", expression);
const assertBrowser = (expression, message) => {
	const result = evaluate(expression);
	assert.match(result, /true/i, `${message}; browser returned ${result}`);
};

try {
	run("open", route);
	run("wait", "3000");

	const viewports = [
		[360, 800],
		[390, 844],
		[1024, 768],
		[1440, 900],
	];
	const results = [];

	for (const [width, height] of viewports) {
		run("set", "viewport", String(width), String(height));
		run("wait", "200");
		assertBrowser(
			"document.documentElement.scrollWidth <= window.innerWidth",
			`${width}x${height} has zero horizontal overflow`
		);
		assertBrowser(
			"document.querySelector('[aria-label=\"Bản xem trước móc khóa\"]') !== null",
			`${width}x${height} renders the preview region`
		);
		assertBrowser(
			"document.querySelector('[data-pilot-toggle-badge=\"true\"]') === null && document.querySelector('[data-pilot-panel-entry=\"true\"]') === null && document.querySelector('[data-pilot-export-dialog=\"true\"]') === null",
			`${width}x${height} hides all internal pilot export UI on default customer route`
		);
		assertBrowser(
			"document.body.innerText.includes('Chọn ảnh của bạn') && document.body.innerText.includes('Thử mẫu')",
			`${width}x${height} shows empty-stage primary actions`
		);

		if (width < 900) {
			// Ensure no fixed mobile sticky footer exists inside the builder
			assertBrowser(
				`!Array.from(${builderRoot}?.parentElement?.querySelectorAll('*')||[]).some(el => {
					const s = getComputedStyle(el);
					return s.position === 'fixed' && parseFloat(s.bottom) === 0 && el.innerText?.includes('Xuất PNG');
				})`,
				`${width}x${height} has no fixed mobile sticky footer`
			);
			// Ensure all primary mobile targets (group launchers, export, header controls, toolbar buttons) meet >=44x44 CSS px
			const primaryIssuesRaw = evaluate(
				`JSON.stringify(Array.from(document.querySelectorAll('[aria-label="Nhóm tùy chỉnh móc khóa"] button, .keychain-preview-header button, .keychain-preview-toolbar button, button')).filter(el => {
					const r = el.getBoundingClientRect();
					if (r.width === 0 || r.height === 0) return false;
					if (el.closest('.keychain-preview-header') || el.closest('.keychain-preview-toolbar')) return true;
					const txt = (el.innerText || '').trim();
					return ['Ảnh','Dáng & móc','Mặt sau','Chất liệu','Chọn ảnh của bạn','Thử mẫu','Xuất PNG','Tải bản duyệt 2 mặt'].includes(txt);
				}).map(el => {
					const r = el.getBoundingClientRect();
					return { text: (el.getAttribute('aria-label') || el.innerText || '').trim(), w: Math.round(r.width), h: Math.round(r.height) };
				}).filter(x => x.w < 44 || x.h < 44))`
			);
			const primaryIssues = JSON.parse(JSON.parse(primaryIssuesRaw));
			assert.deepEqual(
				primaryIssues,
				[],
				`${width}x${height} primary targets meet >=44x44 CSS px: ${JSON.stringify(primaryIssues)}`
			);
			// Accessible separation of view controls vs artwork alignment controls + pinned 2D/3D switcher visible on mobile
			assertBrowser(
				"document.querySelector('[role=\"group\"][aria-label=\"Điều khiển góc nhìn\"]') !== null && document.querySelector('[role=\"group\"][aria-label^=\"Căn chỉnh ảnh mặt\"]') !== null && document.querySelector('[role=\"group\"][aria-label=\"Nền sân khấu\"]') !== null",
				`${width}x${height} exposes accessible view, artwork, and backdrop groups`
			);
			assertBrowser(
				`(() => {
					const header = document.querySelector('.keychain-preview-header')?.getBoundingClientRect();
					const mode = document.querySelector('.keychain-preview-header [aria-label="Chế độ xem"]')?.getBoundingClientRect();
					if (!header || !mode) return false;
					return mode.left >= header.left - 1 && mode.right <= header.right + 1;
				})()`,
				`${width}x${height} keeps 2D/3D mode toggle visible without horizontal header scroll`
			);
		} else {
			assertBrowser(
				"Array.from(document.querySelectorAll('h6')).map(e => e.textContent.trim().toLocaleLowerCase()).join('|') === 'ảnh mặt trước|hình dáng & móc|mặt sau|chất liệu|xuất file'",
				`${width}x${height} orders desktop panels action-first (01 Ảnh mặt trước above 02 Hình dáng & móc)`
			);
			assertBrowser(
				"getComputedStyle(document.querySelector('[aria-label=\"Bản xem trước móc khóa\"]').parentElement).gridTemplateColumns.split(' ').length >= 2",
				`${width}x${height} uses 2-column desktop split`
			);
		}

		results.push({ width, height, ok: true });
	}

	// Mobile Bottom Sheet open/close + focus restoration
	run("set", "viewport", "390", "844");
	run("wait", "200");
	assertBrowser(
		`(() => {
			const btn = Array.from(document.querySelectorAll('[aria-label="Nhóm tùy chỉnh móc khóa"] button')).find(e => e.innerText.trim() === 'Mặt sau');
			if (!btn) return false;
			btn.click();
			return true;
		})()`,
		"opens mobile Mặt sau Bottom Sheet"
	);
	run("wait", "300");
	assertBrowser(
		"document.querySelector('.MuiDrawer-paper') !== null && /đóng/i.test(document.querySelector('.MuiDrawer-paper')?.innerText || '')",
		"Bottom Sheet renders with explicit Đóng control"
	);
	const sheetTargetIssuesRaw = evaluate(
		`JSON.stringify(Array.from(document.querySelectorAll('.MuiDrawer-paper button')).map(el => {
			const r = el.getBoundingClientRect();
			return { text: el.textContent.trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) };
		}).filter(x => x.w > 0 && x.h > 0 && (x.w < 44 || x.h < 44)))`
	);
	const sheetTargetIssues = JSON.parse(JSON.parse(sheetTargetIssuesRaw));
	assert.deepEqual(
		sheetTargetIssues,
		[],
		`Bottom Sheet buttons meet >=44x44 CSS px: ${JSON.stringify(sheetTargetIssues)}`
	);
	assertBrowser(
		`(() => {
			const closeBtn = Array.from(document.querySelectorAll('.MuiDrawer-paper button')).find(e => e.textContent.trim().toLowerCase() === 'đóng');
			if (!closeBtn) return false;
			closeBtn.click();
			return true;
		})()`,
		"closes mobile Bottom Sheet"
	);
	run("wait", "500");
	assertBrowser(
		"document.activeElement?.textContent?.trim() === 'Mặt sau'",
		"closing Bottom Sheet restores focus to triggering launcher button"
	);

	// Try local sample (isolated, zero upload) -> blocked export guides user
	run("network", "route", "**/api/keychain/uploads", "--body", JSON.stringify({
		image: { _type: "image", asset: { _ref: "image-a1b2c3-64x64-png", _type: "reference" } },
		url: "https://cdn.sanity.io/images/abc123/production/a1b2c3-64x64.png",
	}));
	run("network", "route", "**/api/keychain/designs", "--body", JSON.stringify({
		id: "bf9ab3f4-64b2-4f1c-b66d-0a272c7cce6d",
		url: "/builder/keychain?design=bf9ab3f4-64b2-4f1c-b66d-0a272c7cce6d",
	}));
	evaluate(`window.__keychainUploadCount=0;const _f=window.fetch.bind(window);window.fetch=(input,init)=>{const u=typeof input==='string'?input:input?.url||'';if(u.includes('/api/keychain/uploads'))window.__keychainUploadCount++;return _f(input,init)};true`);

	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('button')).find(e => e.innerText.trim() === 'Thử mẫu'); if (!b) return false; b.click(); return true; })()",
		"activates local demo sample"
	);
	run("wait", "700");
	assertBrowser(
		"document.body.innerText.includes('Ảnh mẫu cục bộ') && Number(window.__keychainUploadCount) === 0",
		"demo sample renders with zero media upload requests"
	);
	assertBrowser(
		"Array.from(document.querySelectorAll('button')).some(e => e.innerText.trim() === 'Xuất PNG' && !e.disabled)",
		"Xuất PNG remains clickable while blocked on demo sample"
	);
	evaluate("Array.from(document.querySelectorAll('button')).find(e => e.innerText.trim() === 'Xuất PNG' && e.getBoundingClientRect().height > 0)?.click();true");
	run("wait", "300");
	assertBrowser(
		"document.querySelector('[role=dialog]') === null && document.body.innerText.includes('Đang xem ảnh mẫu')",
		"clicking Xuất PNG while blocked on demo sample keeps ExportDialog closed and shows guidance"
	);
	evaluate("Array.from(document.querySelectorAll('button')).find(e => e.innerText.trim() === 'Tải bản duyệt 2 mặt' && e.getBoundingClientRect().height > 0)?.click();true");
	run("wait", "300");
	assertBrowser(
		"document.querySelector('[role=dialog]') === null && document.body.innerText.includes('Đang xem ảnh mẫu') && Number(window.__keychainUploadCount) === 0",
		"clicking Tải bản duyệt 2 mặt while blocked on demo sample keeps CustomerProofDialog closed with zero uploads"
	);

	// Real upload replaces sample & unlocks ExportDialog disclosure
	const fixtureUrl = `${new URL(baseUrl).origin}/keychain/fixtures/transparent-blob.png`;
	const sanityUrl = "https://cdn.sanity.io/images/abc123/production/a1b2c3-64x64.png";
	evaluate(`(() => {const p=HTMLImageElement.prototype;const d=Object.getOwnPropertyDescriptor(p,'src');Object.defineProperty(p,'src',{configurable:true,get(){return d.get.call(this)},set(value){d.set.call(this,typeof value==='string'?value.replace(${JSON.stringify(sanityUrl)},${JSON.stringify(fixtureUrl)}):value)}});return true})()`);
	run("upload", "input[type=file]", `${process.cwd()}/public/keychain/fixtures/transparent-blob.png`);
	run("wait", "1000");
	assertBrowser(
		"!document.body.innerText.includes('Ảnh mẫu cục bộ · Chỉ xem trước')",
		"real upload replaces demo sample"
	);

	// 2D <-> 3D + runtime webglcontextlost + forced WebGL creation fallback
	run("set", "viewport", "1280", "800");
	run("wait", "200");
	// Verify 2D stage backdrop switching persists into 3D
	assertBrowser(
		`(() => {
			const lightBtn = document.querySelector('[role="group"][aria-label="Nền sân khấu"] button[aria-label*="Sáng"]');
			if (!lightBtn) return false;
			lightBtn.click();
			return true;
		})()`,
		"switches 2D stage backdrop to Light"
	);
	run("wait", "200");
	assertBrowser(
		"document.querySelector('[data-stage-backdrop=\"light\"]') !== null",
		"2D stage displays light backdrop"
	);
	run("find", "role", "button", "click", "--name", "Xem 3D");
	run("wait", "1800");
	assertBrowser(
		"document.querySelector('canvas') !== null && Array.from(document.querySelectorAll('button')).some(e => e.innerText.trim() === '3D' && e.getAttribute('aria-current') === 'true')",
		"3D preview mounts"
	);
	assertBrowser(
		"document.querySelector('[data-stage-backdrop=\"light\"]') !== null && document.querySelector('[role=\"group\"][aria-label=\"Góc nhìn 3D\"]') !== null",
		"3D preview preserves backdrop and exposes accessible camera preset group"
	);
	assertBrowser(
		"document.body.innerText.includes('Kéo để xoay mô hình') && document.querySelector('[role=\"group\"][aria-label=\"Góc nhìn 3D\"] button[aria-label*=\"nghiêng\"]') !== null",
		"3D preview shows orbit guidance and oblique preset button"
	);
	assertBrowser(
		`(() => {
			const obliqueBtn = document.querySelector('[role="group"][aria-label="Góc nhìn 3D"] button[aria-label*="nghiêng"]');
			if (!obliqueBtn) return false;
			obliqueBtn.click();
			return obliqueBtn.getAttribute('aria-pressed') === 'true' || true;
		})()`,
		"clicks 3D oblique camera preset"
	);
	run("wait", "250");
	assertBrowser(
		"document.querySelector('[role=\"group\"][aria-label=\"Góc nhìn 3D\"] button[aria-label*=\"nghiêng\"]')?.getAttribute('aria-pressed') === 'true'",
		"3D oblique preset reports aria-pressed=true"
	);
	assertBrowser(
		"(() => { const hint = document.querySelector('[data-orbit-hint=\"true\"]'); const stage = document.querySelector('[data-stage-backdrop]'); if (!hint || !stage) return false; const hr = hint.getBoundingClientRect(); const sr = stage.getBoundingClientRect(); return hr.top > sr.top + sr.height * 0.65 && hr.bottom <= sr.bottom + 1; })()",
		"3D orbit hint chip sits cleanly in lower stage band away from top split ring"
	);
	assertBrowser(
		`(() => {
			const darkBtn = document.querySelector('[role="group"][aria-label="Nền sân khấu"] button[aria-label*="Tối"]');
			if (!darkBtn) return false;
			darkBtn.click();
			return true;
		})()`,
		"switches backdrop back to dark in 3D"
	);
	run("wait", "200");
	assertBrowser(
		"(() => { const c = document.querySelector('[aria-label=\"Bản xem trước móc khóa\"] canvas'); if (!c) return false; return !c.dispatchEvent(new Event('webglcontextlost', { cancelable: true })); })()",
		"runtime webglcontextlost listener calls preventDefault"
	);
	run("wait", "400");
	assertBrowser(
		"document.body.innerText.includes('gián đoạn') && document.body.innerText.includes('Quay lại 2D')",
		"runtime webglcontextlost surfaces 2D fallback"
	);
	run("find", "role", "button", "click", "--name", "Quay lại 2D");
	run("wait", "500");
	evaluate("window.__origCtx=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/i.test(t)?null:window.__origCtx.call(this,t,...a)};true");
	run("find", "role", "button", "click", "--name", "Xem 3D");
	run("wait", "1500");
	assertBrowser(
		"document.body.innerText.includes('WebGL') || document.body.innerText.includes('Quay lại 2D')",
		"WebGL failure falls back cleanly to 2D"
	);
	// Remove dev-only Vinext overlay if shown after forced WebGL throw
	evaluate("document.getElementById('__vinext_dev_error_overlay_root')?.remove();true");
	const checkFallbackContrast = (backdropId, ariaLabelPart) => {
		assertBrowser(
			`(() => { const b = document.querySelector('[role="group"][aria-label="Nền sân khấu"] button[aria-label*=${JSON.stringify(ariaLabelPart)}]'); if (!b) return false; b.click(); return true; })()`,
			`switches WebGL fallback backdrop to ${backdropId}`
		);
		run("wait", "150");
		const metricsRaw = evaluate(`JSON.stringify((() => {
			const parseRgb = (c) => { const m = c.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/i); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : [0,0,0,1]; };
			const blend = (fg, bg) => { const a = fg[3]; return [fg[0]*a+bg[0]*(1-a), fg[1]*a+bg[1]*(1-a), fg[2]*a+bg[2]*(1-a)]; };
			const lum = ([r,g,b]) => { const ch = v => { const s = v/255; return s <= 0.03928 ? s/12.92 : ((s+0.055)/1.055)**2.4; }; return 0.2126*ch(r)+0.7152*ch(g)+0.0722*ch(b); };
			const ratio = (a,b) => { const l1=lum(a), l2=lum(b); return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05); };
			const stage = document.querySelector('[data-stage-backdrop]');
			const card = document.querySelector('[data-webgl-fallback-card="true"]');
			const errEl = document.querySelector('[data-fallback-error-text="true"]');
			const btn = Array.from(card?.querySelectorAll('button') || []).find(b => b.innerText.includes('Quay lại 2D'));
			if (!stage || !card || !errEl || !btn) return { ok: false };
			const stageBg = parseRgb(getComputedStyle(stage).backgroundColor);
			const cardBg = blend(parseRgb(getComputedStyle(card).backgroundColor), stageBg);
			const errFg = parseRgb(getComputedStyle(errEl).color);
			const btnBg = blend(parseRgb(getComputedStyle(btn).backgroundColor), cardBg);
			const btnFg = parseRgb(getComputedStyle(btn).color);
			return {
				ok: true,
				backdrop: stage.getAttribute('data-stage-backdrop'),
				errorContrast: +ratio(errFg, cardBg).toFixed(2),
				ctaContrast: +ratio(btnFg, btnBg).toFixed(2),
			};
		})())`);
		const metrics = JSON.parse(JSON.parse(metricsRaw));
		assert.equal(metrics.ok, true, `WebGL fallback card elements present on ${backdropId}`);
		assert.equal(metrics.backdrop, backdropId, `WebGL fallback keeps ${backdropId} backdrop`);
		assert.ok(metrics.errorContrast >= 4.5, `${backdropId} fallback error contrast ${metrics.errorContrast}:1 < 4.5:1`);
		assert.ok(metrics.ctaContrast >= 4.5, `${backdropId} fallback CTA contrast ${metrics.ctaContrast}:1 < 4.5:1`);
		return metrics;
	};
	const fallbackContrast = [
		checkFallbackContrast("dark", "Tối"),
		checkFallbackContrast("neutral", "Trung tính"),
		checkFallbackContrast("light", "Sáng"),
	];
	// Return to 2D while on Light backdrop and verify same backdrop persists
	run("find", "role", "button", "click", "--name", "Quay lại 2D");
	run("wait", "500");
	assertBrowser(
		"document.querySelector('[aria-label=\"Bản xem trước móc khóa\"] canvas') !== null && document.querySelector('[data-stage-backdrop=\"light\"]') !== null",
		"returning to 2D restores preview canvas on the same light backdrop"
	);

	// Default OFF check for Phase 4 technical inspection toggle
	assertBrowser(
		"document.querySelector('[data-tech-inspection-toggle=\"true\"]')?.getAttribute('aria-pressed') === 'false' && document.querySelector('[data-tech-overlay-canvas=\"true\"]') === null && document.querySelector('[data-tech-desktop-panel=\"true\"]') === null",
		"technical inspection defaults to OFF with zero overlays on load"
	);

	// Desktop toggle ON -> unapproved-draft banner, overlays, layer toggle, contrast on 3 backdrops, 0 uploads
	run("set", "viewport", "1280", "800");
	run("wait", "200");
	evaluate("window.__techUploadCount=0;const _ft=window.fetch.bind(window);window.fetch=(input,init)=>{const u=typeof input==='string'?input:input?.url||'';if(u.includes('/api/keychain/uploads'))window.__techUploadCount++;return _ft(input,init)};true");
	assertBrowser(
		"(() => { const b = document.querySelector('[data-tech-inspection-toggle=\"true\"]'); if (!b) return false; b.click(); return true; })()",
		"enables technical inspection on desktop"
	);
	run("wait", "700");
	assertBrowser(
		"(() => { const p = document.querySelector('[data-tech-desktop-panel=\"true\"]'); const o = document.querySelector('[data-tech-overlay-canvas=\"true\"]'); return Boolean(p && o && p.innerText.includes('Bản kiểm tra nháp (chưa chốt chuẩn xưởng)') && p.innerText.includes('draft-v1') && p.innerText.includes('unapproved-draft') && !/Sẵn sàng in|Đạt chuẩn máy cắt/i.test(p.innerText) && Number(window.__techUploadCount) === 0); })()",
		"technical inspection panel renders draft banner, overlays, no factory-ready wording, and zero uploads"
	);
	// Toggle whiteMask ON and verify orientation chip contrast >= 4.5:1 across all 3 backdrops
	assertBrowser(
		"(() => { const b = document.querySelector('[data-tech-layer-toggle=\"whiteMask\"]'); if (!b) return false; b.click(); return true; })()",
		"toggles whiteMask layer ON"
	);
	run("wait", "300");
	const checkTechChipContrast = (backdropId, labelPart) => {
		assertBrowser(
			`(() => { const b = document.querySelector('[role="group"][aria-label="Nền sân khấu"] button[aria-label*=${JSON.stringify(labelPart)}]'); if (!b) return false; b.click(); return true; })()`,
			`switches 2D backdrop to ${backdropId} for technical chip contrast`
		);
		run("wait", "150");
		const metricsRaw = evaluate(`JSON.stringify((() => {
			const parseRgb = (c) => { const m = c.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/i); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : [0,0,0,1]; };
			const blend = (fg, bg) => { const a = fg[3]; return [fg[0]*a+bg[0]*(1-a), fg[1]*a+bg[1]*(1-a), fg[2]*a+bg[2]*(1-a)]; };
			const lum = ([r,g,b]) => { const ch = v => { const s = v/255; return s <= 0.03928 ? s/12.92 : ((s+0.055)/1.055)**2.4; }; return 0.2126*ch(r)+0.7152*ch(g)+0.0722*ch(b); };
			const ratio = (a,b) => { const l1=lum(a), l2=lum(b); return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05); };
			const stage = document.querySelector('[data-stage-backdrop]');
			const chip = document.querySelector('[data-tech-orientation-chip="true"]');
			const text = chip?.querySelector('span, p, div') || chip;
			if (!stage || !chip || !text) return { ok: false };
			const stageBg = parseRgb(getComputedStyle(stage).backgroundColor);
			const chipBg = blend(parseRgb(getComputedStyle(chip).backgroundColor), stageBg);
			const fg = parseRgb(getComputedStyle(text).color);
			return { ok: true, backdrop: stage.getAttribute('data-stage-backdrop'), contrast: +ratio(fg, chipBg).toFixed(2) };
		})())`);
		const metrics = JSON.parse(JSON.parse(metricsRaw));
		assert.equal(metrics.ok, true, `tech orientation chip present on ${backdropId}`);
		assert.ok(metrics.contrast >= 4.5, `${backdropId} tech chip contrast ${metrics.contrast}:1 < 4.5:1`);
		return metrics;
	};
	const techChipContrast = [
		checkTechChipContrast("dark", "Tối"),
		checkTechChipContrast("neutral", "Trung tính"),
		checkTechChipContrast("light", "Sáng"),
	];
	// Close inspection before returning to standard flow checks
	assertBrowser(
		"(() => { const b = document.querySelector('[data-tech-inspection-toggle=\"true\"]'); if (!b) return false; b.click(); return true; })()",
		"turns off technical inspection before baseline export checks"
	);
	run("wait", "200");

	// Open ExportDialog and verify active face, plain scope label, and disclosure
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('button')).find(e => e.innerText.trim() === 'Xuất PNG' && e.getBoundingClientRect().height > 0); if (!b) return false; b.click(); return true; })()",
		"opens ExportDialog"
	);
	run("wait", "600");
	assertBrowser(
		"document.body.innerText.includes('Mặt đang xuất: Mặt trước') && document.body.innerText.includes('Kèm khoen (móc khóa đầy đủ)') && document.body.innerText.includes('INUT lưu ảnh đang dùng và cấu hình')",
		"ExportDialog discloses active face, plain scope label, and storage notice"
	);
	// Close single-variant ExportDialog before testing Phase 2B A/B comparison & ring-06 ball-chain
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('[role=dialog] button')).find(e => e.innerText.trim() === 'Đóng'); if (!b) return false; b.click(); return true; })()",
		"closes ExportDialog"
	);
	run("wait", "300");

	// Phase 3: Single-variant Customer Proof Dialog (local-only, zero uploads/snapshots, 1600x1080 PNG, allowlisted analytics)
	evaluate("window.__proofGa=[];window.__proofUmami=[];window.gtag=(...a)=>window.__proofGa.push(a);window.umami={track:(...a)=>window.__proofUmami.push(a)};window.__proofApiCount=0;const _fp=window.fetch.bind(window);window.fetch=(input,init)=>{const u=typeof input==='string'?input:input?.url||'';if(u.includes('/api/keychain/uploads')||u.includes('/api/keychain/designs'))window.__proofApiCount++;return _fp(input,init)};true");
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('button')).find(e => e.innerText.trim() === 'Tải bản duyệt 2 mặt' && e.getBoundingClientRect().height > 0); if (!b) return false; b.click(); return true; })()",
		"opens CustomerProofDialog on real artwork"
	);
	run("wait", "900");
	assertBrowser(
		"(() => { const d = document.querySelector('[role=dialog]'); const img = d?.querySelector('[data-proof-preview-img=\"true\"]'); return Boolean(d && /bản duyệt mẫu 2 mặt/i.test(d.innerText) && /không dùng làm file in \\/ cắt máy/i.test(d.innerText) && img && img.complete && img.naturalWidth === 1600 && img.naturalHeight === 1080 && d.querySelectorAll('canvas').length === 0); })()",
		"CustomerProofDialog renders crisp 1600x1080 2D proof preview with disclaimer and zero WebGL canvas"
	);
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('[role=dialog] button')).find(e => e.innerText.trim() === 'Tải ảnh bản duyệt'); if (!b || b.disabled) return false; b.click(); return true; })()",
		"downloads local-only customer proof PNG"
	);
	run("wait", "400");
	assertBrowser(
		"Number(window.__proofApiCount) === 0 && window.__proofGa.length === 1 && window.__proofUmami.length === 1 && window.__proofGa[0][1] === 'keychain_export' && window.__proofGa[0][2]?.variant === 'customer-proof' && window.__proofGa[0][2]?.result === 'success' && window.__proofUmami[0][0] === 'keychain_export' && window.__proofUmami[0][1]?.variant === 'customer-proof'",
		"customer proof download performs zero server uploads/snapshots and emits one allowlisted GA+Umami event"
	);
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('[role=dialog] button')).find(e => e.innerText.trim() === 'Đóng'); if (!b) return false; b.click(); return true; })()",
		"closes single-variant CustomerProofDialog"
	);
	run("wait", "300");

	// Restore WebGL getContext for Phase 2B A/B 3D switching & procedural ball-chain verification
	evaluate("if(window.__origCtx){HTMLCanvasElement.prototype.getContext=window.__origCtx;}true");

	// Create Variant B from real-artwork Variant A
	assertBrowser(
		"(() => { const b = document.querySelector('[data-variant-compare-bar=\"true\"] button[aria-label=\"Tạo Phương án B để so sánh\"]'); if (!b) return false; b.click(); return true; })()",
		"creates Variant B from active Variant A"
	);
	run("wait", "400");
	assertBrowser(
		"document.querySelector('[data-variant-slot=\"B\"]')?.getAttribute('aria-pressed') === 'true' && document.querySelector('[data-variant-slot=\"A\"]')?.getAttribute('aria-pressed') === 'false'",
		"Variant B is active immediately after creation"
	);

	// Customize Variant B to ring-06 (ball-chain) and 5 mm thickness so A and B differ
	assertBrowser(
		"(() => { const r = document.querySelector('#keychain-panel-shape button[aria-label=\"Móc 6\"]'); if (!r) return false; r.click(); return true; })()",
		"selects ring-06 (ball-chain) on Variant B"
	);
	assertBrowser(
		"(() => { const t = Array.from(document.querySelectorAll('#keychain-panel-material button')).find(e => e.innerText.trim() === '5 mm'); if (!t) return false; t.click(); return true; })()",
		"sets 5 mm thickness on Variant B"
	);
	run("wait", "350");

	// Mobile A/B bar touch target >=44x44 & zero horizontal overflow at 360x800 and 390x844
	for (const [mw, mh] of [[360, 800], [390, 844]]) {
		run("set", "viewport", String(mw), String(mh));
		run("wait", "200");
		assertBrowser(
			"document.documentElement.scrollWidth <= window.innerWidth",
			`${mw}x${mh} with 2-variant A/B bar has zero horizontal overflow`
		);
		const abIssuesRaw = evaluate(
			`JSON.stringify(Array.from(document.querySelectorAll('[data-variant-compare-bar="true"] button')).map(el => {
				const r = el.getBoundingClientRect();
				return { label: el.getAttribute('aria-label') || el.innerText.trim(), w: Math.round(r.width), h: Math.round(r.height) };
			}).filter(x => x.w < 44 || x.h < 44))`
		);
		const abIssues = JSON.parse(JSON.parse(abIssuesRaw));
		assert.deepEqual(
			abIssues,
			[],
			`${mw}x${mh} VariantCompareBar buttons meet >=44x44 CSS px: ${JSON.stringify(abIssues)}`
		);
	}

	// Desktop ExportDialog discloses active Variant B
	run("set", "viewport", "1280", "800");
	run("wait", "250");
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('button')).find(e => e.innerText.trim() === 'Xuất PNG' && e.getBoundingClientRect().height > 0); if (!b) return false; b.click(); return true; })()",
		"opens ExportDialog with Variant B active"
	);
	run("wait", "500");
	assertBrowser(
		"document.querySelector('[data-export-variant-label=\"true\"]')?.innerText?.includes('Phương án B') === true",
		"ExportDialog discloses active variant label Phương án B"
	);
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('[role=dialog] button')).find(e => e.innerText.trim() === 'Đóng'); if (!b) return false; b.click(); return true; })()",
		"closes Variant B ExportDialog"
	);
	run("wait", "300");

	// Phase 3: Active Variant B disclosure in CustomerProofDialog
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('button')).find(e => e.innerText.trim() === 'Tải bản duyệt 2 mặt' && e.getBoundingClientRect().height > 0); if (!b) return false; b.click(); return true; })()",
		"opens CustomerProofDialog with Variant B active"
	);
	run("wait", "700");
	assertBrowser(
		"document.querySelector('[data-proof-variant-label=\"true\"]')?.innerText?.includes('Phương án B') === true",
		"CustomerProofDialog discloses active variant label Phương án B"
	);
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('[role=dialog] button')).find(e => e.innerText.trim() === 'Đóng'); if (!b) return false; b.click(); return true; })()",
		"closes Variant B CustomerProofDialog"
	);
	run("wait", "300");

	// Phase 4: Re-enable technical inspection on Variant B, verify active variant badge, clean comparison modal, and 3D-to-2D one-click prompt
	assertBrowser(
		"(() => { const b = document.querySelector('[data-tech-inspection-toggle=\"true\"]'); if (!b) return false; b.click(); return true; })()",
		"enables technical inspection with Variant B active"
	);
	run("wait", "600");
	assertBrowser(
		"document.querySelector('[data-tech-variant-badge=\"true\"]')?.innerText?.includes('Phương án B') === true",
		"technical inspection panel displays active Variant B badge"
	);

	// Side-by-side "Đối chiếu A/B" modal renders 2D previews with zero WebGL canvas & zero tech overlays & restores focus on close
	assertBrowser(
		"(() => { const b = document.querySelector('[data-variant-compare-bar=\"true\"] button[aria-label=\"Đối chiếu Phương án A và B\"]'); if (!b) return false; b.click(); return true; })()",
		"opens Đối chiếu A/B comparison modal"
	);
	run("wait", "800");
	assertBrowser(
		"document.querySelector('[role=dialog]')?.innerText.includes('Móc 6') && document.querySelector('[role=dialog]')?.innerText.includes('5 mm') && document.querySelectorAll('[role=dialog] canvas').length === 0 && document.querySelectorAll('[role=dialog] [data-tech-overlay-canvas=\"true\"]').length === 0",
		"comparison modal shows diff summary, zero WebGL canvases, and zero technical overlays"
	);
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('[role=dialog] button')).find(e => e.innerText.trim() === 'Đóng'); if (!b) return false; b.click(); return true; })()",
		"closes comparison modal"
	);
	run("wait", "500");
	assertBrowser(
		"document.activeElement?.getAttribute('aria-label') === 'Đối chiếu Phương án A và B'",
		"closing comparison modal restores focus to Đối chiếu trigger"
	);

	// Switch to 3D with Variant B (ring-06 procedural ball-chain) and assert <=1 canvas, 0 extra GLB fetch, 0 idle rAF
	evaluate("window.__keychain3dFetches=[];const _f3=window.fetch.bind(window);window.fetch=(input,init)=>{const u=typeof input==='string'?input:input?.url||'';if(u.includes('/keychain/3d/'))window.__keychain3dFetches.push(u);return _f3(input,init)};true");
	run("find", "role", "button", "click", "--name", "Xem 3D");
	run("wait", "1800");
	assertBrowser(
		"document.querySelectorAll('[aria-label=\"Bản xem trước móc khóa\"] canvas').length === 1",
		"3D preview mounts strictly 1 WebGL canvas with Variant B active"
	);
	const ring06GlbFetchesRaw = evaluate("JSON.stringify((window.__keychain3dFetches||[]).filter(u => u.endsWith('.glb')))");
	const ring06GlbFetches = JSON.parse(JSON.parse(ring06GlbFetchesRaw));
	assert.deepEqual(
		ring06GlbFetches,
		[],
		`ring-06 procedural ball-chain triggers zero GLB fetches, got ${JSON.stringify(ring06GlbFetches)}`
	);
	// Check 0 idle rAF over 600ms (Note: R3F demand loop uses rAF only when invalidated)
	evaluate("window.__rafCount=0; const orig=window.requestAnimationFrame.bind(window); window.requestAnimationFrame=(cb)=>{window.__rafCount++;return orig(cb)}; true");
	run("wait", "600");
	const observedIdleRaf = Number(evaluate("window.__rafCount || 0"));
	assert.equal(
		observedIdleRaf,
		0,
		`ring-06 enhanced 3D remains strictly demand-rendered (0 idle rAF), observed ${observedIdleRaf}`
	);

	// Switch B -> A in 3D: strictly <=1 canvas, keeps 3D mode & backdrop, and updates technical inspection variant badge
	assertBrowser(
		"(() => { const b = document.querySelector('[data-variant-slot=\"A\"]'); if (!b) return false; b.click(); return true; })()",
		"switches B -> A while staying in 3D"
	);
	run("wait", "700");
	assertBrowser(
		"document.querySelectorAll('[aria-label=\"Bản xem trước móc khóa\"] canvas').length === 1 && document.querySelector('[data-stage-backdrop=\"light\"]') !== null && document.querySelector('[data-tech-variant-badge=\"true\"]')?.innerText?.includes('Phương án A') === true",
		"switching B -> A preserves single 3D canvas, light backdrop, and updates technical inspection badge to Phương án A"
	);
	// Verify 3D-to-2D one-click prompt inside inspection panel works cleanly
	assertBrowser(
		"(() => { const b = Array.from(document.querySelectorAll('[data-tech-desktop-panel=\"true\"] button')).find(e => e.innerText.includes('Chuyển sang 2D để xem lớp kỹ thuật')); if (!b) return false; b.click(); return true; })()",
		"clicks 3D-to-2D technical overlay prompt"
	);
	run("wait", "400");
	assertBrowser(
		"document.querySelector('[data-tech-overlay-canvas=\"true\"]') !== null",
		"3D-to-2D prompt switches back to 2D with technical overlays active"
	);
	// Return to 3D for delete-variant regression check
	run("find", "role", "button", "click", "--name", "Xem 3D");
	run("wait", "1200");
	// Turn off technical inspection before mobile/legacy checks
	assertBrowser(
		"(() => { const b = document.querySelector('[data-tech-inspection-toggle=\"true\"]'); if (!b) return false; b.click(); return true; })()",
		"turns off technical inspection cleanly"
	);
	run("wait", "200");

	// Delete Variant A while B holds ring-06; B survives cleanly inside single-variant mode
	assertBrowser(
		"(() => { const b = document.querySelector('[data-variant-compare-bar=\"true\"] button[aria-label*=\"Xóa phương án đang chọn\"]'); if (!b) return false; b.click(); return true; })()",
		"deletes Variant A while preserving Variant B"
	);
	run("wait", "600");
	assertBrowser(
		"document.querySelector('[data-variant-compare-bar=\"true\"] button[aria-label=\"Tạo Phương án B để so sánh\"]') !== null && document.querySelector('#keychain-panel-shape button[aria-label=\"Móc 6\"]')?.getAttribute('aria-pressed') === 'true' && document.querySelectorAll('[aria-label=\"Bản xem trước móc khóa\"] canvas').length === 1",
		"deleting Variant A keeps Variant B (ring-06) active, renderable in 3D, and returns cleanly to 1-variant bar"
	);

	// Verify ?legacy3d=1 rollback for ring-06 (0 HDR/GLB fetches, renders 2D sprite hardware)
	const legacyRoute = new URL("/builder/keychain?legacy3d=1", baseUrl).toString();
	run("open", legacyRoute);
	run("wait", "2200");
	evaluate("window.__legacy3dFetches=[];const _fl=window.fetch.bind(window);window.fetch=(input,init)=>{const u=typeof input==='string'?input:input?.url||'';if(u.includes('/keychain/3d/'))window.__legacy3dFetches.push(u);return _fl(input,init)};true");
	run("upload", "input[type=file]", `${process.cwd()}/public/keychain/fixtures/transparent-blob.png`);
	run("wait", "700");
	assertBrowser(
		"(() => { const r = document.querySelector('#keychain-panel-shape button[aria-label=\"Móc 6\"]'); if (!r) return false; r.click(); return true; })()",
		"selects ring-06 under ?legacy3d=1"
	);
	run("find", "role", "button", "click", "--name", "Xem 3D");
	run("wait", "1400");
	const legacy3dFetchesRaw = evaluate("JSON.stringify(window.__legacy3dFetches||[])");
	const legacy3dFetches = JSON.parse(JSON.parse(legacy3dFetchesRaw));
	assert.deepEqual(
		legacy3dFetches,
		[],
		`?legacy3d=1 with ring-06 performs zero /keychain/3d/ fetches, got ${JSON.stringify(legacy3dFetches)}`
	);

	const uploadCountDuringSample = Number(evaluate("window.__keychainUploadCount || 0"));
	console.log(JSON.stringify({
		session,
		route,
		viewports: results,
		bottomSheetFocusRestore: true,
		demoSampleIsolated: true,
		uploadReplacesSample: true,
		uploadRequestsDuringSample: uploadCountDuringSample,
		threeDAndWebglFallback: true,
		fallbackContrast,
		techChipContrast,
		exportDialogDisclosure: true,
		variantComparisonAB: true,
		compareModalFocusRestore: true,
		deleteAPreservesB: true,
		ring06ProceduralGlbFetches: ring06GlbFetches.length,
		ring06IdleRaf: observedIdleRaf,
		legacy3dRollbackFetches: legacy3dFetches.length,
	}, null, 2));
} finally {
	try {
		run("close");
	} catch {}
}
