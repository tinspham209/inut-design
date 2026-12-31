import Cocoa
import CoreGraphics
import CoreText
import Foundation

// INUT Keychain Builder V7.1 — Multi-threaded Native Compositor (Vertical 1080x1920 & Horizontal 1920x1080)
// Aesthetic: Minimal Hwee Editorial Product Showcase
// Palette: Chopstick Deep Forest Green (#1C4B2A), Warm Studio Cream (#F6F1E7), Terracotta Orange (#E65A24)
// Modes:
//   full  -> Master deliverable (editorial titles + real UI + End Card + SRT subtitles)
//   nosub -> Master deliverable without burned-in SRT subtitles
//   clean -> Clean footage + End Card artwork only (zero text titles, zero subtitles)
// Usage: compose-v71 <config.json> <full|nosub|clean> <outFramesDir>

struct SrtCue: Decodable {
    let index: Int
    let start: Double
    let end: Double
    let lines: [String]
}

struct BorderStageFix: Decodable {
    let startFrame: Int
    let dissolveStartFrame: Int
    let endFrame: Int
    let holdBeforePath: String
    let holdAfterPath: String
    let splitPx: Double // vertical: Y px in source PNG; horizontal: X px in source PNG
}

struct Point2D: Decodable {
    let x: Double
    let y: Double
}

struct DragGhostSpec: Decodable {
    let startFrame: Int
    let endFrame: Int
    let startPt: Point2D // in CSS viewport coordinates
    let endPt: Point2D
    let viewW: Double
    let viewH: Double
    let label: String
}

struct ComposeConfig: Decodable {
    let orientation: String // "vertical" | "horizontal"
    let width: Int
    let height: Int
    let fps: Double
    let totalFrames: Int
    let liveMap: [String: String]
    let borderStageFix: BorderStageFix
    let frontDragGhost: DragGhostSpec
    let backDragGhost: DragGhostSpec
    let scene3Anchor: Point2D // pixel coords in raw Builder PNG
    let scene3Zoom: Double
    let frontArtworkPng: String
    let backArtworkPng: String
    let bothFacesPng: String
    let inutBrandLogoPng: String
    let fontRegular: String
    let fontSemiBold: String
    let fontBold: String
    let fontExtraBold: String
    let fontBlack: String
    let srtCues: [SrtCue]
}

let args = CommandLine.arguments
guard args.count >= 4 else {
    fputs("Usage: compose-v71 <config.json> <full|nosub|clean> <outFramesDir>\n", stderr)
    exit(1)
}

let cfg = try JSONDecoder().decode(ComposeConfig.self, from: try Data(contentsOf: URL(fileURLWithPath: args[1])))
let mode = args[2]
let outDir = args[3]
try FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true)

let isHoriz = (cfg.orientation == "horizontal")
let W = cfg.width
let H = cfg.height
let Wf = CGFloat(W)
let Hf = CGFloat(H)
let colorSpace = CGColorSpaceCreateDeviceRGB()

// ============================================================================
// V7.1 Editorial Palette (Chopstick Dark Forest Green, Warm Cream, Terracotta Orange)
// ============================================================================
let CREAM_BG = CGColor(red: 0.9647, green: 0.9451, blue: 0.9059, alpha: 1.0)         // #F6F1E7
let CREAM_END_BG = CGColor(red: 0.9804, green: 0.9686, blue: 0.9412, alpha: 1.0)     // #FAF7F0
let WHITE_CG = CGColor(red: 1.0, green: 1.0, blue: 1.0, alpha: 1.0)
let WHITE_NS = NSColor(calibratedRed: 1.0, green: 1.0, blue: 1.0, alpha: 1.0)
let CREAM_NS = NSColor(calibratedRed: 0.9804, green: 0.9686, blue: 0.9412, alpha: 1.0)

let FOREST_CG = CGColor(red: 0.1098, green: 0.2941, blue: 0.1647, alpha: 1.0)        // #1C4B2A
let FOREST_NS = NSColor(calibratedRed: 0.1098, green: 0.2941, blue: 0.1647, alpha: 1.0)
let FOREST_DEEP_NS = NSColor(calibratedRed: 0.086, green: 0.231, blue: 0.133, alpha: 1.0)
let FOREST_MUTED_NS = NSColor(calibratedRed: 0.30, green: 0.42, blue: 0.33, alpha: 1.0)
let FOREST_BORDER_CG = CGColor(red: 0.1098, green: 0.2941, blue: 0.1647, alpha: 0.12)

let ORANGE_CG = CGColor(red: 0.9020, green: 0.3529, blue: 0.1412, alpha: 1.0)        // #E65A24
let ORANGE_NS = NSColor(calibratedRed: 0.9020, green: 0.3529, blue: 0.1412, alpha: 1.0)
let ORANGE_BRIGHT_NS = NSColor(calibratedRed: 1.0, green: 0.54, blue: 0.26, alpha: 1.0)

let SUB_PILL_BG = CGColor(red: 0.992, green: 0.980, blue: 0.955, alpha: 0.94)
let CARD_DARK_BG = CGColor(red: 0.078, green: 0.082, blue: 0.106, alpha: 1.0)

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

let imgFrontArt = loadCgImage(cfg.frontArtworkPng)!
let imgBackArt = loadCgImage(cfg.backArtworkPng)!
let imgBothFaces = loadCgImage(cfg.bothFacesPng)!
let imgInutLogo = loadCgImage(cfg.inutBrandLogoPng)!
let imgBorderBefore = loadCgImage(cfg.borderStageFix.holdBeforePath)!
let imgBorderAfter = loadCgImage(cfg.borderStageFix.holdAfterPath)!

// Easing helpers
func clamp01(_ x: Double) -> Double { max(0.0, min(1.0, x)) }
func easeOutCubic(_ t: Double) -> Double { let c = clamp01(t); return 1.0 - pow(1.0 - c, 3.0) }
func easeInOutCubic(_ t: Double) -> Double {
    let c = clamp01(t)
    return c < 0.5 ? 4.0 * c * c * c : 1.0 - pow(-2.0 * c + 2.0, 3.0) / 2.0
}
func easeOutQuint(_ t: Double) -> Double { let c = clamp01(t); return 1.0 - pow(1.0 - c, 5.0) }

func topDownRect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) -> CGRect {
    CGRect(x: x, y: Hf - y - h, width: w, height: h)
}

func fillRoundedRect(
    _ ctx: CGContext,
    x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat,
    radius: CGFloat,
    fill: CGColor,
    stroke: CGColor? = nil,
    lineWidth: CGFloat = 1.8,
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
            color: CGColor(red: 0.09, green: 0.14, blue: 0.10, alpha: shadowAlpha)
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

func drawImageAspectFit(_ img: CGImage, inTopDown rect: CGRect, in ctx: CGContext, alpha: CGFloat = 1.0, shadowAlpha: CGFloat = 0.0) {
    let iw = CGFloat(img.width)
    let ih = CGFloat(img.height)
    let scale = min(rect.width / iw, rect.height / ih)
    let dw = iw * scale
    let dh = ih * scale
    let dx = rect.origin.x + (rect.width - dw) * 0.5
    let dy = rect.origin.y + (rect.height - dh) * 0.5
    ctx.saveGState()
    ctx.setAlpha(alpha)
    if shadowAlpha > 0 {
        ctx.setShadow(
            offset: CGSize(width: 0, height: -14),
            blur: 32,
            color: CGColor(red: 0.10, green: 0.16, blue: 0.11, alpha: shadowAlpha)
        )
    }
    ctx.interpolationQuality = .high
    ctx.draw(img, in: topDownRect(dx, dy, dw, dh))
    ctx.restoreGState()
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
    kern: CGFloat = -0.7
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

func measureTextWidth(_ astr: NSAttributedString) -> CGFloat {
    let line = CTLineCreateWithAttributedString(astr)
    return CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
}

func drawTextCentered(_ astr: NSAttributedString, cx: CGFloat, cyTopDown: CGFloat, in ctx: CGContext, alpha: CGFloat = 1.0) {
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

func drawTextLeft(_ astr: NSAttributedString, x: CGFloat, cyTopDown: CGFloat, in ctx: CGContext, alpha: CGFloat = 1.0) {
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

// ============================================================================
// Studio Warm Cream Canvas (Subtle, luminous, sunlit Hwee aesthetic)
// ============================================================================
func drawEditorialBackground(_ ctx: CGContext, isEndCard: Bool = false) {
    ctx.setFillColor(isEndCard ? CREAM_END_BG : CREAM_BG)
    ctx.fill(CGRect(x: 0, y: 0, width: Wf, height: Hf))

    // Soft warm sunlit studio radial glow
    let warmGlow = [
        CGColor(red: 1.0, green: 0.992, blue: 0.968, alpha: isEndCard ? 0.65 : 0.45),
        CGColor(red: 0.965, green: 0.945, blue: 0.906, alpha: 0.0),
    ] as CFArray
    if let grad = CGGradient(colorsSpace: colorSpace, colors: warmGlow, locations: [0.0, 1.0]) {
        let center = CGPoint(x: Wf * 0.5, y: Hf * 0.58)
        ctx.drawRadialGradient(grad, startCenter: center, startRadius: 40, endCenter: center, endRadius: max(Wf, Hf) * 0.65, options: [])
    }

    // Whisper-soft subtle warm apricot tint on corner for depth (never dark, never muddy)
    let cornerTint = [
        CGColor(red: 0.96, green: 0.78, blue: 0.64, alpha: isEndCard ? 0.14 : 0.11),
        CGColor(red: 0.965, green: 0.945, blue: 0.906, alpha: 0.0),
    ] as CFArray
    if let grad2 = CGGradient(colorsSpace: colorSpace, colors: cornerTint, locations: [0.0, 1.0]) {
        let pt = isHoriz ? CGPoint(x: Wf * 0.14, y: Hf * 0.84) : CGPoint(x: Wf * 0.85, y: Hf * 0.90)
        ctx.drawRadialGradient(grad2, startCenter: pt, startRadius: 20, endCenter: pt, endRadius: 640, options: [])
    }
}

// ============================================================================
// Real Builder Window Renderer (with anti-flicker split-stage support for Scene 4!)
// ============================================================================
func drawBuilderWindow(
    _ ctx: CGContext,
    frameIdx: Int,
    framePath: String,
    cardRect: CGRect,
    zoom: CGFloat = 1.0,
    anchorSrcX: CGFloat = 540,
    anchorSrcY: CGFloat = 920,
    alpha: CGFloat = 1.0
) {
    let cgRect = topDownRect(cardRect.origin.x, cardRect.origin.y, cardRect.width, cardRect.height)
    let radius: CGFloat = isHoriz ? 26 : 32
    let roundedPath = CGPath(roundedRect: cgRect, cornerWidth: radius, cornerHeight: radius, transform: nil)

    // Refined studio drop shadow
    ctx.saveGState()
    ctx.setAlpha(alpha)
    ctx.setShadow(
        offset: CGSize(width: 0, height: -20),
        blur: 48,
        color: CGColor(red: 0.09, green: 0.15, blue: 0.11, alpha: 0.20)
    )
    ctx.setFillColor(CARD_DARK_BG)
    ctx.addPath(roundedPath)
    ctx.fillPath()
    ctx.restoreGState()

    if let img = loadCgImage(framePath) {
        let srcW = CGFloat(img.width)
        let srcH = CGFloat(img.height)
        ctx.saveGState()
        ctx.setAlpha(alpha)
        ctx.addPath(roundedPath)
        ctx.clip()
        ctx.interpolationQuality = .high

        var drawRect = cgRect
        if abs(zoom - 1.0) >= 0.001 {
            let u = anchorSrcX / srcW
            let v = anchorSrcY / srcH
            let drawW = cgRect.width * zoom
            let drawH = cgRect.height * zoom
            let targetCenterX = cgRect.minX + cgRect.width * 0.5
            let targetCenterY = cgRect.maxY - cgRect.height * 0.5
            var drawX = targetCenterX - u * drawW
            var drawY = targetCenterY - (1.0 - v) * drawH
            drawX = min(cgRect.minX, max(cgRect.maxX - drawW, drawX))
            drawY = min(cgRect.minY, max(cgRect.maxY - drawH, drawY))
            drawRect = CGRect(x: drawX, y: drawY, width: drawW, height: drawH)
        }
        ctx.draw(img, in: drawRect)

        // Scene 4 Anti-Flicker Split-Stage:
        // Keeps the REAL live slider & cursor panel moving smoothly every frame while holding the
        // REAL 3D stage steady on 2.0mm and smoothly cross-dissolving to 0.5mm on release (zero blank/flat flash!)
        let fix = cfg.borderStageFix
        if frameIdx >= fix.startFrame && frameIdx <= fix.endFrame {
            ctx.saveGState()
            let stageClip: CGRect
            if isHoriz {
                // Left 3D stage only (x < splitPx in source image)
                let splitFrac = CGFloat(fix.splitPx) / srcW
                stageClip = CGRect(x: drawRect.minX, y: drawRect.minY, width: drawRect.width * splitFrac, height: drawRect.height)
            } else {
                // Top 3D stage only (y < splitPx in top-down source image -> upper portion of CG rect)
                let splitFrac = CGFloat(fix.splitPx) / srcH
                let stageH = drawRect.height * splitFrac
                stageClip = CGRect(x: drawRect.minX, y: drawRect.maxY - stageH, width: drawRect.width, height: stageH)
            }
            ctx.clip(to: stageClip)
            ctx.draw(imgBorderBefore, in: drawRect)
            if frameIdx >= fix.dissolveStartFrame {
                let dp = easeInOutCubic(Double(frameIdx - fix.dissolveStartFrame) / Double(max(1, fix.endFrame - fix.dissolveStartFrame)))
                ctx.setAlpha(alpha * CGFloat(dp))
                ctx.draw(imgBorderAfter, in: drawRect)
            }
            ctx.restoreGState()
        }

        ctx.restoreGState()
    }

    // Crisp hairline bezel rim
    ctx.saveGState()
    ctx.setAlpha(alpha)
    ctx.addPath(roundedPath)
    ctx.setStrokeColor(CGColor(red: 0.11, green: 0.25, blue: 0.16, alpha: 0.16))
    ctx.setLineWidth(2.0)
    ctx.strokePath()
    ctx.restoreGState()
}

// ============================================================================
// Minimal Large Editorial Typography (Hwee Style: Bold, Spacious, Zero Clutter)
// ============================================================================
func drawEditorialTitle(
    _ ctx: CGContext,
    verticalLine: String,
    horizLines: [String],
    accentWord: String?,
    eyebrow: String?,
    enterProgress: Double,
    fadeOutAlpha: CGFloat = 1.0
) {
    if mode == "clean" { return }
    let p = easeOutQuint(enterProgress)
    let alpha = CGFloat(p) * fadeOutAlpha
    if alpha <= 0.005 { return }
    let slideY = CGFloat((1.0 - p) * 16.0)

    if !isHoriz {
        // VERTICAL 1080x1920: Generous clean large title centered above Builder preview (y=142..242)
        if let eb = eyebrow {
            let feb = makeFont(descBold, 21)
            drawTextCentered(attrStr(eb.uppercased(), font: feb, color: FOREST_MUTED_NS, kern: 2.2), cx: Wf * 0.5, cyTopDown: 146 + slideY * 0.6, in: ctx, alpha: alpha * 0.9)
        }
        let fSize: CGFloat = verticalLine.count > 20 ? 52 : (verticalLine.count > 16 ? 58 : 64)
        let fTitle = makeFont(descExtraBold, fSize)
        let attr = highlightedAttrStr(verticalLine, accent: accentWord, font: fTitle, baseColor: FOREST_NS, accentColor: ORANGE_NS, kern: -1.1)
        drawTextCentered(attr, cx: Wf * 0.5, cyTopDown: (eyebrow != nil ? 202 : 186) + slideY, in: ctx, alpha: alpha)

        // Minimal sleek orange hairline bar
        let barW: CGFloat = 54 * CGFloat(p)
        fillRoundedRect(ctx, x: Wf * 0.5 - barW * 0.5, y: 244, w: max(2, barW), h: 4.5, radius: 2.25, fill: ORANGE_CG, alpha: alpha * 0.92)
    } else {
        // HORIZONTAL 1920x1080: Left 32% column (x=84..590) — large crisp left-aligned editorial lockup!
        let leftX: CGFloat = 84
        // Minimal top brand eyebrow
        let fBrand = makeFont(descBold, 20)
        drawTextLeft(
            attrStr((eyebrow ?? "INUT DESIGN").uppercased(), font: fBrand, color: FOREST_MUTED_NS, kern: 2.6),
            x: leftX, cyTopDown: 118, in: ctx, alpha: alpha * 0.85
        )
        // Small terracotta accent dot beside eyebrow
        ctx.saveGState()
        ctx.setAlpha(alpha)
        ctx.setFillColor(ORANGE_CG)
        ctx.fillEllipse(in: topDownRect(leftX - 24, 113, 10, 10))
        ctx.restoreGState()

        let fSize: CGFloat = horizLines.map(\.count).max() ?? 10 > 13 ? 62 : 70
        let fTitle = makeFont(descExtraBold, fSize)
        let lineH: CGFloat = fSize * 1.18
        let blockCenterY: CGFloat = 435
        let startY = blockCenterY - CGFloat(horizLines.count - 1) * lineH * 0.5 + slideY

        for (i, lineStr) in horizLines.enumerated() {
            let a = highlightedAttrStr(lineStr, accent: accentWord, font: fTitle, baseColor: FOREST_NS, accentColor: ORANGE_NS, kern: -1.4)
            drawTextLeft(a, x: leftX, cyTopDown: startY + CGFloat(i) * lineH, in: ctx, alpha: alpha)
        }

        // Minimal sleek orange hairline bar right below headline
        let barY = startY + CGFloat(horizLines.count - 1) * lineH + fSize * 0.68
        let barW: CGFloat = 68 * CGFloat(p)
        fillRoundedRect(ctx, x: leftX, y: barY, w: max(2, barW), h: 5.5, radius: 2.75, fill: ORANGE_CG, alpha: alpha)
    }
}

// ============================================================================
// Crisp Translucent File Drag Card riding alongside REAL OS cursor (Scenes 2 & 6)
// ============================================================================
func drawDragGhostCard(
    _ ctx: CGContext,
    spec: DragGhostSpec,
    img: CGImage,
    frameIdx: Int,
    cardRect: CGRect,
    matchFromBowlAlpha: CGFloat = 0.0
) {
    guard frameIdx >= spec.startFrame && frameIdx <= spec.endFrame else { return }
    let u = easeInOutCubic(Double(frameIdx - spec.startFrame) / Double(max(1, spec.endFrame - spec.startFrame)))
    let vx = spec.startPt.x + (spec.endPt.x - spec.startPt.x) * u
    let vy = spec.startPt.y + (spec.endPt.y - spec.startPt.y) * u
    let gx = cardRect.minX + CGFloat(vx / spec.viewW) * cardRect.width
    let gy = cardRect.minY + CGFloat(vy / spec.viewH) * cardRect.height

    let enterA = clamp01(Double(frameIdx - spec.startFrame) / 3.0)
    let exitA = (frameIdx >= spec.endFrame - 2) ? clamp01(Double(spec.endFrame - frameIdx) / 2.5) : 1.0
    let a = CGFloat(max(Double(matchFromBowlAlpha), enterA) * exitA) * 0.94

    let boxW: CGFloat = isHoriz ? 186 : 166
    let boxH: CGFloat = isHoriz ? 184 : 164
    fillRoundedRect(
        ctx, x: gx - boxW * 0.5, y: gy - boxH * 0.5, w: boxW, h: boxH, radius: 20,
        fill: CGColor(red: 1.0, green: 0.992, blue: 0.976, alpha: 0.95),
        stroke: ORANGE_CG, lineWidth: 2.5,
        shadowBlur: 24, shadowOffsetY: 10, shadowAlpha: 0.25, alpha: a
    )
    drawImageAspectFit(img, inTopDown: CGRect(x: gx - boxW * 0.44, y: gy - boxH * 0.44, width: boxW * 0.88, height: boxH * 0.66), in: ctx, alpha: a)
    if mode != "clean" {
        drawTextCentered(attrStr(spec.label, font: makeFont(descBold, isHoriz ? 13.5 : 12.5), color: FOREST_NS, kern: -0.2), cx: gx, cyTopDown: gy + boxH * 0.34, in: ctx, alpha: a)
    }
}

// ============================================================================
// Bright Editorial End Card (Exact frame 675 -> 741, ROCK-STEADY zero layout change!)
// ============================================================================
func drawEndCard(_ ctx: CGContext) {
    drawEditorialBackground(ctx, isEndCard: true)

    if !isHoriz {
        // VERTICAL 1080x1920 END CARD
        // 1. Official INUT brand logo cleanly at top (y=192..286)
        if mode != "clean" {
            drawImageAspectFit(imgInutLogo, inTopDown: CGRect(x: 370, y: 192, width: 340, height: 94), in: ctx, alpha: 1.0)
        }

        // 2. Elevated bright pure-white showcase card holding REAL exported dual-face PNG
        let boxX: CGFloat = 76
        let boxY: CGFloat = mode == "clean" ? 560 : 346
        let boxW: CGFloat = 928
        let boxH: CGFloat = 688
        fillRoundedRect(
            ctx, x: boxX, y: boxY, w: boxW, h: boxH, radius: 34,
            fill: WHITE_CG,
            stroke: FOREST_BORDER_CG, lineWidth: 2.0,
            shadowBlur: 44, shadowOffsetY: 16, shadowAlpha: 0.11
        )

        // Real transparent dual-face PNG (3210x1554) generously framed inside card!
        let artRect = CGRect(x: boxX + 34, y: boxY + 52, width: boxW - 68, height: 468)
        drawImageAspectFit(imgBothFaces, inTopDown: artRect, in: ctx, alpha: 1.0, shadowAlpha: 0.14)

        // Clean minimal Trước / Sau editorial labels directly centered beneath each keychain face!
        if mode != "clean" {
            let labelY = boxY + boxH - 86
            let leftFaceCx = boxX + boxW * 0.275
            let rightFaceCx = boxX + boxW * 0.725
            let fFace = makeFont(descExtraBold, 28)

            // Subtle divider line between Trước and Sau
            ctx.saveGState()
            ctx.setFillColor(FOREST_BORDER_CG)
            ctx.fill(topDownRect(boxX + boxW * 0.5 - 1, labelY - 22, 2, 44))
            ctx.restoreGState()

            drawTextCentered(attrStr("TRƯỚC", font: fFace, color: FOREST_NS, kern: 2.4), cx: leftFaceCx, cyTopDown: labelY, in: ctx)
            drawTextCentered(attrStr("SAU", font: fFace, color: ORANGE_NS, kern: 2.4), cx: rightFaceCx, cyTopDown: labelY, in: ctx)

            // Minimal caption line above URL
            drawTextCentered(
                attrStr("Tự thiết kế 2 mặt  •  Xem trước 3D", font: makeFont(descSemiBold, 26), color: FOREST_MUTED_NS, kern: -0.2),
                cx: Wf * 0.5, cyTopDown: 1100, in: ctx
            )

            // ROCK-STEADY High-Contrast URL Bar (y=1160..1268 — strictly above subtitle & Reels safe zone!)
            let urlW: CGFloat = 908
            let urlH: CGFloat = 108
            let urlX = (Wf - urlW) * 0.5
            let urlY: CGFloat = 1160
            fillRoundedRect(
                ctx, x: urlX, y: urlY, w: urlW, h: urlH, radius: 26,
                fill: FOREST_CG,
                shadowBlur: 32, shadowOffsetY: 14, shadowAlpha: 0.18
            )
            fillRoundedRect(ctx, x: urlX + 24, y: urlY + 28, w: 8, h: urlH - 56, radius: 4, fill: ORANGE_CG)
            let urlAttr = highlightedAttrStr(
                "inutdesign.com/builder/keychain",
                accent: "/builder/keychain",
                font: makeFont(descBold, 41),
                baseColor: CREAM_NS,
                accentColor: ORANGE_BRIGHT_NS,
                kern: -0.4
            )
            drawTextCentered(urlAttr, cx: Wf * 0.5 + 8, cyTopDown: urlY + urlH * 0.5, in: ctx)
        }
    } else {
        // HORIZONTAL 1920x1080 END CARD (Flagship minimalist showcase!)
        // 1. Official INUT logo centered cleanly at top
        if mode != "clean" {
            drawImageAspectFit(imgInutLogo, inTopDown: CGRect(x: 810, y: 54, width: 300, height: 84), in: ctx, alpha: 1.0)
        }

        // 2. Wide bright pure-white showcase stage holding REAL exported dual-face PNG
        let boxX: CGFloat = 220
        let boxY: CGFloat = mode == "clean" ? 180 : 168
        let boxW: CGFloat = 1480
        let boxH: CGFloat = 608
        fillRoundedRect(
            ctx, x: boxX, y: boxY, w: boxW, h: boxH, radius: 34,
            fill: WHITE_CG,
            stroke: FOREST_BORDER_CG, lineWidth: 2.0,
            shadowBlur: 44, shadowOffsetY: 16, shadowAlpha: 0.11
        )

        let artRect = CGRect(x: boxX + 80, y: boxY + 34, width: boxW - 160, height: 458)
        drawImageAspectFit(imgBothFaces, inTopDown: artRect, in: ctx, alpha: 1.0, shadowAlpha: 0.14)

        if mode != "clean" {
            let labelY = boxY + boxH - 60
            let leftFaceCx = boxX + boxW * 0.295
            let rightFaceCx = boxX + boxW * 0.705
            let fFace = makeFont(descExtraBold, 28)

            ctx.saveGState()
            ctx.setFillColor(FOREST_BORDER_CG)
            ctx.fill(topDownRect(boxX + boxW * 0.5 - 1, labelY - 20, 2, 40))
            ctx.restoreGState()

            drawTextCentered(attrStr("TRƯỚC", font: fFace, color: FOREST_NS, kern: 2.6), cx: leftFaceCx, cyTopDown: labelY, in: ctx)
            drawTextCentered(attrStr("SAU", font: fFace, color: ORANGE_NS, kern: 2.6), cx: rightFaceCx, cyTopDown: labelY, in: ctx)

            // ROCK-STEADY High-Contrast URL Bar (y=816..908)
            let urlW: CGFloat = 880
            let urlH: CGFloat = 92
            let urlX = (Wf - urlW) * 0.5
            let urlY: CGFloat = 816
            fillRoundedRect(
                ctx, x: urlX, y: urlY, w: urlW, h: urlH, radius: 24,
                fill: FOREST_CG,
                shadowBlur: 28, shadowOffsetY: 12, shadowAlpha: 0.16
            )
            fillRoundedRect(ctx, x: urlX + 24, y: urlY + 24, w: 8, h: urlH - 48, radius: 4, fill: ORANGE_CG)
            let urlAttr = highlightedAttrStr(
                "inutdesign.com/builder/keychain",
                accent: "/builder/keychain",
                font: makeFont(descBold, 40),
                baseColor: CREAM_NS,
                accentColor: ORANGE_BRIGHT_NS,
                kern: -0.4
            )
            drawTextCentered(urlAttr, cx: Wf * 0.5 + 8, cyTopDown: urlY + urlH * 0.5, in: ctx)
        }
    }
}

// ============================================================================
// Subtitles (ONLY in "full" mode, ALWAYS strictly outside preview/artwork/URL/Reels UI!)
// ============================================================================
func drawSubtitle(_ ctx: CGContext, f: Int, t: Double) {
    guard mode == "full" else { return }
    guard let cue = cfg.srtCues.first(where: { t >= $0.start && t <= $0.end }) else { return }

    let isSpinExpanded = (f >= 461 && f <= 611)
    let isEndCard = (f >= 675)

    if !isHoriz {
        // VERTICAL: Clean centered translucent warm cream pill strictly BELOW preview card & ABOVE Reels safe zone (y <= 1620)
        let subFont = makeFont(descBold, 31)
        let lineH: CGFloat = 40
        let centerY: CGFloat = isEndCard ? 1480 : (isSpinExpanded ? 1608 : 1584)
        let attrs = cue.lines.map { attrStr($0, font: subFont, color: FOREST_DEEP_NS, kern: -0.3) }
        let maxW = attrs.map { measureTextWidth($0) }.max() ?? 100
        let pillW = min(Wf - 120, maxW + 48)
        let pillH = CGFloat(attrs.count) * lineH + 22
        fillRoundedRect(
            ctx,
            x: (Wf - pillW) * 0.5, y: centerY - pillH * 0.5, w: pillW, h: pillH, radius: 18,
            fill: SUB_PILL_BG, stroke: FOREST_BORDER_CG, lineWidth: 1.5,
            shadowBlur: 14, shadowOffsetY: 4, shadowAlpha: 0.08
        )
        let startY = centerY - CGFloat(attrs.count - 1) * lineH * 0.5
        for (i, a) in attrs.enumerated() {
            drawTextCentered(a, cx: Wf * 0.5, cyTopDown: startY + CGFloat(i) * lineH, in: ctx)
        }
    } else if !isSpinExpanded && !isEndCard {
        // HORIZONTAL (split layout): Cleanly inside LEFT 32% column at bottom-left (ZERO overlap, ZERO orphan words!)
        let leftX: CGFloat = 84
        let maxColW: CGFloat = 510
        let subFont = makeFont(descBold, 28)
        let lineH: CGFloat = 38
        // Balance any wrapped line near midpoint so no orphan single word ever sits alone on line 2!
        var wrappedLines: [String] = []
        for rawLine in cue.lines {
            if measureTextWidth(attrStr(rawLine, font: subFont, color: FOREST_DEEP_NS, kern: -0.3)) <= maxColW {
                wrappedLines.append(rawLine)
            } else {
                let words = rawLine.split(separator: " ").map(String.init)
                var bestSplit = words.count / 2
                var bestDiff: CGFloat = 99999
                for s in 1..<words.count {
                    let l1 = words[0..<s].joined(separator: " ")
                    let l2 = words[s..<words.count].joined(separator: " ")
                    let w1 = measureTextWidth(attrStr(l1, font: subFont, color: FOREST_DEEP_NS, kern: -0.3))
                    let w2 = measureTextWidth(attrStr(l2, font: subFont, color: FOREST_DEEP_NS, kern: -0.3))
                    if w1 <= maxColW && w2 <= maxColW {
                        let diff = abs(w1 - w2)
                        if diff < bestDiff {
                            bestDiff = diff
                            bestSplit = s
                        }
                    }
                }
                wrappedLines.append(words[0..<bestSplit].joined(separator: " "))
                wrappedLines.append(words[bestSplit..<words.count].joined(separator: " "))
            }
        }
        let attrs = wrappedLines.map { attrStr($0, font: subFont, color: FOREST_DEEP_NS, kern: -0.3) }
        let maxW = attrs.map { measureTextWidth($0) }.max() ?? 100
        let pillW = min(maxColW + 38, maxW + 40)
        let pillH = CGFloat(attrs.count) * lineH + 22
        let pillY: CGFloat = 955 - pillH
        fillRoundedRect(
            ctx, x: leftX - 18, y: pillY, w: pillW, h: pillH, radius: 16,
            fill: SUB_PILL_BG, stroke: FOREST_BORDER_CG, lineWidth: 1.5,
            shadowBlur: 12, shadowOffsetY: 4, shadowAlpha: 0.07
        )
        let startY = pillY + pillH * 0.5 - CGFloat(attrs.count - 1) * lineH * 0.5
        for (i, a) in attrs.enumerated() {
            drawTextLeft(a, x: leftX + 2, cyTopDown: startY + CGFloat(i) * lineH, in: ctx)
        }
    } else {
        // HORIZONTAL (expanded Scenes 7-8 OR End Card): Centered cleanly in bottom strip STRICTLY outside preview/URL!
        let subFont = makeFont(descBold, 31)
        let centerY: CGFloat = isEndCard ? 992 : 1012
        let singleLine = cue.lines.joined(separator: " ")
        let a = attrStr(singleLine, font: subFont, color: FOREST_DEEP_NS, kern: -0.3)
        let pillW = measureTextWidth(a) + 52
        let pillH: CGFloat = 58
        fillRoundedRect(
            ctx, x: (Wf - pillW) * 0.5, y: centerY - pillH * 0.5, w: pillW, h: pillH, radius: 18,
            fill: SUB_PILL_BG, stroke: FOREST_BORDER_CG, lineWidth: 1.5,
            shadowBlur: 14, shadowOffsetY: 4, shadowAlpha: 0.08
        )
        drawTextCentered(a, cx: Wf * 0.5, cyTopDown: centerY, in: ctx)
    }
}

// ============================================================================
// MASTER FRAME RENDERER (742 frames: 0..741 @ 30fps CFR)
// ============================================================================
func renderFrame(_ f: Int) {
    guard let ctx = CGContext(
        data: nil, width: W, height: H,
        bitsPerComponent: 8, bytesPerRow: W * 4,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return }

    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)
    ctx.setAllowsFontSmoothing(true)
    ctx.setShouldSmoothFonts(true)

    let t = Double(f) / cfg.fps

    // ------------------------------------------------------------------------
    // END CARD (Exact frame 675 -> 741, 22.50s -> 24.70s — ROCK-STEADY!)
    // ------------------------------------------------------------------------
    if f >= 675 {
        drawEndCard(ctx)
        drawSubtitle(ctx, f: f, t: t)
    } else {
        drawEditorialBackground(ctx, isEndCard: false)
        let livePath = cfg.liveMap[String(f)]!

        // Compute Builder card rect (normal vs expanded for Scenes 7-8)
        let normalRect: CGRect = isHoriz
            ? (mode == "clean" ? CGRect(x: 344, y: 46, width: 1232, height: 976) : CGRect(x: 650, y: 62, width: 1206, height: 955))
            : (mode == "clean" ? CGRect(x: 112, y: 170, width: 856, height: 1522) : CGRect(x: 186, y: 266, width: 708, height: 1258))

        let expandedRect: CGRect = isHoriz
            ? CGRect(x: 385, y: 38, width: 1150, height: 910)
            : CGRect(x: 132, y: 104, width: 816, height: 1450)

        var cardRect = normalRect
        var zoom: CGFloat = 1.0
        let anchorX = CGFloat(cfg.scene3Anchor.x)
        let anchorY = CGFloat(cfg.scene3Anchor.y)

        // Scene 3 (f=183..259): Purposeful macro zoom framing full noodle bowl + all 3 lines!
        if f >= 183 && f <= 259 {
            let zp = easeOutCubic(Double(f - 183) / 12.0)
            let slowDrift = Double(f - 183) / 76.0 * 0.05
            zoom = CGFloat(1.0 + (cfg.scene3Zoom - 1.0) * zp + slowDrift * zp)
        }

        // Scenes 7 & 8 (f=461..611): Smoothly expand right at start of Scene 7 (f461..f469, BEFORE spin begins!)
        // Then 100% ZERO ZOOM and ZERO SHIFT through the entire spin & hold (f470..f611)!
        if f >= 461 && f <= 611 {
            let ep = CGFloat(easeInOutCubic(Double(f - 461) / 8.0))
            cardRect = CGRect(
                x: normalRect.origin.x + (expandedRect.origin.x - normalRect.origin.x) * ep,
                y: normalRect.origin.y + (expandedRect.origin.y - normalRect.origin.y) * ep,
                width: normalRect.width + (expandedRect.width - normalRect.width) * ep,
                height: normalRect.height + (expandedRect.height - normalRect.height) * ep
            )
            zoom = 1.0
        }

        drawBuilderWindow(ctx, frameIdx: f, framePath: livePath, cardRect: cardRect, zoom: zoom, anchorSrcX: anchorX, anchorSrcY: anchorY)

        // Scene 1 -> Scene 2 Noodle Bowl Match-Cut Bridge (f=78..frontDragGhost.startFrame -> seamless handoff to real cursor!)
        if f >= 78 && f < cfg.frontDragGhost.startFrame {
            let mp = easeInOutCubic(Double(f - 78) / Double(max(1, cfg.frontDragGhost.startFrame - 78)))
            // Start anchored at noodle bowl center inside Scene 1 keychain, glide cleanly right onto the real OS cursor!
            let bowlU: CGFloat = isHoriz ? 0.30 : 0.44
            let bowlV: CGFloat = isHoriz ? 0.54 : 0.49
            let startCx = cardRect.minX + cardRect.width * bowlU
            let startCy = cardRect.minY + cardRect.height * bowlV
            let endCx = cardRect.minX + CGFloat(cfg.frontDragGhost.startPt.x / cfg.frontDragGhost.viewW) * cardRect.width
            let endCy = cardRect.minY + CGFloat(cfg.frontDragGhost.startPt.y / cfg.frontDragGhost.viewH) * cardRect.height
            let cx = startCx + (endCx - startCx) * CGFloat(mp)
            let cy = startCy + (endCy - startCy) * CGFloat(mp)
            let boxW: CGFloat = (isHoriz ? 260 : 230) - CGFloat(mp) * (isHoriz ? 74 : 64)
            let boxH: CGFloat = boxW * 0.99
            let alpha = CGFloat(clamp01(mp * 1.4)) * 0.94
            fillRoundedRect(
                ctx, x: cx - boxW * 0.5, y: cy - boxH * 0.5, w: boxW, h: boxH, radius: 22,
                fill: CGColor(red: 1.0, green: 0.992, blue: 0.976, alpha: 0.95),
                stroke: ORANGE_CG, lineWidth: 2.5,
                shadowBlur: 24, shadowOffsetY: 10, shadowAlpha: 0.22, alpha: alpha
            )
            drawImageAspectFit(imgFrontArt, inTopDown: CGRect(x: cx - boxW * 0.44, y: cy - boxH * 0.44, width: boxW * 0.88, height: boxH * 0.66), in: ctx, alpha: alpha)
            if mode != "clean" && f >= 87 {
                drawTextCentered(attrStr(cfg.frontDragGhost.label, font: makeFont(descBold, isHoriz ? 13.5 : 12.5), color: FOREST_NS, kern: -0.2), cx: cx, cyTopDown: cy + boxH * 0.34, in: ctx, alpha: alpha)
            }
        }

        // Scene 2: Real-cursor drag ghost carrying anngonnguky1.webp into empty Builder!
        if f >= cfg.frontDragGhost.startFrame && f <= cfg.frontDragGhost.endFrame {
            drawDragGhostCard(ctx, spec: cfg.frontDragGhost, img: imgFrontArt, frameIdx: f, cardRect: cardRect, matchFromBowlAlpha: f < cfg.frontDragGhost.startFrame + 3 ? 0.94 : 0.0)
        }

        // Scene 6: Real-cursor drag ghost carrying anngonnguky2.webp into Ảnh riêng dropzone (zero OS file picker!)
        if f >= cfg.backDragGhost.startFrame && f <= cfg.backDragGhost.endFrame {
            drawDragGhostCard(ctx, spec: cfg.backDragGhost, img: imgBackArt, frameIdx: f, cardRect: cardRect)
        }

        // Editorial Scene Headlines (NEVER drawn in Scenes 7 & 8!)
        if f <= 86 {
            drawEditorialTitle(
                ctx,
                verticalLine: "Lật lại thì sao?",
                horizLines: ["Lật lại", "thì sao?"],
                accentWord: "thì sao?",
                eyebrow: "Móc khóa mica 2 mặt",
                enterProgress: 1.0 // Frame 0 immediately shows full crisp hook headline (ideal Reels cover frame!)
            )
        } else if f <= 182 {
            drawEditorialTitle(
                ctx,
                verticalLine: "INUT Keychain Builder",
                horizLines: ["INUT", "Keychain", "Builder"],
                accentWord: "INUT",
                eyebrow: "Tự thiết kế trực tiếp",
                enterProgress: Double(f - 87) / 8.0
            )
        } else if f <= 259 {
            drawEditorialTitle(
                ctx,
                verticalLine: "Mặt trước",
                horizLines: ["Mặt trước"],
                accentWord: "trước",
                eyebrow: "Giữ trọn bố cục",
                enterProgress: Double(f - 183) / 8.0
            )
        } else if f <= 319 {
            drawEditorialTitle(
                ctx,
                verticalLine: "Chỉnh viền",
                horizLines: ["Chỉnh viền"],
                accentWord: "viền",
                eyebrow: "Viền cắt mica",
                enterProgress: Double(f - 260) / 8.0
            )
        } else if f <= 365 {
            drawEditorialTitle(
                ctx,
                verticalLine: "Đổi khoen",
                horizLines: ["Đổi khoen"],
                accentWord: "khoen",
                eyebrow: "Giữ cùng tâm lỗ",
                enterProgress: Double(f - 320) / 8.0
            )
        } else if f <= 460 {
            drawEditorialTitle(
                ctx,
                verticalLine: "Ảnh riêng cho mặt sau",
                horizLines: ["Ảnh riêng", "cho mặt sau"],
                accentWord: "mặt sau",
                eyebrow: "Bản dàn riêng mặt sau",
                enterProgress: Double(f - 366) / 8.0
            )
        } else if f <= 611 {
            // SCENES 7 & 8: HEADLINE HIDDEN! Preview expanded, ONLY subtitles outside preview!
        } else {
            // SCENE 9 (f=612..674): Export Cả 2 mặt -> Xuất PNG
            drawEditorialTitle(
                ctx,
                verticalLine: "Hai mặt. Một móc khóa.",
                horizLines: ["Hai mặt.", "Một móc khóa."],
                accentWord: "Một móc khóa.",
                eyebrow: "Xuất ảnh xem lại",
                enterProgress: Double(f - 612) / 8.0
            )
        }

        drawSubtitle(ctx, f: f, t: t)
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
print("Rendered \(cfg.totalFrames) frames (\(cfg.orientation)/\(mode) \(W)x\(H)) in \(String(format: "%.2f", elapsed))s -> \(outDir)")
