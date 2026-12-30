import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(STUDIO_ROOT, "assets/v3");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Exact shared symmetric running-bib silhouette: 1640 x 1140 centered on 2000 x 1500 transparent canvas
const W = 2000;
const H = 1500;

function wrapHtml(svgInner) {
	return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@800;900&family=Be+Vietnam+Pro:wght@700;800;900&display=swap" rel="stylesheet" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; background: transparent; overflow: hidden; }
  svg { display: block; width: ${W}px; height: ${H}px; }
</style>
</head>
<body>
<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
${svgInner}
</svg>
</body>
</html>`;
}

// Base symmetric cream-paper running bib card (identical outer silhouette on ALL artworks!)
function bibShell({ borderColor = "#F47A28", bgColor = "#FAF4E8", accentColor = "#14151B" }) {
	return `
  <!-- Outer Bib Shape (1640x1140 centered at 1000,770 -> symmetric!) -->
  <rect x="180" y="200" width="1640" height="1140" rx="92" fill="${bgColor}" />
  <!-- Subtle paper grain/frame border -->
  <rect x="212" y="232" width="1576" height="1076" rx="70" fill="none" stroke="${borderColor}" stroke-width="26" />
  <!-- Corner bib pin marks -->
  <circle cx="292" cy="312" r="22" fill="${accentColor}" opacity="0.14" />
  <circle cx="292" cy="312" r="10" fill="${accentColor}" opacity="0.35" />
  <circle cx="1708" cy="312" r="22" fill="${accentColor}" opacity="0.14" />
  <circle cx="1708" cy="312" r="10" fill="${accentColor}" opacity="0.35" />
  <circle cx="292" cy="1228" r="22" fill="${accentColor}" opacity="0.14" />
  <circle cx="292" cy="1228" r="10" fill="${accentColor}" opacity="0.35" />
  <circle cx="1708" cy="1228" r="22" fill="${accentColor}" opacity="0.14" />
  <circle cx="1708" cy="1228" r="10" fill="${accentColor}" opacity="0.35" />
`;
}

// 1. FRONT A: 5K FINISHER Racing Bib
const BIB_5K_FRONT = wrapHtml(`
  ${bibShell({ borderColor: "#F47A28", bgColor: "#FAF4E8", accentColor: "#14151B" })}

  <!-- Top racing header strip (clear of center lug at x=1000) -->
  <text x="360" y="328" font-family="'Be Vietnam Pro', sans-serif" font-weight="800" font-size="42" letter-spacing="5" fill="#14151B" opacity="0.72">INUT RUN</text>
  <text x="1640" y="328" text-anchor="end" font-family="'Be Vietnam Pro', sans-serif" font-weight="800" font-size="42" letter-spacing="4" fill="#F47A28">#0526</text>
  <line x1="286" y1="362" x2="1714" y2="362" stroke="#14151B" stroke-width="5" opacity="0.16" />

  <!-- Left speed-line cluster -->
  <g fill="#F47A28">
    <rect x="292" y="618" width="164" height="24" rx="12" />
    <rect x="336" y="676" width="120" height="24" rx="12" opacity="0.78" />
    <rect x="292" y="734" width="164" height="24" rx="12" />
    <rect x="364" y="792" width="92" height="24" rx="12" opacity="0.55" />
  </g>
  <!-- Right speed-line cluster (mirror symmetric!) -->
  <g fill="#F47A28">
    <rect x="1544" y="618" width="164" height="24" rx="12" />
    <rect x="1544" y="676" width="120" height="24" rx="12" opacity="0.78" />
    <rect x="1544" y="734" width="164" height="24" rx="12" />
    <rect x="1544" y="792" width="92" height="24" rx="12" opacity="0.55" />
  </g>

  <!-- Hero Condensed 5K Numeral -->
  <text x="1000" y="968" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="900" font-size="660" letter-spacing="-14" fill="#14151B">5K</text>

  <!-- FINISHER Pill Badge -->
  <rect x="650" y="1044" width="700" height="118" rx="59" fill="#14151B" />
  <text x="1000" y="1123" text-anchor="middle" font-family="'Be Vietnam Pro', sans-serif" font-weight="900" font-size="62" letter-spacing="18" fill="#FAF4E8">FINISHER</text>

  <!-- Subtle bottom green/orange check dots -->
  <circle cx="944" cy="1228" r="11" fill="#F47A28" />
  <circle cx="1000" cy="1228" r="11" fill="#6BB32E" />
  <circle cx="1056" cy="1228" r="11" fill="#14151B" />
`);

// 2. BACK B: VÌ TÔ MÌ NÀY (Original vector steaming Vietnamese noodle bowl matching V2 palette!)
const BIB_NOODLE_BACK = wrapHtml(`
  ${bibShell({ borderColor: "#F47A28", bgColor: "#FFF6E5", accentColor: "#14151B" })}

  <!-- Warm sunburst glow behind bowl -->
  <circle cx="1000" cy="835" r="340" fill="#FFE7B8" opacity="0.6" />

  <!-- Top Punchline Headline -->
  <text x="1000" y="425" text-anchor="middle" font-family="'Be Vietnam Pro', sans-serif" font-weight="900" font-size="112" letter-spacing="-1" fill="#14151B">VÌ TÔ MÌ NÀY</text>
  <rect x="740" y="454" width="520" height="14" rx="7" fill="#F47A28" />

  <!-- Hand-crafted Vietnamese Noodle Bowl Illustration -->
  <g transform="translate(1000, 880)">
    <!-- Soft shadow under bowl -->
    <ellipse cx="0" cy="252" rx="285" ry="34" fill="#14151B" opacity="0.12" />

    <!-- Chopsticks lifting noodles (dark forest green #1B4D2E matching V2) -->
    <g transform="rotate(-14)">
      <rect x="-320" y="-290" width="490" height="28" rx="14" fill="#1B4D2E" />
      <rect x="-295" y="-232" width="470" height="26" rx="13" fill="#235E3A" />
    </g>

    <!-- Lifted wavy golden noodles -->
    <g stroke="#F2A922" stroke-width="16" stroke-linecap="round" fill="none">
      <path d="M-125,-225 C-140,-145 -90,-105 -105,-20 C-115,40 -75,85 -85,120" />
      <path d="M-80,-232 C-95,-145 -45,-105 -60,-15 C-70,40 -30,85 -40,120" />
      <path d="M-35,-228 C-50,-140 0,-100 -15,-10 C-25,45 15,85 5,120" />
      <path d="M10,-215 C-5,-135 45,-95 30,-5 C20,45 55,85 45,120" />
    </g>
    <!-- Creamy noodle highlights -->
    <g stroke="#FFF1C2" stroke-width="10" stroke-linecap="round" fill="none">
      <path d="M-112,-220 C-127,-145 -77,-105 -92,-20 C-102,40 -62,85 -72,118" />
      <path d="M-67,-226 C-82,-145 -32,-105 -47,-15 C-57,40 -17,85 -27,118" />
      <path d="M-22,-222 C-37,-140 13,-100 -2,-10 C-12,45 28,85 18,118" />
    </g>

    <!-- Bowl interior (rich golden broth) -->
    <ellipse cx="0" cy="-22" rx="300" ry="94" fill="#1B4D2E" />
    <ellipse cx="0" cy="-16" rx="276" ry="76" fill="#F8C22E" />

    <!-- Savory toppings: red-orange meat/tomato slices, soft boiled egg, scallions -->
    <ellipse cx="140" cy="-22" rx="68" ry="42" fill="#FFFDF8" stroke="#1B4D2E" stroke-width="10" />
    <circle cx="146" cy="-22" r="24" fill="#F47A28" />
    <path d="M-185,-32 C-155,-76 -85,-72 -62,-28 C-92,4 -160,6 -185,-32 Z" fill="#E85A2A" stroke="#1B4D2E" stroke-width="10" />
    <circle cx="48" cy="-42" r="14" fill="#2E7D32" />
    <circle cx="82" cy="8" r="13" fill="#2E7D32" />
    <circle cx="-16" cy="14" r="12" fill="#2E7D32" />

    <!-- Re-overlay foreground lifted noodles over back rim -->
    <g stroke="#FCE8A6" stroke-width="14" stroke-linecap="round" fill="none">
      <path d="M-104,-210 C-118,-135 -70,-95 -84,-12 C-92,28 -74,48 -68,58" />
      <path d="M-58,-218 C-72,-135 -24,-95 -38,-8 C-46,32 -28,50 -22,60" />
      <path d="M-12,-212 C-26,-132 22,-92 8,-6 C0,34 18,50 24,60" />
    </g>

    <!-- Bowl exterior (vibrant leaf green #7CB832 with dark green ink stroke) -->
    <path d="M-304,-22 C-304,132 -185,222 -128,228 L128,228 C185,222 304,132 304,-22 C230,44 -230,44 -304,-22 Z" fill="#82BC34" stroke="#1B4D2E" stroke-width="18" stroke-linejoin="round" />
    <!-- Bowl foot -->
    <rect x="-132" y="218" width="264" height="36" rx="14" fill="#1B4D2E" />
    <!-- Ceramic highlight -->
    <path d="M-235,54 C-205,126 -140,174 -85,184" stroke="#B6E364" stroke-width="16" stroke-linecap="round" fill="none" opacity="0.7" />
  </g>
`);

// 3. FRIEND 2 BACK: VÌ LY CÀ PHÊ (Iced Vietnamese Cà Phê Sữa Đá)
const BIB_COFFEE_BACK = wrapHtml(`
  ${bibShell({ borderColor: "#C77D3B", bgColor: "#FBF3E8", accentColor: "#2C1A11" })}

  <circle cx="1000" cy="845" r="335" fill="#F2DEC6" opacity="0.65" />

  <text x="1000" y="425" text-anchor="middle" font-family="'Be Vietnam Pro', sans-serif" font-weight="900" font-size="112" letter-spacing="-1" fill="#2C1A11">VÌ LY CÀ PHÊ</text>
  <rect x="760" y="454" width="480" height="14" rx="7" fill="#C77D3B" />

  <!-- Vietnamese Cà Phê Sữa Đá Illustration -->
  <g transform="translate(1000, 865)">
    <ellipse cx="0" cy="272" rx="205" ry="28" fill="#2C1A11" opacity="0.14" />

    <!-- Green straw poking out -->
    <g transform="rotate(14)">
      <rect x="28" y="-335" width="32" height="390" rx="16" fill="#2F8F4E" stroke="#1E140E" stroke-width="12" />
    </g>

    <!-- Tall tapered cafe glass -->
    <path d="M-175,-205 L175,-205 L136,248 C134,264 118,274 96,274 L-96,274 C-118,274 -134,264 -136,248 Z" fill="#FFFBF5" stroke="#2C1A11" stroke-width="18" stroke-linejoin="round" />

    <!-- Rich espresso coffee top layer -->
    <path d="M-156,-145 L156,-145 L136,88 C65,112 -65,68 -136,96 Z" fill="#6B3A1E" />
    <!-- Swirled condensed milk layer -->
    <path d="M-138,76 C-55,52 55,108 138,74 L124,238 C122,252 108,258 92,258 L-92,258 C-108,258 -122,252 -124,238 Z" fill="#F2D2A9" />
    <!-- Caramel mid-swirl -->
    <path d="M-134,42 C-45,15 45,75 134,36 L130,96 C50,124 -50,74 -130,104 Z" fill="#A6612F" opacity="0.88" />

    <!-- Translucent chunky ice cubes -->
    <g fill="#FFFFFF" fill-opacity="0.72" stroke="#2C1A11" stroke-width="10" stroke-linejoin="round">
      <rect x="-118" y="-128" width="96" height="86" rx="16" transform="rotate(-10 -70 -85)" />
      <rect x="8" y="-116" width="102" height="88" rx="16" transform="rotate(12 59 -72)" />
      <rect x="-56" y="-26" width="92" height="82" rx="16" transform="rotate(6 -10 15)" />
    </g>

    <!-- Crisp glass specular sheen -->
    <line x1="-124" y1="-156" x2="-96" y2="215" stroke="#FFFFFF" stroke-width="16" stroke-linecap="round" opacity="0.65" />
    <!-- Top rim ellipse -->
    <ellipse cx="0" cy="-205" rx="175" ry="26" fill="#522B15" stroke="#2C1A11" stroke-width="16" />
  </g>
`);

// 4. FRIEND 3 BACK: VÌ Ổ BÁNH MÌ (Crispy Vietnamese Bánh Mì)
const BIB_BANHMI_BACK = wrapHtml(`
  ${bibShell({ borderColor: "#2E7D46", bgColor: "#FDF7EA", accentColor: "#1B2E1E" })}

  <circle cx="1000" cy="845" r="340" fill="#E4F0D9" opacity="0.7" />

  <text x="1000" y="425" text-anchor="middle" font-family="'Be Vietnam Pro', sans-serif" font-weight="900" font-size="112" letter-spacing="-1" fill="#1B2E1E">VÌ Ổ BÁNH MÌ</text>
  <rect x="760" y="454" width="480" height="14" rx="7" fill="#2E7D46" />

  <!-- Crispy Vietnamese Bánh Mì Illustration -->
  <g transform="translate(1000, 885) rotate(-8)">
    <ellipse cx="0" cy="195" rx="345" ry="38" fill="#1B2E1E" opacity="0.12" />

    <!-- Paper street-food wrapper around left half -->
    <path d="M-345,45 C-355,145 -255,185 -110,180 L-50,-115 L-285,-85 C-330,-60 -340,-5 -345,45 Z" fill="#FAF0DA" stroke="#1B2E1E" stroke-width="14" stroke-linejoin="round" />

    <!-- Golden crusty baguette body -->
    <path d="M-310,30 C-325,-125 -165,-195 25,-185 C215,-175 360,-95 355,35 C350,150 205,195 10,192 C-185,188 -295,145 -310,30 Z" fill="#E89D3C" stroke="#1B2E1E" stroke-width="18" stroke-linejoin="round" />
    <!-- Lighter golden top crust -->
    <path d="M-265,-25 C-240,-135 -105,-170 35,-162 C180,-154 295,-92 315,-15 C210,-52 -150,-56 -265,-25 Z" fill="#F6BA59" />

    <!-- Side opening packed with Vietnamese fillings -->
    <path d="M-235,28 C-95,-45 145,-48 310,18 C255,95 120,126 -40,120 C-155,116 -210,82 -235,28 Z" fill="#FFF2D6" stroke="#1B2E1E" stroke-width="12" />

    <!-- Cilantro & cucumber slices -->
    <g fill="#3A9648" stroke="#1B2E1E" stroke-width="10">
      <ellipse cx="-125" cy="18" rx="58" ry="28" transform="rotate(-14 -125 18)" />
      <ellipse cx="18" cy="6" rx="64" ry="30" transform="rotate(8 18 6)" />
      <ellipse cx="165" cy="18" rx="58" ry="28" transform="rotate(14 165 18)" />
    </g>
    <!-- Pickled carrot strips & savory ham/pate -->
    <g stroke="#F46624" stroke-width="16" stroke-linecap="round">
      <line x1="-160" y1="48" x2="-65" y2="26" />
      <line x1="-30" y1="46" x2="72" y2="28" />
      <line x1="95" y1="52" x2="195" y2="32" />
    </g>
    <!-- Red chili slices -->
    <circle cx="-48" cy="70" r="18" fill="#D9362A" stroke="#1B2E1E" stroke-width="8" />
    <circle cx="110" cy="66" r="18" fill="#D9362A" stroke="#1B2E1E" stroke-width="8" />

    <!-- Signature crispy baguette slash marks on top -->
    <g stroke="#B86B1D" stroke-width="14" stroke-linecap="round" fill="none">
      <path d="M-155,-118 C-120,-96 -90,-76 -62,-62" />
      <path d="M-10,-132 C25,-108 55,-86 84,-70" />
      <path d="M138,-116 C170,-92 198,-72 222,-54" />
    </g>

    <!-- Front paper wrapper cuff with INUT stamp -->
    <path d="M-338,10 L-122,-135 L-72,188 C-198,192 -315,148 -338,10 Z" fill="#F6E6C9" stroke="#1B2E1E" stroke-width="16" stroke-linejoin="round" />
    <line x1="-265" y1="12" x2="-155" y2="-45" stroke="#F47A28" stroke-width="14" stroke-linecap="round" />
    <line x1="-245" y1="62" x2="-142" y2="8" stroke="#2E7D46" stroke-width="12" stroke-linecap="round" />
  </g>
`);

async function run() {
	const browser = await chromium.launch({
		channel: "chrome",
		headless: true,
		args: ["--headless=new"],
	});
	const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });

	const items = [
		{ name: "bib-5k-front.png", html: BIB_5K_FRONT },
		{ name: "bib-noodle-back.png", html: BIB_NOODLE_BACK },
		{ name: "bib-coffee-back.png", html: BIB_COFFEE_BACK },
		{ name: "bib-banhmi-back.png", html: BIB_BANHMI_BACK },
	];

	try {
		for (const item of items) {
			await page.setContent(item.html, { waitUntil: "networkidle" });
			await page.evaluate(async () => {
				if (document.fonts) await document.fonts.ready;
			});
			const outPath = path.join(OUT_DIR, item.name);
			await page.screenshot({ path: outPath, omitBackground: true, type: "png" });
			console.log(`[V3-ART] Generated ${outPath}`);
		}
	} finally {
		await browser.close();
	}
}

run().catch((err) => {
	console.error("[V3-ART] Failed:", err);
	process.exit(1);
});
