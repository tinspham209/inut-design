import Cocoa
import CoreGraphics
import CoreText
import Foundation

// High-speed multi-threaded V5.2 1080x1920 30fps compositor
// Renders crisp Be Vietnam Pro typography + warm #FFF5E6 editorial framing around real live Builder footage frames.
// Usage: compose-v52 <config.json> <mode: full|nosub|clean> <outFramesDir>

struct SrtCue: Decodable {
    let index: Int
    let start: Double
    let end: Double
    let lines: [String]
}

struct TitleSegment: Decodable {
    let startFrame: Int
    let endFrame: Int
    let kind: String // "brand" | "demo"
    let line1: String
    let line2: String?
    let accentWord: String?
}

struct ComposeConfig: Decodable {
    let fps: Double
    let totalFrames: Int
    let openingEndFrame: Int   // exclusive (59)
    let closingStartFrame: Int // inclusive (746)
    let heroFramesDir: String  // 0000..0197 (closing 0..138, opening 139..197)
    let demoFramesDir: String  // 0000..0686 (demo frames for f = 59..745)
    let fontRegular: String
    let fontSemiBold: String
    let fontBold: String
    let fontExtraBold: String
    let fontBlack: String
    let titles: [TitleSegment]
    let srtCues: [SrtCue]
}

let args = CommandLine.arguments
guard args.count >= 4 else {
    fputs("Usage: compose-v52 <config.json> <full|nosub|clean> <outFramesDir>\n", stderr)
    exit(1)
}

let cfgData = try Data(contentsOf: URL(fileURLWithPath: args[1]))
let cfg = try JSONDecoder().decode(ComposeConfig.self, from: cfgData)
let mode = args[2]
let outDir = args[3]
try FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true)

let W: Int = 1080
let H: Int = 1920
let Wf = CGFloat(W)
let Hf = CGFloat(H)

// Brand Palette from V5.2 Handoff
let colorSpace = CGColorSpaceCreateDeviceRGB()
let CREAM_BG = CGColor(red: 1.0, green: 0.9608, blue: 0.9020, alpha: 1.0)      // #FFF5E6
let CHARCOAL = NSColor(calibratedRed: 0.0902, green: 0.0902, blue: 0.0902, alpha: 1.0) // #171717
let CHARCOAL_CG = CGColor(red: 0.0902, green: 0.0902, blue: 0.0902, alpha: 1.0)
let ORANGE = NSColor(calibratedRed: 0.9529, green: 0.4196, blue: 0.1294, alpha: 1.0)   // #F36B21
let ORANGE_CG = CGColor(red: 0.9529, green: 0.4196, blue: 0.1294, alpha: 1.0)
let CREAM_NS = NSColor(calibratedRed: 1.0, green: 0.9608, blue: 0.9020, alpha: 1.0)
let SUB_INK = NSColor(calibratedRed: 0.11, green: 0.11, blue: 0.11, alpha: 0.94)

func registerFont(_ path: String) -> CTFontDescriptor {
    let url = URL(fileURLWithPath: path) as CFURL
    let descs = CTFontManagerCreateFontDescriptorsFromURL(url) as! [CTFontDescriptor]
    return descs[0]
}

let descSemiBold = registerFont(cfg.fontSemiBold)
let descBold = registerFont(cfg.fontBold)
let descExtraBold = registerFont(cfg.fontExtraBold)
let descBlack = registerFont(cfg.fontBlack)

func makeFont(_ desc: CTFontDescriptor, _ size: CGFloat) -> CTFont {
    return CTFontCreateWithFontDescriptor(desc, size, nil)
}

func easeOutCubic(_ t: Double) -> Double {
    let c = max(0.0, min(1.0, t))
    return 1.0 - pow(1.0 - c, 3.0)
}

func loadCgImage(_ path: String) -> CGImage? {
    guard let dp = CGDataProvider(filename: path) else { return nil }
    return CGImage(pngDataProviderSource: dp, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
}

func drawAttributedCentered(
    _ astr: NSAttributedString,
    centerX: CGFloat,
    centerYTopDown: CGFloat,
    in ctx: CGContext,
    alpha: CGFloat = 1.0
) {
    let line = CTLineCreateWithAttributedString(astr)
    let bounds = CTLineGetBoundsWithOptions(line, .useOpticalBounds)
    let cy = Hf - centerYTopDown
    ctx.saveGState()
    ctx.setAlpha(alpha)
    ctx.textMatrix = .identity
    ctx.textPosition = CGPoint(x: centerX - bounds.midX, y: cy - bounds.midY)
    CTLineDraw(line, ctx)
    ctx.restoreGState()
}

func buildHighlightedLine(
    text: String,
    accentWord: String?,
    font: CTFont,
    baseColor: NSColor,
    accentColor: NSColor,
    kern: CGFloat = -0.8
) -> NSAttributedString {
    let attr = NSMutableAttributedString(
        string: text,
        attributes: [
            .font: font,
            .foregroundColor: baseColor,
            .kern: kern,
        ]
    )
    if let accent = accentWord, !accent.isEmpty {
        let ns = text as NSString
        let range = ns.range(of: accent)
        if range.location != NSNotFound {
            attr.addAttribute(.foregroundColor, value: accentColor, range: range)
        }
    }
    return attr
}

func drawRoundedImageCard(
    _ img: CGImage,
    rectTopDown: CGRect,
    radius: CGFloat,
    shadowBlur: CGFloat,
    shadowOffsetY: CGFloat,
    shadowAlpha: CGFloat,
    in ctx: CGContext
) {
    let cgRect = CGRect(
        x: rectTopDown.origin.x,
        y: Hf - rectTopDown.origin.y - rectTopDown.height,
        width: rectTopDown.width,
        height: rectTopDown.height
    )
    let roundedPath = CGPath(roundedRect: cgRect, cornerWidth: radius, cornerHeight: radius, transform: nil)

    // Soft warm studio drop shadow
    ctx.saveGState()
    ctx.setShadow(
        offset: CGSize(width: 0, height: -shadowOffsetY),
        blur: shadowBlur,
        color: CGColor(red: 0.12, green: 0.09, blue: 0.06, alpha: shadowAlpha)
    )
    ctx.setFillColor(CGColor(red: 0.08, green: 0.085, blue: 0.105, alpha: 1.0))
    ctx.addPath(roundedPath)
    ctx.fillPath()
    ctx.restoreGState()

    // Clipped high-res live Builder footage
    ctx.saveGState()
    ctx.addPath(roundedPath)
    ctx.clip()
    ctx.interpolationQuality = .high
    ctx.draw(img, in: cgRect)
    ctx.restoreGState()

    // Subtle crisp edge border
    ctx.saveGState()
    ctx.addPath(roundedPath)
    ctx.setStrokeColor(CGColor(red: 0.09, green: 0.09, blue: 0.09, alpha: 0.14))
    ctx.setLineWidth(2.0)
    ctx.strokePath()
    ctx.restoreGState()
}

func renderFrame(_ f: Int) {
    guard let ctx = CGContext(
        data: nil,
        width: W,
        height: H,
        bitsPerComponent: 8,
        bytesPerRow: W * 4,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return }

    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)
    ctx.setAllowsFontSmoothing(true)
    ctx.setShouldSmoothFonts(true)

    // 1. Warm Cream #FFF5E6 Studio Canvas
    ctx.setFillColor(CREAM_BG)
    ctx.fill(CGRect(x: 0, y: 0, width: Wf, height: Hf))

    let t = Double(f) / cfg.fps
    let isOpening = f < cfg.openingEndFrame
    let isClosing = f >= cfg.closingStartFrame

    // 2. Load & draw the exact real live Builder footage frame
    if isOpening {
        // Opening uses second part of hero seamless loop: frames 139..197
        let heroIdx = (cfg.totalFrames - cfg.closingStartFrame) + f // 139 + f (0..58 -> 139..197)
        let imgPath = String(format: "%@/h_%04d.png", cfg.heroFramesDir, heroIdx + 1)
        if let img = loadCgImage(imgPath) {
            let cardRect = mode == "clean"
                ? CGRect(x: 90, y: 490, width: 900, height: 830)
                : CGRect(x: 90, y: 322, width: 900, height: 830)
            drawRoundedImageCard(img, rectTopDown: cardRect, radius: 34, shadowBlur: 44, shadowOffsetY: 18, shadowAlpha: 0.17, in: ctx)
        }
    } else if isClosing {
        // Closing uses first part of hero seamless loop: frames 0..138 -> seamlessly feeds into Opening frame 139!
        let heroIdx = f - cfg.closingStartFrame
        let imgPath = String(format: "%@/h_%04d.png", cfg.heroFramesDir, heroIdx + 1)
        if let img = loadCgImage(imgPath) {
            let cardRect = mode == "clean"
                ? CGRect(x: 90, y: 490, width: 900, height: 830)
                : CGRect(x: 90, y: 322, width: 900, height: 830)
            drawRoundedImageCard(img, rectTopDown: cardRect, radius: 34, shadowBlur: 44, shadowOffsetY: 18, shadowAlpha: 0.17, in: ctx)
        }
    } else {
        // Demo scenes: 924x1273 (85.6% width, exact 1080:1488 aspect ratio, LOCKED scale & position!)
        let demoIdx = f - cfg.openingEndFrame
        let imgPath = String(format: "%@/d_%04d.png", cfg.demoFramesDir, demoIdx + 1)
        if let img = loadCgImage(imgPath) {
            let cardRect = mode == "clean"
                ? CGRect(x: 78, y: 274, width: 924, height: 1273)
                : CGRect(x: 78, y: 242, width: 924, height: 1273)
            drawRoundedImageCard(img, rectTopDown: cardRect, radius: 28, shadowBlur: 34, shadowOffsetY: 14, shadowAlpha: 0.15, in: ctx)
        }
    }

    // 3. Editorial Titles & CTA (omitted in "clean" mode)
    if mode != "clean" {
        // Find active title segment
        if let title = cfg.titles.first(where: { f >= $0.startFrame && f <= $0.endFrame }) {
            let localF = f - title.startFrame
            if title.kind == "brand" {
                // Brand title (Opening & Closing share IDENTICAL coordinates so 29.50 -> 0.00 loops seamlessly!):
                // On Opening Frame 0: IMMEDIATELY 100% opaque & rock-steady (zero jump from Closing!)
                // On Closing: immediately visible on frame 0 of cut (zero 1-frame blank flash!), settles crisply in 0.2s!
                let p = easeOutCubic(Double(localF + 2) / 8.0)
                let alpha: CGFloat = isOpening ? 1.0 : CGFloat(p)
                let dy: CGFloat = isOpening ? 0.0 : CGFloat((1.0 - p) * 14.0)

                let baseY1: CGFloat = 158
                let baseY2: CGFloat = 238

                // Subtle orange brand pill bar above INUT
                let barW: CGFloat = 56
                let barH: CGFloat = 6
                let barY = Hf - (baseY1 - 54 + dy) - barH
                ctx.saveGState()
                ctx.setAlpha(alpha)
                ctx.setFillColor(ORANGE_CG)
                let barPath = CGPath(roundedRect: CGRect(x: Wf / 2.0 - barW / 2.0, y: barY, width: barW, height: barH), cornerWidth: 3, cornerHeight: 3, transform: nil)
                ctx.addPath(barPath)
                ctx.fillPath()
                ctx.restoreGState()

                let f1 = makeFont(descBlack, 74)
                let f2 = makeFont(descExtraBold, 68)
                let a1 = NSAttributedString(string: title.line1, attributes: [.font: f1, .foregroundColor: ORANGE, .kern: 1.5])
                drawAttributedCentered(a1, centerX: Wf / 2.0, centerYTopDown: baseY1 + dy, in: ctx, alpha: alpha)
                if let l2 = title.line2 {
                    let a2 = NSAttributedString(string: l2, attributes: [.font: f2, .foregroundColor: CHARCOAL, .kern: -1.2])
                    drawAttributedCentered(a2, centerX: Wf / 2.0, centerYTopDown: baseY2 + dy, in: ctx, alpha: alpha)
                }
            } else {
                // Single crisp Demo Scene Headline above the live Builder card (y = 148..195, strictly inside 90px margins!)
                // Starts at localF+1 so there is ZERO 1-frame blank-header flash between consecutive scenes!
                let p = easeOutCubic(Double(localF + 1) / 6.0)
                let alpha = CGFloat(p)
                let dy = CGFloat((1.0 - p) * 12.0)

                let hFont = makeFont(descExtraBold, 54)
                let astr = buildHighlightedLine(
                    text: title.line1,
                    accentWord: title.accentWord,
                    font: hFont,
                    baseColor: CHARCOAL,
                    accentColor: ORANGE,
                    kern: -0.9
                )
                drawAttributedCentered(astr, centerX: Wf / 2.0, centerYTopDown: 170 + dy, in: ctx, alpha: alpha)

                // Minimal 44x5px orange accent bar cleanly centered under the headline
                let uW: CGFloat = 44 * CGFloat(p)
                let uH: CGFloat = 5
                let uY = Hf - (214 + dy) - uH
                ctx.saveGState()
                ctx.setAlpha(alpha * 0.92)
                ctx.setFillColor(ORANGE_CG)
                let uPath = CGPath(roundedRect: CGRect(x: Wf / 2.0 - uW / 2.0, y: uY, width: max(1, uW), height: uH), cornerWidth: 2.5, cornerHeight: 2.5, transform: nil)
                ctx.addPath(uPath)
                ctx.fillPath()
                ctx.restoreGState()
            }
        }

        // Closing URL CTA Bar (24.87s -> 29.50s, rock-steady, strictly outside bottom 300px & outside subtitle zone!)
        if isClosing {
            let localF = f - cfg.closingStartFrame
            let p = easeOutCubic(Double(localF + 2) / 8.0)
            let alpha = CGFloat(p)
            let dy = CGFloat((1.0 - p) * 12.0)

            let pillW: CGFloat = 860
            let pillH: CGFloat = 104
            let pillX: CGFloat = (Wf - pillW) / 2.0
            let pillTopY: CGFloat = 1200 + dy
            let pillCgRect = CGRect(x: pillX, y: Hf - pillTopY - pillH, width: pillW, height: pillH)
            let pillPath = CGPath(roundedRect: pillCgRect, cornerWidth: 24, cornerHeight: 24, transform: nil)

            ctx.saveGState()
            ctx.setAlpha(alpha)
            ctx.setShadow(
                offset: CGSize(width: 0, height: -10),
                blur: 24,
                color: CGColor(red: 0.1, green: 0.08, blue: 0.05, alpha: 0.18)
            )
            ctx.setFillColor(CHARCOAL_CG)
            ctx.addPath(pillPath)
            ctx.fillPath()
            ctx.restoreGState()

            // Crisp orange accent strip on left inner edge of CTA bar
            ctx.saveGState()
            ctx.setAlpha(alpha)
            let stripRect = CGRect(x: pillX + 22, y: pillCgRect.minY + 26, width: 8, height: pillH - 52)
            let stripPath = CGPath(roundedRect: stripRect, cornerWidth: 4, cornerHeight: 4, transform: nil)
            ctx.setFillColor(ORANGE_CG)
            ctx.addPath(stripPath)
            ctx.fillPath()
            ctx.restoreGState()

            let urlFont = makeFont(descBold, 39)
            let urlAttr = buildHighlightedLine(
                text: "inutdesign.com/builder/keychain",
                accentWord: "/builder/keychain",
                font: urlFont,
                baseColor: CREAM_NS,
                accentColor: NSColor(calibratedRed: 1.0, green: 0.54, blue: 0.24, alpha: 1.0), // bright luminous INUT orange on charcoal
                kern: -0.3
            )
            drawAttributedCentered(urlAttr, centerX: Wf / 2.0 + 10, centerYTopDown: pillTopY + pillH / 2.0, in: ctx, alpha: alpha)
        }
    }

    // 4. Clean Static SRT Subtitles (ONLY in "full" mode, strictly parsed from v5.2.srt at t=0,
    // strictly BELOW app card / BELOW URL bar, ZERO overlap with Mặt xuất or Xuất PNG, above bottom 300px!)
    if mode == "full" {
        if let cue = cfg.srtCues.first(where: { t >= $0.start && t <= $0.end }) {
            let subFont = makeFont(descBold, 33)
            let lineH: CGFloat = 44
            // Position strictly in dedicated clean cream band:
            // - Opening: yCenter = 1365 (cleanly below 3D card bottom 1170)
            // - Demo:    yCenter = 1572 (cleanly below Builder card bottom 1515, strictly <= 1620!)
            // - Closing: yCenter = 1440 (cleanly 135px below CTA URL bar bottom 1304, strictly <= 1620!)
            let baseCenterY: CGFloat = isOpening ? 1365 : (isClosing ? 1445 : 1572)
            let count = cue.lines.count
            let startY = baseCenterY - CGFloat(count - 1) * lineH / 2.0
            for (idx, lineText) in cue.lines.enumerated() {
                let astr = NSAttributedString(
                    string: lineText,
                    attributes: [
                        .font: subFont,
                        .foregroundColor: SUB_INK,
                        .kern: -0.3,
                    ]
                )
                drawAttributedCentered(astr, centerX: Wf / 2.0, centerYTopDown: startY + CGFloat(idx) * lineH, in: ctx, alpha: 1.0)
            }
        }
    }

    guard let outImg = ctx.makeImage() else { return }
    let rep = NSBitmapImageRep(cgImage: outImg)
    // Use fast uncompressed/level-1 PNG or JPEG? Use PNG for 100% lossless handoff to x264!
    if let pngData = rep.representation(using: .png, properties: [:]) {
        let outPath = String(format: "%@/frame_%04d.png", outDir, f)
        try? pngData.write(to: URL(fileURLWithPath: outPath))
    }
}

let tStart = Date()
DispatchQueue.concurrentPerform(iterations: cfg.totalFrames) { f in
    renderFrame(f)
}
let elapsed = Date().timeIntervalSince(tStart)
print("Rendered \(cfg.totalFrames) frames (\(mode)) in \(String(format: "%.2f", elapsed))s -> \(outDir)")
