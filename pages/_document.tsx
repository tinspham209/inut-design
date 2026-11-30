import { GlobalSchema, StaticSpeculationRules } from "@/components/scripts";
import { COLOR_CODE, createEmotionCache } from "@/utils";
import createEmotionServer from "@emotion/server/create-instance";
import Document, { Head, Html, Main, NextScript } from "next/document";
import Script from "next/script";
import { CREATIVA_TELEMETRY_BOOTSTRAP } from "@/utils/creativa/analytics";
import { getUmamiRuntimeConfig } from "@/utils/public-env";

export default class MyDocument extends Document {
	render() {
		const umami = getUmamiRuntimeConfig(
			process.env.NEXT_PUBLIC_ENABLE_UMAMI,
			process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID,
			process.env.NEXT_PUBLIC_UMAMI_HOST_URL,
		);

		return (
			<Html lang="vi">
				<Head>
					{/* PWA primary color */}
					<meta name="theme-color" content={COLOR_CODE.INK} />
					<link rel="icon" href="/static/favicon.ico" />
					<link rel="shortcut icon" href="/static/favicon.ico" type="image/x-icon" />
					<meta
						content="INUT Design, Inut skin, inutdesign, inutskin, skin laptop, inutsticker, inut sticker"
						name="keywords"
					/>

					<link rel="preconnect" href="https://fonts.googleapis.com" />
					<link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
					<link
						rel="preload"
						as="style"
						href="https://fonts.googleapis.com/icon?family=Material+Icons"
					/>
					<link
						href="https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,300;0,400;0,500;0,700;0,800;0,900;1,300;1,400;1,500;1,700&family=Roboto+Serif:ital,wght@0,400;0,500;0,700;1,400;1,500;1,700&display=swap"
						rel="stylesheet"
					/>
					<style
						data-fonts="critical-roboto"
						dangerouslySetInnerHTML={{
							__html: `
								@font-face{font-family:Roboto;font-style:normal;font-weight:800;font-display:swap;src:url(https://fonts.gstatic.com/s/roboto/v51/KFO7CnqEu92Fr1ME7kSn66aGLdTylUAMa3yUBA.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
								@font-face{font-family:Roboto;font-style:normal;font-weight:800;font-display:swap;src:url(https://fonts.gstatic.com/s/roboto/v51/KFO7CnqEu92Fr1ME7kSn66aGLdTylUAMa3OUBGEe.woff2) format("woff2");unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB}
								@font-face{font-family:Roboto;font-style:italic;font-weight:700;font-display:swap;src:url(https://fonts.gstatic.com/s/roboto/v51/KFO5CnqEu92Fr1Mu53ZEC9_Vu3r1gIhOszmkBnka.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
								@font-face{font-family:Roboto;font-style:italic;font-weight:700;font-display:swap;src:url(https://fonts.gstatic.com/s/roboto/v51/KFO5CnqEu92Fr1Mu53ZEC9_Vu3r1gIhOszmkCXkaWzU.woff2) format("woff2");unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB}
							`,
						}}
					/>
					<link
						id="material-icons-stylesheet"
						href="https://fonts.googleapis.com/icon?family=Material+Icons"
						rel="stylesheet"
						media="print"
					/>
					<script
						dangerouslySetInnerHTML={{
							__html: `window.addEventListener("load",function(){document.getElementById("material-icons-stylesheet")?.setAttribute("media","all");});`,
						}}
					/>
					<noscript>
						<link href="https://fonts.googleapis.com/icon?family=Material+Icons" rel="stylesheet" />
					</noscript>

					<meta httpEquiv="X-UA-Compatible" content="ie=edge" />
					<GlobalSchema />

					{/* Facebook Chat SDK now loaded dynamically via component (see facebook-plugin.tsx) */}

					{/* Google Analytics & GTM are now loaded via GoogleTagSchema component in body */}

					<Script
						id="creativa-telemetry-policy"
						strategy="beforeInteractive"
						dangerouslySetInnerHTML={{
							__html: `window.creativaGoogleId=${JSON.stringify(
								process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || ""
							)};window.creativaUmamiEnabled=${
								umami.configured
							};${CREATIVA_TELEMETRY_BOOTSTRAP}`,
						}}
					/>
					<meta name="emotion-insertion-point" content="" />
					{/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
					{(this.props as any).emotionStyleTags}

					{/* Speculation Rules for bfcache and prefetch/prerender */}
					<StaticSpeculationRules />
				</Head>
				<body>
					<Main />
					<NextScript />

					<Script id="tin-console-signature" strategy="afterInteractive">
						{`console.log(
					' _____ _        ______ _                     \\r\\n|_   _(_)       | ___ \\\\ |                    \\r\\n  | |  _ _ __   | |_\\/ \\/ |__   __ _ _ __ ___  \\r\\n  | | | | \\'_ \\\\  |  __\\/| \\'_ \\\\ \\/ _\` | \\'_ \` _ \\\\ \\r\\n  | | | | | | | | |   | | | | (_| | | | | | |\\r\\n  \\\\_\\/ |_|_| |_| \\\\_|   |_| |_|\\\\__,_|_| |_| |_|\\r\\n                                             \\r\\n                                             '
					);
					console.log(
						'Hello! I am Tin, a software engineer based in Danang, Vietnam.'
					);
					console.log('Visit my portfolio: https://tinspham.dev');
					console.log('Interesting in working with me? Contact me via my email: tinphamvan123@gmail.com');

						`}
					</Script>
				</body>
			</Html>
		);
	}
}

MyDocument.getInitialProps = async (ctx) => {
	const originalRenderPage = ctx.renderPage;

	const cache = createEmotionCache();
	const { extractCriticalToChunks } = createEmotionServer(cache);

	ctx.renderPage = () =>
		originalRenderPage({
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			enhanceApp: (App: any) =>
				function EnhanceApp(props) {
					return <App emotionCache={cache} {...props} />;
				},
		});

	const initialProps = await Document.getInitialProps(ctx);
	const emotionStyles = extractCriticalToChunks(initialProps.html);
	const emotionStyleTags = emotionStyles.styles.map((style) => (
		<style
			data-emotion={`${style.key} ${style.ids.join(" ")}`}
			key={style.key}
			// eslint-disable-next-line react/no-danger
			dangerouslySetInnerHTML={{ __html: style.css }}
		/>
	));

	return {
		...initialProps,
		emotionStyleTags,
	};
};
