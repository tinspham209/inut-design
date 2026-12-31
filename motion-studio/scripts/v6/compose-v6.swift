import Cocoa
import CoreGraphics
import CoreText
import Foundation

// INUT Keychain Builder V6 — 1080x1920 30fps Multi-threaded Compositor
// Combines real live 1080x1920 Builder footage + real exported PNGs + crisp Be Vietnam Pro motion graphics.
// Modes:
//   full  -> Master video (all motion graphics, chat, desktop, UI callouts, brand CTA/URL, non-duplicate SRT subtitles)
//   nosub -> Master video without burned-in SRT subtitles (for platforms importing .srt directly)
//   clean -> Clean no-text version ("bản sạch không nhạc/chữ"): clean visual cards & live Builder footage with minimal/zero burned-in titles/subtitles/CTA
// Usage: compose-v6 <config.json> <full|nosub|clean> <outFramesDir>

struct SrtCue: Decodable {
    let index: Int
    let start: Double
    let end: Double
    let lines: [String]
    let skipInMaster: Bool
}

struct LiveFrameRef: Decodable {
    let path: String
}

struct ComposeConfig: Decodable {
    let fps: Double
    let totalFrames: Int
    let take1Dir: String
    let take2Dir: String
    let liveMap: [String: String] // output frame index string -> absolute PNG path of real Builder frame
    let scene2InitialPng: String
    let logoMascotPng: String
    let inutBrandLogoPng: String
    let pngA: String
    let pngB: String
    let pngC: String
    let fontRegular: String
    let fontSemiBold: String
    let fontBold: String
    let fontExtraBold: String
    let fontBlack: String
    let srtCues: [SrtCue]
}

let args = CommandLine.arguments
guard args.count >= 4 else {
    fputs("Usage: compose-v6 <config.json> <full|nosub|clean> <outFramesDir>\n", stderr)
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

let colorSpace = CGColorSpaceCreateDeviceRGB()

// INUT Light Editorial Palette
let CREAM_BG = CGColor(red: 1.0, green: 0.9608, blue: 0.9020, alpha: 1.0)           // #FFF5E6
let CREAM_SOFT = CGColor(red: 0.988, green: 0.935, blue: 0.865, alpha: 1.0)
let WHITE_CG = CGColor(red: 1.0, green: 1.0, blue: 1.0, alpha: 1.0)
let WHITE_NS = NSColor(calibratedRed: 1.0, green: 1.0, blue: 1.0, alpha: 1.0)
let CHARCOAL_CG = CGColor(red: 0.0902, green: 0.0902, blue: 0.0902, alpha: 1.0)     // #171717
let CHARCOAL_NS = NSColor(calibratedRed: 0.0902, green: 0.0902, blue: 0.0902, alpha: 1.0)
let INK_MUTED_NS = NSColor(calibratedRed: 0.36, green: 0.34, blue: 0.32, alpha: 1.0)
let ORANGE_CG = CGColor(red: 0.9529, green: 0.4196, blue: 0.1294, alpha: 1.0)       // #F36B21
let ORANGE_NS = NSColor(calibratedRed: 0.9529, green: 0.4196, blue: 0.1294, alpha: 1.0)
let ORANGE_BRIGHT_NS = NSColor(calibratedRed: 1.0, green: 0.56, blue: 0.25, alpha: 1.0)
let ORANGE_TINT_CG = CGColor(red: 1.0, green: 0.93, blue: 0.87, alpha: 1.0)
let GREEN_CG = CGColor(red: 0.133, green: 0.773, blue: 0.369, alpha: 1.0)           // #22C55E
let GREEN_DARK_NS = NSColor(calibratedRed: 0.06, green: 0.42, blue: 0.20, alpha: 1.0)
let GREEN_TINT_CG = CGColor(red: 0.88, green: 0.985, blue: 0.915, alpha: 1.0)
let RED_SOFT_CG = CGColor(red: 0.937, green: 0.267, blue: 0.267, alpha: 1.0)
let BORDER_SOFT_CG = CGColor(red: 0.14, green: 0.12, blue: 0.10, alpha: 0.11)
let CREAM_NS = NSColor(calibratedRed: 1.0, green: 0.9608, blue: 0.9020, alpha: 1.0)
let SUB_INK = NSColor(calibratedRed: 0.10, green: 0.10, blue: 0.10, alpha: 0.95)

func registerFont(_ path: String) -> CTFontDescriptor {
    let url = URL(fileURLWithPath: path) as CFURL
    let descs = CTFontManagerCreateFontDescriptorsFromURL(url) as! [CTFontDescriptor]
    return descs[0]
}

let descRegular = registerFont(cfg.fontRegular)
let descSemiBold = registerFont(cfg.fontSemiBold)
let descBold = registerFont(cfg.fontBold)
let descExtraBold = registerFont(cfg.fontExtraBold)
let descBlack = registerFont(cfg.fontBlack)

func makeFont(_ desc: CTFontDescriptor, _ size: CGFloat) -> CTFont {
    CTFontCreateWithFontDescriptor(desc, size, nil)
}

func loadCgImage(_ path: String) -> CGImage? {
    guard let dp = CGDataProvider(filename: path) else { return nil }
    return CGImage(pngDataProviderSource: dp, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
}

// Preload shared static PNG assets once for all threads
let imgScene2 = loadCgImage(cfg.scene2InitialPng)!
let imgMascot = loadCgImage(cfg.logoMascotPng)!
let imgInutLogo = loadCgImage(cfg.inutBrandLogoPng)!
let imgPngA = loadCgImage(cfg.pngA)!
let imgPngB = loadCgImage(cfg.pngB)!
let imgPngC = loadCgImage(cfg.pngC)!

// Easing helpers
func clamp01(_ x: Double) -> Double { max(0.0, min(1.0, x)) }
func easeOutCubic(_ t: Double) -> Double { let c = clamp01(t); return 1.0 - pow(1.0 - c, 3.0) }
func easeInOutCubic(_ t: Double) -> Double {
    let c = clamp01(t)
    return c < 0.5 ? 4.0 * c * c * c : 1.0 - pow(-2.0 * c + 2.0, 3.0) / 2.0
}
func easeOutBack(_ t: Double) -> Double {
    let c = clamp01(t)
    let c1 = 1.70158
    let c3 = c1 + 1.0
    return 1.0 + c3 * pow(c - 1.0, 3.0) + c1 * pow(c - 1.0, 2.0)
}

func topDownRect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) -> CGRect {
    CGRect(x: x, y: Hf - y - h, width: w, height: h)
}

func fillRoundedRect(
    _ ctx: CGContext,
    x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat,
    radius: CGFloat,
    fill: CGColor,
    stroke: CGColor? = nil,
    lineWidth: CGFloat = 2.0,
    shadowBlur: CGFloat = 0,
    shadowOffsetY: CGFloat = 0,
    shadowAlpha: CGFloat = 0,
    alpha: CGFloat = 1.0
) {
    let r = topDownRect(x, y, w, h)
    let rad = min(radius, min(w, h) * 0.5)
    let p = CGPath(roundedRect: r, cornerWidth: rad, cornerHeight: rad, transform: nil)
    ctx.saveGState()
    ctx.setAlpha(alpha)
    if shadowBlur > 0 && shadowAlpha > 0 {
        ctx.setShadow(
            offset: CGSize(width: 0, height: -shadowOffsetY),
            blur: shadowBlur,
            color: CGColor(red: 0.14, green: 0.10, blue: 0.06, alpha: shadowAlpha)
        )
    }
    ctx.setFillColor(fill)
    ctx.addPath(p)
    ctx.fillPath()
    ctx.restoreGState()

    if let st = stroke {
        ctx.saveGState()
        ctx.setAlpha(alpha)
        ctx.setStrokeColor(st)
        ctx.setLineWidth(lineWidth)
        ctx.addPath(p)
        ctx.strokePath()
        ctx.restoreGState()
    }
}

func drawImageAspectFit(_ img: CGImage, inTopDown rect: CGRect, in ctx: CGContext, alpha: CGFloat = 1.0) {
    let iw = CGFloat(img.width)
    let ih = CGFloat(img.height)
    let scale = min(rect.width / iw, rect.height / ih)
    let dw = iw * scale
    let dh = ih * scale
    let dx = rect.origin.x + (rect.width - dw) * 0.5
    let dy = rect.origin.y + (rect.height - dh) * 0.5
    ctx.saveGState()
    ctx.setAlpha(alpha)
    ctx.interpolationQuality = .high
    ctx.draw(img, in: topDownRect(dx, dy, dw, dh))
    ctx.restoreGState()
}

func drawTextCentered(
    _ astr: NSAttributedString,
    cx: CGFloat, cyTopDown: CGFloat,
    in ctx: CGContext,
    alpha: CGFloat = 1.0
) {
    let line = CTLineCreateWithAttributedString(astr)
    let bounds = CTLineGetBoundsWithOptions(line, .useOpticalBounds)
    let cy = Hf - cyTopDown
    ctx.saveGState()
    ctx.setAlpha(alpha)
    ctx.textMatrix = .identity
    ctx.textPosition = CGPoint(x: cx - bounds.midX, y: cy - bounds.midY)
    CTLineDraw(line, ctx)
    ctx.restoreGState()
}

func drawTextLeft(
    _ astr: NSAttributedString,
    x: CGFloat, cyTopDown: CGFloat,
    in ctx: CGContext,
    alpha: CGFloat = 1.0
) {
    let line = CTLineCreateWithAttributedString(astr)
    let bounds = CTLineGetBoundsWithOptions(line, .useOpticalBounds)
    let cy = Hf - cyTopDown
    ctx.saveGState()
    ctx.setAlpha(alpha)
    ctx.textMatrix = .identity
    ctx.textPosition = CGPoint(x: x - bounds.minX, y: cy - bounds.midY)
    CTLineDraw(line, ctx)
    ctx.restoreGState()
}

func measureTextWidth(_ astr: NSAttributedString) -> CGFloat {
    let line = CTLineCreateWithAttributedString(astr)
    return CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
}

func attrStr(_ text: String, font: CTFont, color: NSColor, kern: CGFloat = -0.3) -> NSAttributedString {
    NSAttributedString(string: text, attributes: [.font: font, .foregroundColor: color, .kern: kern])
}

func highlightedAttrStr(
    _ text: String,
    accent: String?,
    font: CTFont,
    baseColor: NSColor,
    accentColor: NSColor,
    kern: CGFloat = -0.6
) -> NSAttributedString {
    let m = NSMutableAttributedString(
        string: text,
        attributes: [.font: font, .foregroundColor: baseColor, .kern: kern]
    )
    if let a = accent, !a.isEmpty {
        let r = (text as NSString).range(of: a)
        if r.location != NSNotFound {
            m.addAttribute(.foregroundColor, value: accentColor, range: r)
        }
    }
    return m
}

func drawPill(
    _ ctx: CGContext,
    text: String,
    cx: CGFloat, cy: CGFloat,
    font: CTFont,
    textColor: NSColor,
    bg: CGColor,
    border: CGColor? = nil,
    padX: CGFloat = 28,
    height: CGFloat = 54,
    alpha: CGFloat = 1.0,
    shadowAlpha: CGFloat = 0.12
) {
    let a = attrStr(text, font: font, color: textColor, kern: -0.2)
    let w = measureTextWidth(a) + padX * 2
    fillRoundedRect(
        ctx,
        x: cx - w * 0.5, y: cy - height * 0.5, w: w, h: height,
        radius: height * 0.5,
        fill: bg,
        stroke: border,
        lineWidth: 2.0,
        shadowBlur: shadowAlpha > 0 ? 18 : 0,
        shadowOffsetY: shadowAlpha > 0 ? 6 : 0,
        shadowAlpha: shadowAlpha,
        alpha: alpha
    )
    drawTextCentered(a, cx: cx, cyTopDown: cy, in: ctx, alpha: alpha)
}

func drawChatBubble(
    _ ctx: CGContext,
    lines: [String],
    x: CGFloat, y: CGFloat,
    alignRight: Bool = false,
    isConsultant: Bool = false,
    fontSize: CGFloat = 34,
    padX: CGFloat = 30,
    padY: CGFloat = 20,
    accentWord: String? = nil,
    highlightBorder: CGColor? = nil,
    bgOverride: CGColor? = nil,
    alpha: CGFloat = 1.0,
    scale: CGFloat = 1.0
) -> CGRect {
    let f = makeFont(descBold, fontSize)
    let baseTextColor = isConsultant ? WHITE_NS : CHARCOAL_NS
    let lineH = fontSize * 1.32
    var maxW: CGFloat = 0
    var attrs: [NSAttributedString] = []
    for l in lines {
        let a = highlightedAttrStr(
            l, accent: accentWord, font: f,
            baseColor: baseTextColor,
            accentColor: isConsultant ? WHITE_NS : ORANGE_NS,
            kern: -0.3
        )
        attrs.append(a)
        maxW = max(maxW, measureTextWidth(a))
    }
    let bw = maxW + padX * 2
    let bh = CGFloat(lines.count) * lineH + padY * 2 - (lineH - fontSize) * 0.4
    let bx = alignRight ? (x - bw) : x

    ctx.saveGState()
    if abs(scale - 1.0) > 0.001 {
        let anchorX = alignRight ? x : bx
        let anchorY = Hf - (y + bh * 0.5)
        ctx.translateBy(x: anchorX, y: anchorY)
        ctx.scaleBy(x: scale, y: scale)
        ctx.translateBy(x: -anchorX, y: -anchorY)
    }

    let bg = bgOverride ?? (isConsultant ? ORANGE_CG : WHITE_CG)
    let stroke = highlightBorder ?? (isConsultant ? nil : BORDER_SOFT_CG)
    fillRoundedRect(
        ctx,
        x: bx, y: y, w: bw, h: bh,
        radius: 26,
        fill: bg,
        stroke: stroke,
        lineWidth: highlightBorder != nil ? 3.0 : 1.5,
        shadowBlur: 24,
        shadowOffsetY: 9,
        shadowAlpha: isConsultant ? 0.16 : 0.11,
        alpha: alpha
    )

    let firstCenterY = y + bh * 0.5 - CGFloat(lines.count - 1) * lineH * 0.5
    for (idx, a) in attrs.enumerated() {
        drawTextLeft(a, x: bx + padX, cyTopDown: firstCenterY + CGFloat(idx) * lineH, in: ctx, alpha: alpha)
    }
    ctx.restoreGState()
    return CGRect(x: bx, y: y, width: bw, height: bh)
}

func drawTypingIndicator(_ ctx: CGContext, x: CGFloat, y: CGFloat, t: Double, alpha: CGFloat = 1.0) {
    let w: CGFloat = 116
    let h: CGFloat = 62
    fillRoundedRect(
        ctx, x: x, y: y, w: w, h: h, radius: 26,
        fill: WHITE_CG, stroke: BORDER_SOFT_CG, lineWidth: 1.5,
        shadowBlur: 18, shadowOffsetY: 6, shadowAlpha: 0.10, alpha: alpha
    )
    for i in 0..<3 {
        let phase = t * 9.5 - Double(i) * 0.9
        let bounce = CGFloat(sin(phase)) * 5.0
        let dotAlpha = alpha * CGFloat(0.45 + 0.55 * (0.5 + 0.5 * sin(phase)))
        let cx = x + 32 + CGFloat(i) * 26
        let cy = Hf - (y + h * 0.5 + bounce)
        ctx.saveGState()
        ctx.setAlpha(dotAlpha)
        ctx.setFillColor(ORANGE_CG)
        ctx.fillEllipse(in: CGRect(x: cx - 7, y: cy - 7, width: 14, height: 14))
        ctx.restoreGState()
    }
}

// Draw clean editorial background with subtle warm cream ambient gradient
func drawCreamCanvas(_ ctx: CGContext) {
    ctx.setFillColor(CREAM_BG)
    ctx.fill(CGRect(x: 0, y: 0, width: Wf, height: Hf))

    // Very subtle warm top-right & bottom-left studio aura (light & clean, never muddy)
    let gradColors = [
        CGColor(red: 1.0, green: 0.89, blue: 0.78, alpha: 0.35),
        CGColor(red: 1.0, green: 0.96, blue: 0.90, alpha: 0.0),
    ] as CFArray
    if let grad = CGGradient(colorsSpace: colorSpace, colors: gradColors, locations: [0.0, 1.0]) {
        ctx.drawRadialGradient(
            grad,
            startCenter: CGPoint(x: Wf * 0.85, y: Hf * 0.88), startRadius: 20,
            endCenter: CGPoint(x: Wf * 0.85, y: Hf * 0.88), endRadius: 680,
            options: []
        )
        ctx.drawRadialGradient(
            grad,
            startCenter: CGPoint(x: Wf * 0.15, y: Hf * 0.18), startRadius: 20,
            endCenter: CGPoint(x: Wf * 0.15, y: Hf * 0.18), endRadius: 620,
            options: []
        )
    }
}

// Draw locked Live Builder viewport card (exact 1080x1920 -> 730x1298 at x=175, y=236 in full/nosub; 860x1529 in clean!)
// Supports smooth purposeful internal zoom anchored at (anchorSrcX, anchorSrcY) without shaking outer frame!
func drawLiveBuilderCard(
    _ ctx: CGContext,
    framePath: String,
    zoom: CGFloat = 1.0,
    anchorSrcX: CGFloat = 540,
    anchorSrcY: CGFloat = 620,
    alpha: CGFloat = 1.0,
    offsetX: CGFloat = 0,
    offsetY: CGFloat = 0
) -> CGRect {
    let cardRect: CGRect = (mode == "clean")
        ? CGRect(x: 110 + offsetX, y: 195 + offsetY, width: 860, height: 1529)
        : CGRect(x: 180 + offsetX, y: 222 + offsetY, width: 720, height: 1280)
    let cgRect = topDownRect(cardRect.origin.x, cardRect.origin.y, cardRect.width, cardRect.height)
    let radius: CGFloat = 30
    let roundedPath = CGPath(roundedRect: cgRect, cornerWidth: radius, cornerHeight: radius, transform: nil)

    // Studio shadow behind device card
    ctx.saveGState()
    ctx.setAlpha(alpha)
    ctx.setShadow(
        offset: CGSize(width: 0, height: -18),
        blur: 42,
        color: CGColor(red: 0.12, green: 0.08, blue: 0.05, alpha: 0.19)
    )
    ctx.setFillColor(CGColor(red: 0.063, green: 0.067, blue: 0.086, alpha: 1.0))
    ctx.addPath(roundedPath)
    ctx.fillPath()
    ctx.restoreGState()

    if let img = loadCgImage(framePath) {
        ctx.saveGState()
        ctx.setAlpha(alpha)
        ctx.addPath(roundedPath)
        ctx.clip()
        ctx.interpolationQuality = .high

        if abs(zoom - 1.0) < 0.001 {
            ctx.draw(img, in: cgRect)
        } else {
            // Zoom cleanly anchored at (anchorSrcX, anchorSrcY) inside the 1080x1920 source image
            let u = anchorSrcX / 1080.0
            let v = anchorSrcY / 1920.0
            let drawW = cgRect.width * zoom
            let drawH = cgRect.height * zoom
            let targetCenterX = cgRect.minX + cgRect.width * 0.5
            let targetCenterY = cgRect.maxY - cgRect.height * 0.42
            var drawX = targetCenterX - u * drawW
            var drawY = targetCenterY - (1.0 - v) * drawH
            // Clamp so image NEVER exposes empty edges inside card!
            drawX = min(cgRect.minX, max(cgRect.maxX - drawW, drawX))
            drawY = min(cgRect.minY, max(cgRect.maxY - drawH, drawY))
            ctx.draw(img, in: CGRect(x: drawX, y: drawY, width: drawW, height: drawH))
        }
        ctx.restoreGState()
    }

    // Crisp subtle frame rim
    ctx.saveGState()
    ctx.setAlpha(alpha)
    ctx.addPath(roundedPath)
    ctx.setStrokeColor(CGColor(red: 0.10, green: 0.10, blue: 0.12, alpha: 0.18))
    ctx.setLineWidth(2.5)
    ctx.strokePath()
    ctx.restoreGState()

    return cardRect
}

// Editorial top header strictly inside y=140..226, x=90..990
func drawTopHeader(
    _ ctx: CGContext,
    line1: String,
    accentWord: String?,
    subTag: String? = nil,
    subTagGreen: Bool = false,
    progress: Double = 1.0
) {
    if mode == "clean" { return }
    let p = easeOutCubic(progress)
    let alpha = CGFloat(p)
    let dy = CGFloat((1.0 - p) * 12.0)

    if let sub = subTag {
        // Two-tier compact editorial lockup: Main title at y=150, clean badge/subline at y=194 (all >= 140px, 10px gap above card y=222!)
        let f1 = makeFont(descExtraBold, 43)
        let a1 = highlightedAttrStr(line1, accent: accentWord, font: f1, baseColor: CHARCOAL_NS, accentColor: ORANGE_NS, kern: -0.7)
        drawTextCentered(a1, cx: Wf * 0.5, cyTopDown: 150 + dy, in: ctx, alpha: alpha)

        let f2 = makeFont(descBold, 24)
        drawPill(
            ctx, text: sub,
            cx: Wf * 0.5, cy: 194 + dy,
            font: f2,
            textColor: subTagGreen ? GREEN_DARK_NS : ORANGE_NS,
            bg: subTagGreen ? GREEN_TINT_CG : ORANGE_TINT_CG,
            border: subTagGreen ? CGColor(red: 0.13, green: 0.77, blue: 0.37, alpha: 0.40) : CGColor(red: 0.95, green: 0.42, blue: 0.13, alpha: 0.32),
            padX: 18, height: 34, alpha: alpha, shadowAlpha: 0.0
        )
    } else {
        let f1 = makeFont(descExtraBold, 46)
        let a1 = highlightedAttrStr(line1, accent: accentWord, font: f1, baseColor: CHARCOAL_NS, accentColor: ORANGE_NS, kern: -0.8)
        drawTextCentered(a1, cx: Wf * 0.5, cyTopDown: 168 + dy, in: ctx, alpha: alpha)
        // Minimal INUT orange bar
        let bw: CGFloat = 46 * CGFloat(p)
        fillRoundedRect(ctx, x: Wf * 0.5 - bw * 0.5, y: 202 + dy, w: max(2, bw), h: 5, radius: 2.5, fill: ORANGE_CG, alpha: alpha * 0.9)
    }
}

// Crisp macOS vector arrow cursor for Scene 3 Desktop illustration ONLY (never used over Builder!)
func drawDesktopCursor(_ ctx: CGContext, x: CGFloat, y: CGFloat, scale: CGFloat = 1.0, alpha: CGFloat = 1.0) {
    ctx.saveGState()
    ctx.setAlpha(alpha)
    let cgY = Hf - y
    ctx.translateBy(x: x, y: cgY)
    ctx.scaleBy(x: scale, y: scale)
    let path = CGMutablePath()
    path.move(to: CGPoint(x: 0, y: 0))
    path.addLine(to: CGPoint(x: 0, y: -34))
    path.addLine(to: CGPoint(x: 9, y: -26))
    path.addLine(to: CGPoint(x: 16, y: -39))
    path.addLine(to: CGPoint(x: 21, y: -36))
    path.addLine(to: CGPoint(x: 14, y: -23))
    path.addLine(to: CGPoint(x: 25, y: -23))
    path.closeSubpath()

    ctx.setShadow(offset: CGSize(width: 0, height: -4), blur: 8, color: CGColor(red: 0, green: 0, blue: 0, alpha: 0.25))
    ctx.setFillColor(CHARCOAL_CG)
    ctx.addPath(path)
    ctx.fillPath()
    ctx.setShadow(offset: .zero, blur: 0, color: nil)
    ctx.setStrokeColor(WHITE_CG)
    ctx.setLineWidth(2.6)
    ctx.addPath(path)
    ctx.strokePath()
    ctx.restoreGState()
}

// Draw Scene 3 Finder Desktop Card (also reused during Scene 4 slide-out!)
func drawScene3Desktop(_ ctx: CGContext, t: Double, slideOutProgress: Double = 0.0) {
    let sp = easeInOutCubic(slideOutProgress)
    let dx = CGFloat(-sp * 1160.0)
    let dy = CGFloat(-sp * 120.0)
    let rot = CGFloat(-sp * 0.065)
    let alpha = CGFloat(1.0 - clamp01(slideOutProgress * 1.15))

    ctx.saveGState()
    ctx.translateBy(x: Wf * 0.5 + dx, y: Hf * 0.5 - dy)
    ctx.rotate(by: rot)
    ctx.translateBy(x: -Wf * 0.5, y: -Hf * 0.5)

    // Finder Window Card
    let wx: CGFloat = 96, wy: CGFloat = 350, ww: CGFloat = 888, wh: CGFloat = 930
    fillRoundedRect(
        ctx, x: wx, y: wy, w: ww, h: wh, radius: 28,
        fill: WHITE_CG, stroke: BORDER_SOFT_CG, lineWidth: 2.0,
        shadowBlur: 40, shadowOffsetY: 16, shadowAlpha: 0.14, alpha: alpha
    )
    // Window top toolbar
    fillRoundedRect(
        ctx, x: wx, y: wy, w: ww, h: 74, radius: 28,
        fill: CGColor(red: 0.965, green: 0.953, blue: 0.935, alpha: 1.0), alpha: alpha
    )
    // Square off bottom of top bar
    ctx.saveGState()
    ctx.setAlpha(alpha)
    ctx.setFillColor(CGColor(red: 0.965, green: 0.953, blue: 0.935, alpha: 1.0))
    ctx.fill(topDownRect(wx, wy + 44, ww, 30))
    ctx.setFillColor(BORDER_SOFT_CG)
    ctx.fill(topDownRect(wx, wy + 74, ww, 1.5))
    // Traffic lights
    let dots: [(CGFloat, CGColor)] = [
        (0, CGColor(red: 1.0, green: 0.37, blue: 0.34, alpha: 1)),
        (30, CGColor(red: 1.0, green: 0.74, blue: 0.18, alpha: 1)),
        (60, CGColor(red: 0.16, green: 0.79, blue: 0.25, alpha: 1)),
    ]
    for (ox, c) in dots {
        ctx.setFillColor(c)
        ctx.fillEllipse(in: topDownRect(wx + 28 + ox, wy + 29, 17, 17))
    }
    ctx.restoreGState()

    if mode != "clean" {
        let fPath = makeFont(descSemiBold, 24)
        drawTextCentered(
            attrStr("Desktop  ›  Mockup_Khach_Hang", font: fPath, color: INK_MUTED_NS),
            cx: wx + ww * 0.5 + 24, cyTopDown: wy + 37, in: ctx, alpha: alpha
        )
    }

    // 4 multiplying files in clean 2x2 grid
    struct FileTile {
        let name: String
        let appearAt: Double
        let col: Int
        let row: Int
        let isFinalFinal: Bool
    }
    let files: [FileTile] = [
        FileTile(name: "Mockup_V1.png", appearAt: 9.31, col: 0, row: 0, isFinalFinal: false),
        FileTile(name: "Mockup_V2.png", appearAt: 9.80, col: 1, row: 0, isFinalFinal: false),
        FileTile(name: "Mockup_FINAL.png", appearAt: 10.30, col: 0, row: 1, isFinalFinal: false),
        FileTile(name: "Mockup_FINAL_chot_that.png", appearAt: 10.82, col: 1, row: 1, isFinalFinal: true),
    ]

    let tileW: CGFloat = 382
    let tileH: CGFloat = 368
    let startX = wx + 46
    let startY = wy + 114
    let gapX: CGFloat = 32
    let gapY: CGFloat = 34

    for item in files {
        if t < item.appearAt { continue }
        let dt = t - item.appearAt
        let pop = easeOutBack(dt / 0.24)
        let sc = CGFloat(0.75 + 0.25 * pop)
        let a = alpha * CGFloat(clamp01(dt / 0.14))
        // Subtle comedic micro-jolt ONLY on Mockup_FINAL_chot_that.png arrival (damped fast!)
        let jolt: CGFloat = (item.isFinalFinal && dt < 0.26)
            ? CGFloat(sin(dt * 52.0) * exp(-dt * 12.0) * 6.0)
            : 0

        let tx = startX + CGFloat(item.col) * (tileW + gapX) + jolt
        let ty = startY + CGFloat(item.row) * (tileH + gapY)

        ctx.saveGState()
        let cx = tx + tileW * 0.5
        let cy = Hf - (ty + tileH * 0.5)
        ctx.translateBy(x: cx, y: cy)
        ctx.scaleBy(x: sc, y: sc)
        ctx.translateBy(x: -cx, y: -cy)

        let cardBg = item.isFinalFinal
            ? CGColor(red: 1.0, green: 0.945, blue: 0.91, alpha: 1.0)
            : CGColor(red: 0.985, green: 0.978, blue: 0.968, alpha: 1.0)
        let cardStroke = item.isFinalFinal ? ORANGE_CG : BORDER_SOFT_CG
        fillRoundedRect(
            ctx, x: tx, y: ty, w: tileW, h: tileH, radius: 22,
            fill: cardBg, stroke: cardStroke, lineWidth: item.isFinalFinal ? 3.5 : 1.5,
            shadowBlur: item.isFinalFinal ? 24 : 10, shadowOffsetY: 6,
            shadowAlpha: item.isFinalFinal ? 0.16 : 0.06, alpha: a
        )

        // Real exported keychain thumbnail inside PNG icon card
        drawImageAspectFit(imgScene2, inTopDown: CGRect(x: tx + 86, y: ty + 24, width: 210, height: 242), in: ctx, alpha: a)

        // Filename pill cleanly centered at bottom of tile
        if mode != "clean" {
            let fName = makeFont(item.isFinalFinal ? descExtraBold : descBold, item.isFinalFinal ? 21 : 23)
            let nameBg = item.isFinalFinal ? ORANGE_CG : CGColor(red: 0.92, green: 0.90, blue: 0.87, alpha: 1.0)
            let nameColor = item.isFinalFinal ? WHITE_NS : CHARCOAL_NS
            fillRoundedRect(
                ctx, x: tx + 16, y: ty + tileH - 64, w: tileW - 32, h: 46, radius: 13,
                fill: nameBg, alpha: a
            )
            drawTextCentered(attrStr(item.name, font: fName, color: nameColor, kern: -0.4), cx: tx + tileW * 0.5, cyTopDown: ty + tileH - 41, in: ctx, alpha: a)

            // Red-orange alert badge on final_chot_that
            if item.isFinalFinal {
                fillRoundedRect(ctx, x: tx + tileW - 52, y: ty + 14, w: 36, h: 36, radius: 18, fill: RED_SOFT_CG, alpha: a)
                drawTextCentered(attrStr("!", font: makeFont(descBlack, 24), color: WHITE_NS), cx: tx + tileW - 34, cyTopDown: ty + 32, in: ctx, alpha: a)
            }
        }
        ctx.restoreGState()
    }

    // Illustrated desktop cursor gliding across files then freezing/hesitating on Mockup_FINAL_chot_that.png!
    var curX: CGFloat = startX + 220
    var curY: CGFloat = startY + 210
    if t >= 9.65 && t < 10.20 {
        let p = easeInOutCubic((t - 9.65) / 0.45)
        curX = startX + 220 + CGFloat(p) * (tileW + gapX)
        curY = startY + 210
    } else if t >= 10.20 && t < 10.75 {
        let p = easeInOutCubic((t - 10.20) / 0.45)
        curX = startX + 220 + (tileW + gapX) * CGFloat(1.0 - p)
        curY = startY + 210 + CGFloat(p) * (tileH + gapY)
    } else if t >= 10.75 {
        let p = easeOutCubic((t - 10.75) / 0.30)
        // Park cursor cleanly at lower-right corner of Mockup_FINAL_chot_that.png tile without covering a single letter!
        curX = startX + 220 + CGFloat(p) * (tileW + gapX + 108)
        curY = startY + 210 + (tileH + gapY) + CGFloat(p) * 140
    }
    drawDesktopCursor(ctx, x: curX, y: curY, scale: 1.35, alpha: alpha)

    ctx.restoreGState()
}

// ============================================================================
// SCENE RENDERERS (11 Exact V6 Scenes synced to 39.680s voiceover)
// ============================================================================
func renderFrame(_ f: Int) {
    guard let ctx = CGContext(
        data: nil,
        width: W, height: H,
        bitsPerComponent: 8, bytesPerRow: W * 4,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return }

    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)
    ctx.setAllowsFontSmoothing(true)
    ctx.setShouldSmoothFonts(true)

    drawCreamCanvas(ctx)
    let t = Double(f) / cfg.fps
    let livePath = cfg.liveMap[String(f)]

    // ------------------------------------------------------------------------
    // SCENE 01 • 0.00 – 2.74s (f = 0..81): "Em ơi…" -> typing -> "Chị sửa nhẹ…" + SỬA NHẸ pop!
    // ------------------------------------------------------------------------
    if f <= 81 {
        // Sleek light chat card cleanly centered inside safe margins
        let cx: CGFloat = 96, cy: CGFloat = 330, cw: CGFloat = 888, ch: CGFloat = 1040
        fillRoundedRect(
            ctx, x: cx, y: cy, w: cw, h: ch, radius: 38,
            fill: CGColor(red: 1.0, green: 0.992, blue: 0.980, alpha: 0.94),
            stroke: BORDER_SOFT_CG, lineWidth: 2.0,
            shadowBlur: 44, shadowOffsetY: 18, shadowAlpha: 0.11
        )
        // Chat top contact header bar
        ctx.saveGState()
        ctx.setFillColor(ORANGE_TINT_CG)
        ctx.fillEllipse(in: topDownRect(cx + 38, cy + 34, 68, 68))
        ctx.setFillColor(GREEN_CG)
        ctx.fillEllipse(in: topDownRect(cx + 88, cy + 84, 18, 18))
        ctx.setFillColor(BORDER_SOFT_CG)
        ctx.fill(topDownRect(cx + 32, cy + 124, cw - 64, 1.5))
        ctx.restoreGState()

        if mode != "clean" {
            drawTextCentered(attrStr("C", font: makeFont(descBlack, 34), color: ORANGE_NS), cx: cx + 72, cyTopDown: cy + 68, in: ctx)
            drawTextLeft(attrStr("Chị Khách", font: makeFont(descExtraBold, 31), color: CHARCOAL_NS), x: cx + 124, cyTopDown: cy + 54, in: ctx)
            drawTextLeft(attrStr("Đang hoạt động", font: makeFont(descSemiBold, 22), color: GREEN_DARK_NS), x: cx + 124, cyTopDown: cy + 86, in: ctx)

            // Frame 0 IMMEDIATELY shows "Em ơi…" (zero delay!)
            _ = drawChatBubble(ctx, lines: ["Em ơi…"], x: cx + 42, y: cy + 178, fontSize: 42, padX: 36, padY: 22)

            // Typing indicator 0.63 – 0.90s
            if t >= 0.62 && t < 0.90 {
                let tp = easeOutCubic((t - 0.62) / 0.10)
                drawTypingIndicator(ctx, x: cx + 42, y: cy + 305, t: t, alpha: CGFloat(tp))
            }

            // Second bubble appears at 0.90s
            if t >= 0.90 {
                let p = easeOutBack((t - 0.90) / 0.24)
                let a = CGFloat(clamp01((t - 0.90) / 0.12))
                _ = drawChatBubble(
                    ctx,
                    lines: ["Chị sửa nhẹ một chút", "thôi nha…"],
                    x: cx + 42, y: cy + 305,
                    fontSize: 42, padX: 36, padY: 26,
                    accentWord: "sửa nhẹ",
                    highlightBorder: t >= 1.42 ? ORANGE_CG : nil,
                    alpha: a,
                    scale: CGFloat(0.84 + 0.16 * p)
                )
            }

            // Dramatic kinetic punch pop ONLY for "SỬA NHẸ" right on the word "nhẹ" (~1.42s)!
            if t >= 1.40 {
                let dt = t - 1.40
                let popP = easeOutBack(dt / 0.22)
                // One crisp pulse beat then settles strong & clean
                let beatScale = (dt < 0.36) ? (0.72 + 0.38 * popP) : (1.10 - 0.08 * easeOutCubic((dt - 0.36) / 0.25))
                let badgeA = CGFloat(clamp01(dt / 0.10))
                let bx: CGFloat = Wf * 0.5
                let by: CGFloat = cy + 655

                ctx.saveGState()
                let cgBy = Hf - by
                ctx.translateBy(x: bx, y: cgBy)
                ctx.rotate(by: -0.035)
                ctx.scaleBy(x: CGFloat(beatScale), y: CGFloat(beatScale))
                ctx.translateBy(x: -bx, y: -cgBy)

                let pillW: CGFloat = 520
                let pillH: CGFloat = 132
                fillRoundedRect(
                    ctx, x: bx - pillW * 0.5, y: by - pillH * 0.5, w: pillW, h: pillH, radius: 32,
                    fill: CHARCOAL_CG, stroke: ORANGE_CG, lineWidth: 5.0,
                    shadowBlur: 34, shadowOffsetY: 14, shadowAlpha: 0.24, alpha: badgeA
                )
                drawTextCentered(
                    attrStr("“SỬA NHẸ”", font: makeFont(descBlack, 64), color: ORANGE_BRIGHT_NS, kern: 1.2),
                    cx: bx, cyTopDown: by, in: ctx, alpha: badgeA
                )
                ctx.restoreGState()
            }
        }
    }

    // ------------------------------------------------------------------------
    // SCENE 02 • 2.74 – 9.31s (f = 82..278): Real Builder PNG center + cascading requests
    // ------------------------------------------------------------------------
    else if f <= 278 {
        // Gentle reactive nudge on keychain card whenever a new message hits
        let hitTimes = [2.74, 4.26, 5.58, 7.16, 7.64]
        var wobbleAngle: Double = 0
        for ht in hitTimes {
            let dt = t - ht
            if dt >= 0 && dt < 0.35 {
                wobbleAngle += sin(dt * 28.0) * exp(-dt * 9.0) * 0.028
            }
        }

        // Center showcase card holding REAL Builder-exported initial PNG (dây bi + 2.0mm)
        // Positioned cleanly in middle band (y = 390..990) so zero chat bubbles ever overlap the keychain!
        let cardW: CGFloat = 416
        let cardH: CGFloat = 600
        let cardX = (Wf - cardW) * 0.5
        let cardY: CGFloat = 392

        ctx.saveGState()
        let midX = cardX + cardW * 0.5
        let midY = Hf - (cardY + cardH * 0.5)
        ctx.translateBy(x: midX, y: midY)
        ctx.rotate(by: CGFloat(wobbleAngle))
        ctx.translateBy(x: -midX, y: -midY)

        fillRoundedRect(
            ctx, x: cardX, y: cardY, w: cardW, h: cardH, radius: 36,
            fill: WHITE_CG, stroke: BORDER_SOFT_CG, lineWidth: 2.0,
            shadowBlur: 44, shadowOffsetY: 18, shadowAlpha: 0.14
        )
        drawImageAspectFit(imgScene2, inTopDown: CGRect(x: cardX + 28, y: cardY + 26, width: cardW - 56, height: cardH - 52), in: ctx)
        ctx.restoreGState()

        if mode != "clean" {
            // Subtle dim on earlier bubbles once final message lands at 7.64s so last line reads effortlessly
            let oldDim: CGFloat = t >= 7.64 ? CGFloat(1.0 - 0.30 * easeOutCubic((t - 7.64) / 0.25)) : 1.0

            // Background translucent bubble "Có mẫu khác không?" at 6.30s (cleanly right side below showcase!)
            if t >= 6.30 {
                let p = easeOutCubic((t - 6.30) / 0.22)
                _ = drawChatBubble(
                    ctx, lines: ["Có mẫu khác không?"],
                    x: 984, y: 1126, alignRight: true,
                    fontSize: 26, padX: 22, padY: 14,
                    bgOverride: CGColor(red: 0.96, green: 0.93, blue: 0.89, alpha: 1.0),
                    alpha: CGFloat(p) * 0.72 * oldDim,
                    scale: CGFloat(0.90 + 0.10 * p)
                )
            }

            // 2.74s: Đổi khoen giúp chị nha. (cleanly above showcase card!)
            if t >= 2.74 {
                let p = easeOutBack((t - 2.74) / 0.22)
                _ = drawChatBubble(
                    ctx, lines: ["Đổi khoen giúp chị nha."],
                    x: 96, y: 168, fontSize: 34, padX: 28, padY: 18,
                    accentWord: "Đổi khoen",
                    alpha: CGFloat(clamp01((t - 2.74) / 0.12)) * oldDim,
                    scale: CGFloat(0.82 + 0.18 * p)
                )
            }

            // 4.26s: Viền mỏng hơn xíu. (cleanly above-right of showcase card!)
            if t >= 4.26 {
                let p = easeOutBack((t - 4.26) / 0.22)
                _ = drawChatBubble(
                    ctx, lines: ["Viền mỏng hơn xíu."],
                    x: 984, y: 274, alignRight: true, fontSize: 34, padX: 28, padY: 18,
                    accentWord: "Viền mỏng",
                    alpha: CGFloat(clamp01((t - 4.26) / 0.12)) * oldDim,
                    scale: CGFloat(0.82 + 0.18 * p)
                )
            }

            // 5.58s: Hay thử hình tròn ta? (cleanly below showcase card — zero overlap!)
            if t >= 5.58 {
                let p = easeOutBack((t - 5.58) / 0.22)
                _ = drawChatBubble(
                    ctx, lines: ["Hay thử hình tròn ta?"],
                    x: 96, y: 1022, fontSize: 34, padX: 28, padY: 18,
                    accentWord: "hình tròn",
                    alpha: CGFloat(clamp01((t - 5.58) / 0.12)) * oldDim,
                    scale: CGFloat(0.82 + 0.18 * p)
                )
            }

            // 7.16s: "À…"
            if t >= 7.16 {
                let p = easeOutBack((t - 7.16) / 0.18)
                _ = drawChatBubble(
                    ctx, lines: ["À…"],
                    x: 96, y: 1138, fontSize: 36, padX: 30, padY: 16,
                    alpha: CGFloat(clamp01((t - 7.16) / 0.10)),
                    scale: CGFloat(0.82 + 0.18 * p)
                )
            }

            // 7.64s: Final punchline bubble "Chị xem lại mẫu đầu nha" — crystal clear & prominent!
            if t >= 7.64 {
                let p = easeOutBack((t - 7.64) / 0.24)
                _ = drawChatBubble(
                    ctx, lines: ["Chị xem lại mẫu đầu nha"],
                    x: 96, y: 1254, fontSize: 40, padX: 34, padY: 24,
                    accentWord: "mẫu đầu",
                    highlightBorder: ORANGE_CG,
                    alpha: CGFloat(clamp01((t - 7.64) / 0.12)),
                    scale: CGFloat(0.82 + 0.18 * p)
                )
            }
        }
    }

    // ------------------------------------------------------------------------
    // SCENE 03 • 9.31 – 12.08s (f = 279..361): Desktop file chaos + "FINAL THỨ MẤY RỒI TA?"
    // ------------------------------------------------------------------------
    else if f <= 361 {
        drawScene3Desktop(ctx, t: t, slideOutProgress: 0.0)
        if mode != "clean" {
            let p = easeOutCubic((t - 9.31) / 0.22)
            let popPunch = t >= 10.85 ? (1.0 + 0.06 * easeOutBack((t - 10.85) / 0.22)) : 1.0
            ctx.saveGState()
            let cy: CGFloat = 225
            ctx.translateBy(x: Wf * 0.5, y: Hf - cy)
            ctx.scaleBy(x: CGFloat(popPunch), y: CGFloat(popPunch))
            ctx.translateBy(x: -Wf * 0.5, y: -(Hf - cy))
            let a = highlightedAttrStr(
                "FINAL THỨ MẤY RỒI TA?",
                accent: "FINAL",
                font: makeFont(descBlack, 56),
                baseColor: CHARCOAL_NS,
                accentColor: ORANGE_NS,
                kern: -0.6
            )
            drawTextCentered(a, cx: Wf * 0.5, cyTopDown: cy, in: ctx, alpha: CGFloat(p))
            ctx.restoreGState()
        }
    }

    // ------------------------------------------------------------------------
    // SCENE 04 • 12.08 – 15.91s (f = 362..476): Desktop pulls away -> Real Builder Drag & Drop!
    // ------------------------------------------------------------------------
    else if f <= 476 {
        // Real Live Builder underneath
        var cardRect = CGRect(x: 175, y: 236, width: 730, height: 1298)
        if let lp = livePath {
            cardRect = drawLiveBuilderCard(ctx, framePath: lp)
        }

        // Compact adjacent side-folder card peeking cleanly at right side (x=916..1052, 28px right margin!)
        if mode != "clean" && t >= 12.50 && t < 14.35 {
            let sideIn = easeOutCubic((t - 12.50) / 0.28)
            let sideOut = t > 14.07 ? easeInOutCubic((t - 14.07) / 0.25) : 0.0
            let sideAlpha = CGFloat(sideIn * (1.0 - sideOut))
            let sx: CGFloat = cardRect.maxX + 16 + CGFloat(sideOut * 140.0)
            let sy: CGFloat = cardRect.minY + 410
            fillRoundedRect(
                ctx, x: sx, y: sy, w: 136, h: 196, radius: 18,
                fill: WHITE_CG, stroke: BORDER_SOFT_CG, lineWidth: 2.0,
                shadowBlur: 22, shadowOffsetY: 10, shadowAlpha: 0.14, alpha: sideAlpha
            )
            drawTextCentered(attrStr("Logo", font: makeFont(descBold, 17), color: INK_MUTED_NS), cx: sx + 68, cyTopDown: sy + 22, in: ctx, alpha: sideAlpha)
            let picked = t >= 13.17
            drawImageAspectFit(imgMascot, inTopDown: CGRect(x: sx + 22, y: sy + 42, width: 92, height: 106), in: ctx, alpha: picked ? sideAlpha * 0.35 : sideAlpha)
            drawTextCentered(attrStr("logo.png", font: makeFont(descBold, 16), color: CHARCOAL_NS), cx: sx + 68, cyTopDown: sy + 172, in: ctx, alpha: sideAlpha)
        }

        // Translucent PNG drag ghost riding smoothly alongside the REAL OS cursor (13.17s -> 14.07s drop!)
        if t >= 13.17 && t < 14.07 {
            let u = easeInOutCubic((t - 13.17) / 0.72)
            // Mirrors exact Take 1 real OS cursor trajectory (536,405) -> (270,430) mapped into cardRect!
            let vx = 536.0 + (270.0 - 536.0) * u
            let vy = 405.0 + (430.0 - 405.0) * u
            let gx = cardRect.minX + CGFloat(vx / 540.0) * cardRect.width
            let gy = cardRect.minY + CGFloat(vy / 960.0) * cardRect.height
            let ga = CGFloat(clamp01((t - 13.17) / 0.08)) * 0.90
            fillRoundedRect(
                ctx, x: gx - 56, y: gy - 68, w: 112, h: 136, radius: 18,
                fill: CGColor(red: 1.0, green: 1.0, blue: 1.0, alpha: 0.92),
                stroke: ORANGE_CG, lineWidth: 2.5,
                shadowBlur: 22, shadowOffsetY: 10, shadowAlpha: 0.24, alpha: ga
            )
            drawImageAspectFit(imgMascot, inTopDown: CGRect(x: gx - 44, y: gy - 58, width: 88, height: 100), in: ctx, alpha: ga)
            if mode != "clean" {
                drawTextCentered(attrStr("logo.png", font: makeFont(descBold, 15), color: CHARCOAL_NS), cx: gx, cyTopDown: gy + 54, in: ctx, alpha: ga)
            }
        }

        // Top header: Full product name "INUT Keychain Builder" + "Có logo? Thử lên mẫu luôn!"
        drawTopHeader(
            ctx,
            line1: "INUT Keychain Builder",
            accentWord: "INUT",
            subTag: "Có logo? Thử lên mẫu luôn!",
            progress: (t - 12.18) / 0.25
        )

        // Slide Scene 3 Desktop card cleanly off-screen at 12.08 -> 12.56s!
        if t < 12.56 {
            drawScene3Desktop(ctx, t: 12.08, slideOutProgress: (t - 12.08) / 0.48)
        }
    }

    // ------------------------------------------------------------------------
    // SCENE 05 • 15.91 – 19.45s (f = 477..582): Viền cắt thinner + purposeful anchored zoom + green check
    // ------------------------------------------------------------------------
    else if f <= 582 {
        // Purposeful anchored macro zoom on clear mica border ONLY AFTER thin border finishes updating at 17.98s!
        // 1.78x centered squarely on the mascot contour cleanly pushes top/bottom bars out of view (zero half-cut icons!)
        var zoom: CGFloat = 1.0
        if t >= 18.02 {
            let zp = easeOutCubic((t - 18.02) / 0.44)
            zoom = 1.0 + 0.78 * CGFloat(zp)
        }
        var cardRect = CGRect(x: 180, y: 222, width: 720, height: 1280)
        if let lp = livePath {
            cardRect = drawLiveBuilderCard(ctx, framePath: lp, zoom: zoom, anchorSrcX: 540, anchorSrcY: 635)
        }

        drawTopHeader(
            ctx,
            line1: "Chỉnh viền cắt trực tiếp",
            accentWord: "viền cắt",
            subTag: "“Viền mỏng hơn xíu”",
            progress: (t - 15.91) / 0.22
        )

        // Green check badge pops cleanly inside top-right corner of zoomed macro stage once 0.5 mm border has updated (18.08s)!
        if mode != "clean" && t >= 18.08 {
            let bp = easeOutBack((t - 18.08) / 0.22)
            let ba = CGFloat(clamp01((t - 18.08) / 0.12))
            ctx.saveGState()
            let px = cardRect.maxX - 126
            let py = cardRect.minY + 56
            ctx.translateBy(x: px, y: Hf - py)
            ctx.scaleBy(x: CGFloat(0.80 + 0.20 * bp), y: CGFloat(0.80 + 0.20 * bp))
            ctx.translateBy(x: -px, y: -(Hf - py))
            drawPill(
                ctx, text: "✓ Viền 0,5 mm",
                cx: px, cy: py,
                font: makeFont(descExtraBold, 23),
                textColor: WHITE_NS,
                bg: GREEN_CG,
                padX: 20, height: 44, alpha: ba, shadowAlpha: 0.22
            )
            ctx.restoreGState()
        }
    }

    // ------------------------------------------------------------------------
    // SCENE 06 • 19.45 – 22.41s (f = 583..671): Đổi khoen (dây bi -> khoen tròn -> móc càng cua)
    // ------------------------------------------------------------------------
    else if f <= 671 {
        var cardRect = CGRect(x: 175, y: 236, width: 730, height: 1298)
        if let lp = livePath {
            cardRect = drawLiveBuilderCard(ctx, framePath: lp)
        }

        let showCheck = t >= 20.36
        drawTopHeader(
            ctx,
            line1: showCheck ? "Đổi khoen? Thử luôn ✓" : "Đổi khoen?",
            accentWord: showCheck ? "Thử luôn ✓" : "khoen?",
            subTag: t >= 21.40 ? "Móc càng cua" : (t >= 20.36 ? "Khoen tròn vàng" : "Dây bi mặc định"),
            subTagGreen: t >= 21.40,
            progress: (t - 19.45) / 0.20
        )
        _ = cardRect
    }

    // ------------------------------------------------------------------------
    // SCENE 07 • 22.41 – 26.38s (f = 672..790): Thêm -> So sánh A/B -> B to Hình tròn
    // ------------------------------------------------------------------------
    else if f <= 790 {
        if let lp = livePath {
            _ = drawLiveBuilderCard(ctx, framePath: lp)
        }

        drawTopHeader(
            ctx,
            line1: "1 LOGO • 2 PHƯƠNG ÁN",
            accentWord: "2 PHƯƠNG ÁN",
            subTag: t >= 25.43 ? "B: Khung tròn • A: Cắt theo logo" : (t >= 23.48 ? "Đã giữ mẫu A • tạo thêm mẫu B" : "Thử hình tròn?"),
            subTagGreen: t >= 25.43,
            progress: (t - 22.41) / 0.20
        )
    }

    // ------------------------------------------------------------------------
    // SCENE 08 • 26.38 – 30.12s (f = 791..902): Real Đối chiếu A/B + highlight A then B simultaneously
    // ------------------------------------------------------------------------
    else if f <= 902 {
        var cardRect = CGRect(x: 175, y: 236, width: 730, height: 1298)
        if let lp = livePath {
            cardRect = drawLiveBuilderCard(ctx, framePath: lp)
        }

        drawTopHeader(
            ctx,
            line1: "Đối chiếu A/B trực tiếp",
            accentWord: "A/B",
            subTag: "Giữ cả 2 mẫu trên cùng một màn",
            progress: (t - 26.38) / 0.20
        )

        // Synchronized sleek callouts tucked cleanly INSIDE Card A & Card B dark preview zones (zero overlap with mascot or card edges!)
        if mode != "clean" && t >= 28.21 {
            let aA = CGFloat(clamp01((t - 28.21) / 0.12))
            drawPill(
                ctx, text: "A · Cắt theo logo",
                cx: cardRect.minX + 186, cy: cardRect.minY + 286,
                font: makeFont(descExtraBold, 19),
                textColor: WHITE_NS,
                bg: ORANGE_CG,
                padX: 16, height: 36, alpha: aA, shadowAlpha: 0.20
            )
        }
        if mode != "clean" && t >= 29.05 {
            let aB = CGFloat(clamp01((t - 29.05) / 0.12))
            drawPill(
                ctx, text: "B · Khung tròn",
                cx: cardRect.minX + 174, cy: cardRect.minY + 694,
                font: makeFont(descExtraBold, 19),
                textColor: WHITE_NS,
                bg: CHARCOAL_CG,
                border: ORANGE_CG,
                padX: 16, height: 36, alpha: aB, shadowAlpha: 0.20
            )
        }
    }

    // ------------------------------------------------------------------------
    // SCENE 09 • 30.12 – 32.86s (f = 903..985):
    //   9A (30.12–30.71s, f=903..920): Real Sao chép -> Đã chép click!
    //   9B (30.71–32.86s, f=921..985): Chat with real A/B PNGs + Link chips + "Chị chọn mẫu A nhé 😍"
    // ------------------------------------------------------------------------
    else if f <= 985 {
        if f <= 920 {
            if let lp = livePath {
                _ = drawLiveBuilderCard(ctx, framePath: lp)
            }
            drawTopHeader(
                ctx,
                line1: "Sao chép link thiết kế",
                accentWord: "link thiết kế",
                subTag: t >= 30.48 ? "✓ Đã sao chép liên kết" : "Mở lại xem trực tiếp trên web",
                subTagGreen: t >= 30.48,
                progress: 1.0
            )
        } else {
            // 9B: Clean Light Editorial Chat Screen (Consultant right + Customer left)
            let pIn = easeOutCubic((t - 30.71) / 0.22)
            let cx: CGFloat = 96, cy: CGFloat = 215, cw: CGFloat = 888, ch: CGFloat = 1265
            fillRoundedRect(
                ctx, x: cx, y: cy, w: cw, h: ch, radius: 38,
                fill: CGColor(red: 1.0, green: 0.992, blue: 0.980, alpha: 0.96),
                stroke: BORDER_SOFT_CG, lineWidth: 2.0,
                shadowBlur: 42, shadowOffsetY: 16, shadowAlpha: 0.12
            )

            // Consultant message card (right-aligned, warm orange accent border) containing real A & B exported PNGs + link chips
            let mW: CGFloat = 740
            let mH: CGFloat = 720
            let mX = cx + cw - 36 - mW
            let mY = cy + 68 + CGFloat((1.0 - pIn) * 30.0)
            let mA = CGFloat(pIn)

            fillRoundedRect(
                ctx, x: mX, y: mY, w: mW, h: mH, radius: 28,
                fill: WHITE_CG, stroke: ORANGE_CG, lineWidth: 2.5,
                shadowBlur: 26, shadowOffsetY: 10, shadowAlpha: 0.12, alpha: mA
            )
            if mode != "clean" {
                drawTextLeft(
                    attrStr("Tư vấn INUT • Gửi chị 2 mẫu so sánh nhé!", font: makeFont(descExtraBold, 25), color: ORANGE_NS),
                    x: mX + 28, cyTopDown: mY + 40, in: ctx, alpha: mA
                )
            }

            // Two real exported PNG preview cards side-by-side inside the chat attachment
            let pCardW: CGFloat = 328
            let pCardH: CGFloat = 450
            let pY = mY + 76
            let leftX = mX + 28
            let rightX = leftX + pCardW + 28

            fillRoundedRect(ctx, x: leftX, y: pY, w: pCardW, h: pCardH, radius: 20, fill: CREAM_SOFT, stroke: BORDER_SOFT_CG, lineWidth: 1.5, alpha: mA)
            drawImageAspectFit(imgPngA, inTopDown: CGRect(x: leftX + 26, y: pY + 18, width: pCardW - 52, height: 356), in: ctx, alpha: mA)
            if mode != "clean" {
                drawTextCentered(attrStr("Mẫu A · Cắt theo logo", font: makeFont(descBold, 22), color: CHARCOAL_NS), cx: leftX + pCardW * 0.5, cyTopDown: pY + pCardH - 34, in: ctx, alpha: mA)
            }

            fillRoundedRect(ctx, x: rightX, y: pY, w: pCardW, h: pCardH, radius: 20, fill: CREAM_SOFT, stroke: BORDER_SOFT_CG, lineWidth: 1.5, alpha: mA)
            drawImageAspectFit(imgPngB, inTopDown: CGRect(x: rightX + 26, y: pY + 18, width: pCardW - 52, height: 356), in: ctx, alpha: mA)
            if mode != "clean" {
                drawTextCentered(attrStr("Mẫu B · Khung tròn", font: makeFont(descBold, 22), color: CHARCOAL_NS), cx: rightX + pCardW * 0.5, cyTopDown: pY + pCardH - 34, in: ctx, alpha: mA)
            }

            // Verified Link Chips (honest single-design link badges, zero token exposed!)
            if mode != "clean" {
                let chipY1 = pY + pCardH + 20
                fillRoundedRect(ctx, x: mX + 28, y: chipY1, w: mW - 56, h: 62, radius: 16, fill: ORANGE_TINT_CG, stroke: ORANGE_CG, lineWidth: 1.5, alpha: mA)
                drawTextLeft(
                    highlightedAttrStr("🔗 Mở thiết kế Mẫu A  •  inutdesign.com/builder/keychain", accent: "Mẫu A", font: makeFont(descBold, 21), baseColor: CHARCOAL_NS, accentColor: ORANGE_NS, kern: -0.3),
                    x: mX + 48, cyTopDown: chipY1 + 31, in: ctx, alpha: mA
                )

                let chipY2 = chipY1 + 74
                fillRoundedRect(ctx, x: mX + 28, y: chipY2, w: mW - 56, h: 62, radius: 16, fill: CGColor(red: 0.95, green: 0.94, blue: 0.92, alpha: 1), stroke: BORDER_SOFT_CG, lineWidth: 1.5, alpha: mA)
                drawTextLeft(
                    highlightedAttrStr("🔗 Mở thiết kế Mẫu B  •  inutdesign.com/builder/keychain", accent: "Mẫu B", font: makeFont(descBold, 21), baseColor: CHARCOAL_NS, accentColor: CHARCOAL_NS, kern: -0.3),
                    x: mX + 48, cyTopDown: chipY2 + 31, in: ctx, alpha: mA
                )
            }

            // Customer reply at 31.70s: "Chị chọn mẫu A nhé 😍"
            if mode != "clean" && t >= 31.70 {
                let rp = easeOutBack((t - 31.70) / 0.24)
                let ra = CGFloat(clamp01((t - 31.70) / 0.12))
                _ = drawChatBubble(
                    ctx,
                    lines: ["Chị chọn mẫu A nhé 😍"],
                    x: cx + 38, y: mY + mH + 46,
                    fontSize: 40, padX: 34, padY: 24,
                    accentWord: "mẫu A",
                    highlightBorder: GREEN_CG,
                    alpha: ra,
                    scale: CGFloat(0.82 + 0.18 * rp)
                )
            }
        }
    }

    // ------------------------------------------------------------------------
    // SCENE 10 • 32.86 – 35.61s (f = 986..1067):
    //   10A (32.86–34.55s, f=986..1036): "ĐÃ CHỌN MẪU A" stalls -> "À mà em ơi…" -> "Thử thêm hình trái tim nha em"
    //   10B (34.55–35.61s, f=1037..1067): Live Builder real Heart click + "Dạ, thử luôn chị!"
    // ------------------------------------------------------------------------
    else if f <= 1067 {
        if f <= 1036 {
            let cx: CGFloat = 96, cy: CGFloat = 290, cw: CGFloat = 888, ch: CGFloat = 1080
            fillRoundedRect(
                ctx, x: cx, y: cy, w: cw, h: ch, radius: 38,
                fill: CGColor(red: 1.0, green: 0.992, blue: 0.980, alpha: 0.95),
                stroke: BORDER_SOFT_CG, lineWidth: 2.0,
                shadowBlur: 40, shadowOffsetY: 16, shadowAlpha: 0.11
            )

            if mode != "clean" {
                // Celebratory stamp "✓ ĐÃ CHỌN MẪU A" that visibly stalls/freezes & dims slightly as twist hits!
                let stallFade: CGFloat = t >= 33.90 ? 0.48 : 0.92
                ctx.saveGState()
                let stampCx = Wf * 0.5
                let stampCy = cy + 160
                ctx.translateBy(x: stampCx, y: Hf - stampCy)
                ctx.rotate(by: -0.025)
                ctx.translateBy(x: -stampCx, y: -(Hf - stampCy))
                fillRoundedRect(
                    ctx, x: stampCx - 320, y: stampCy - 56, w: 640, h: 112, radius: 26,
                    fill: GREEN_TINT_CG, stroke: GREEN_CG, lineWidth: 4.5,
                    shadowBlur: 20, shadowOffsetY: 8, shadowAlpha: 0.14, alpha: stallFade
                )
                drawTextCentered(
                    attrStr("✓  ĐÃ CHỌN MẪU A", font: makeFont(descBlack, 48), color: GREEN_DARK_NS, kern: 0.8),
                    cx: stampCx, cyTopDown: stampCy, in: ctx, alpha: stallFade
                )
                ctx.restoreGState()

                // "À mà em ơi…" bubble + typing dots (32.86 -> 33.90s)
                let p1 = easeOutBack((t - 32.86) / 0.20)
                _ = drawChatBubble(
                    ctx, lines: ["À mà em ơi…"],
                    x: cx + 44, y: cy + 320, fontSize: 42, padX: 34, padY: 22,
                    alpha: CGFloat(clamp01((t - 32.86) / 0.10)),
                    scale: CGFloat(0.84 + 0.16 * p1)
                )

                if t < 33.90 {
                    drawTypingIndicator(ctx, x: cx + 44, y: cy + 454, t: t, alpha: 1.0)
                } else {
                    // 33.90s: "Thử thêm hình trái tim nha em"
                    let p2 = easeOutBack((t - 33.90) / 0.22)
                    _ = drawChatBubble(
                        ctx,
                        lines: ["Thử thêm hình trái tim", "nha em 🧡"],
                        x: cx + 44, y: cy + 454,
                        fontSize: 42, padX: 36, padY: 26,
                        accentWord: "hình trái tim",
                        highlightBorder: ORANGE_CG,
                        alpha: CGFloat(clamp01((t - 33.90) / 0.10)),
                        scale: CGFloat(0.82 + 0.18 * p2)
                    )
                }
            }
        } else {
            // 10B: Real Live Builder Heart Frame Selection!
            var cardRect = CGRect(x: 175, y: 236, width: 730, height: 1298)
            if let lp = livePath {
                cardRect = drawLiveBuilderCard(ctx, framePath: lp)
            }
            // Cheerful consultant reply header pill: "Dạ, thử luôn chị!"
            drawTopHeader(
                ctx,
                line1: "Dạ, thử luôn chị!",
                accentWord: "thử luôn",
                subTag: t >= 34.95 ? "✓ Khung trái tim — xem ngay!" : "Khung có sẵn → Trái tim",
                subTagGreen: t >= 34.95,
                progress: (t - 34.55) / 0.18
            )
            _ = cardRect
        }
    }

    // ------------------------------------------------------------------------
    // SCENE 11 • 35.61 – 39.68s (f = 1068..1190): Real Exported Trio + INUT Logo + Steady URL + CTA
    // ------------------------------------------------------------------------
    else {
        // Top Brand Lockup (strictly y >= 145!)
        if mode != "clean" {
            let bp = easeOutCubic((t - 35.61) / 0.24)
            let ba = CGFloat(bp)
            drawPill(
                ctx, text: "TÍNH NĂNG MỚI TỪ INUT",
                cx: Wf * 0.5, cy: 170,
                font: makeFont(descExtraBold, 22),
                textColor: ORANGE_NS,
                bg: ORANGE_TINT_CG,
                border: CGColor(red: 0.95, green: 0.42, blue: 0.13, alpha: 0.35),
                padX: 24, height: 42, alpha: ba, shadowAlpha: 0.0
            )
            // Official INUT logo PNG
            drawImageAspectFit(imgInutLogo, inTopDown: CGRect(x: 365, y: 214, width: 350, height: 96), in: ctx, alpha: ba)
            drawTextCentered(
                attrStr("Keychain Builder", font: makeFont(descExtraBold, 42), color: CHARCOAL_NS, kern: -0.6),
                cx: Wf * 0.5, cyTopDown: 336, in: ctx, alpha: ba
            )
        }

        // Three REAL Builder-exported PNGs (identical logo, clear mica, Móc 8 hardware) appearing left -> right!
        struct TrioItem {
            let img: CGImage
            let label: String
            let appearAt: Double
            let col: Int
        }
        let trio: [TrioItem] = [
            TrioItem(img: imgPngA, label: "Cắt theo logo", appearAt: 35.61, col: 0),
            TrioItem(img: imgPngB, label: "Khung tròn", appearAt: 36.12, col: 1),
            TrioItem(img: imgPngC, label: "Khung trái tim", appearAt: 36.62, col: 2),
        ]
        let cardW: CGFloat = 280
        let cardH: CGFloat = 468
        let gap: CGFloat = 22
        let totalW = cardW * 3 + gap * 2 // 884px -> x = 98..982 (strictly inside 90px safe margins!)
        let startX = (Wf - totalW) * 0.5
        let cardY: CGFloat = (mode == "clean") ? 640 : 418

        for item in trio {
            if t < item.appearAt { continue }
            let dt = t - item.appearAt
            let p = easeOutBack(dt / 0.28)
            let a = CGFloat(clamp01(dt / 0.14))
            let sc = CGFloat(0.84 + 0.16 * p)
            let x = startX + CGFloat(item.col) * (cardW + gap)

            ctx.saveGState()
            let midX = x + cardW * 0.5
            let midY = Hf - (cardY + cardH * 0.5)
            ctx.translateBy(x: midX, y: midY)
            ctx.scaleBy(x: sc, y: sc)
            ctx.translateBy(x: -midX, y: -midY)

            fillRoundedRect(
                ctx, x: x, y: cardY, w: cardW, h: cardH, radius: 28,
                fill: WHITE_CG,
                stroke: item.col == 2 ? ORANGE_CG : BORDER_SOFT_CG,
                lineWidth: item.col == 2 ? 2.5 : 1.5,
                shadowBlur: 32, shadowOffsetY: 14, shadowAlpha: 0.13, alpha: a
            )
            drawImageAspectFit(item.img, inTopDown: CGRect(x: x + 22, y: cardY + 20, width: cardW - 44, height: 374), in: ctx, alpha: a)

            if mode != "clean" {
                fillRoundedRect(
                    ctx, x: x + 20, y: cardY + cardH - 60, w: cardW - 40, h: 42, radius: 13,
                    fill: CREAM_SOFT, alpha: a
                )
                drawTextCentered(
                    attrStr(item.label, font: makeFont(descBold, 22), color: CHARCOAL_NS, kern: -0.2),
                    cx: x + cardW * 0.5, cyTopDown: cardY + cardH - 39, in: ctx, alpha: a
                )
            }
            ctx.restoreGState()
        }

        // CTA + ROCK-STEADY FULL URL from 36.94s continuously to the VERY LAST FRAME (39.68s)!
        // Zero movement on URL once visible! Strictly well above bottom 300px safe zone!
        if mode != "clean" && t >= 36.94 {
            let ctaA = CGFloat(clamp01((t - 36.94) / 0.14))

            // Orange CTA Pill (y = 1020..1110)
            let ctaW: CGFloat = 710
            let ctaH: CGFloat = 90
            fillRoundedRect(
                ctx, x: (Wf - ctaW) * 0.5, y: 1020, w: ctaW, h: ctaH, radius: 24,
                fill: ORANGE_CG,
                shadowBlur: 28, shadowOffsetY: 12, shadowAlpha: 0.22, alpha: ctaA
            )
            drawTextCentered(
                attrStr("Thử thiết kế móc khóa ngay", font: makeFont(descExtraBold, 38), color: WHITE_NS, kern: -0.4),
                cx: Wf * 0.5, cyTopDown: 1065, in: ctx, alpha: ctaA
            )

            // High-Contrast Rock-Steady Full URL Bar (y = 1146..1254 — completely stationary, zero drift!)
            let urlW: CGFloat = 884
            let urlH: CGFloat = 106
            let urlX = (Wf - urlW) * 0.5
            let urlY: CGFloat = 1146
            fillRoundedRect(
                ctx, x: urlX, y: urlY, w: urlW, h: urlH, radius: 24,
                fill: CHARCOAL_CG,
                shadowBlur: 30, shadowOffsetY: 12, shadowAlpha: 0.20, alpha: ctaA
            )
            // Left orange bar inside URL pill
            fillRoundedRect(ctx, x: urlX + 24, y: urlY + 26, w: 9, h: urlH - 52, radius: 4.5, fill: ORANGE_CG, alpha: ctaA)

            let urlAttr = highlightedAttrStr(
                "inutdesign.com/builder/keychain",
                accent: "/builder/keychain",
                font: makeFont(descBold, 40),
                baseColor: CREAM_NS,
                accentColor: ORANGE_BRIGHT_NS,
                kern: -0.3
            )
            drawTextCentered(urlAttr, cx: Wf * 0.5 + 10, cyTopDown: urlY + urlH * 0.5, in: ctx, alpha: ctaA)
        }
    }

    // ========================================================================
    // NON-DUPLICATE SRT SUBTITLES (ONLY in "full" mode!)
    // Strictly omits chat bubbles that already show identical spoken text!
    // Strictly positioned in y = 1550..1608 (above bottom 300px, zero UI overlap!)
    // ========================================================================
    if mode == "full" {
        if let cue = cfg.srtCues.first(where: { !$0.skipInMaster && t >= $0.start && t <= $0.end }) {
            let subFont = makeFont(descBold, 30)
            let lineH: CGFloat = 38
            let baseCenterY: CGFloat = (f >= 1068) ? 1485 : 1564
            let count = cue.lines.count
            let startY = baseCenterY - CGFloat(count - 1) * lineH * 0.5
            for (idx, lineText) in cue.lines.enumerated() {
                let a = attrStr(lineText, font: subFont, color: SUB_INK, kern: -0.3)
                drawTextCentered(a, cx: Wf * 0.5, cyTopDown: startY + CGFloat(idx) * lineH, in: ctx, alpha: 1.0)
            }
        }
    }

    guard let outImg = ctx.makeImage() else { return }
    let rep = NSBitmapImageRep(cgImage: outImg)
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
