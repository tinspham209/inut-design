import Cocoa
import CoreGraphics
import CoreText
import Foundation

// Usage: swift generate-artworks.swift <srcFrontPng> <fontBoldTtf> <fontBlackTtf> <outFrontPng> <outBackPng>
let args = CommandLine.arguments
guard args.count >= 6 else {
    fputs("Usage: generate-artworks <srcFrontPng> <fontBoldTtf> <fontBlackTtf> <outFrontPng> <outBackPng>\n", stderr)
    exit(1)
}

let srcPath = args[1]
let fontBoldPath = args[2]
let fontBlackPath = args[3]
let outFrontPath = args[4]
let outBackPath = args[5]

func loadCustomFont(path: String, size: CGFloat) -> CTFont {
    let url = URL(fileURLWithPath: path) as CFURL
    let descs = CTFontManagerCreateFontDescriptorsFromURL(url) as! [CTFontDescriptor]
    return CTFontCreateWithFontDescriptor(descs[0], size, nil)
}

guard let srcData = try? Data(contentsOf: URL(fileURLWithPath: srcPath)),
      let srcProvider = CGDataProvider(data: srcData as CFData),
      let srcImage = CGImage(pngDataProviderSource: srcProvider, decode: nil, shouldInterpolate: true, intent: .defaultIntent) else {
    fputs("Failed to load source PNG: \(srcPath)\n", stderr)
    exit(1)
}

let srcW = srcImage.width
let srcH = srcImage.height

// Render source to RGBA8 buffer to measure exact tight alpha bounds (alpha > 16)
var srcBuf = [UInt8](repeating: 0, count: srcW * srcH * 4)
let colorSpace = CGColorSpaceCreateDeviceRGB()
guard let readCtx = CGContext(
    data: &srcBuf,
    width: srcW,
    height: srcH,
    bitsPerComponent: 8,
    bytesPerRow: srcW * 4,
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
) else {
    fputs("Failed to create read context\n", stderr)
    exit(1)
}
readCtx.draw(srcImage, in: CGRect(x: 0, y: 0, width: srcW, height: srcH))

var minX = srcW, minY = srcH, maxX = -1, maxY = -1
for y in 0..<srcH {
    for x in 0..<srcW {
        let a = srcBuf[(y * srcW + x) * 4 + 3]
        if a > 16 {
            if x < minX { minX = x }
            if x > maxX { maxX = x }
            if y < minY { minY = y }
            if y > maxY { maxY = y }
        }
    }
}

let cropW = maxX - minX + 1
let cropH = maxY - minY + 1
print("Source \(srcW)x\(srcH) -> tight bbox (\(minX),\(minY)) \(cropW)x\(cropH)")

// 1. Export tight-cropped Front A (exact silhouette, zero extra padding/border/ring/shadow)
guard let croppedFront = srcImage.cropping(to: CGRect(x: minX, y: minY, width: cropW, height: cropH)) else {
    fputs("Failed to crop front image\n", stderr)
    exit(1)
}

func savePng(_ image: CGImage, to path: String) throws {
    let rep = NSBitmapImageRep(cgImage: image)
    guard let data = rep.representation(using: .png, properties: [:]) else {
        throw NSError(domain: "png", code: 1)
    }
    try data.write(to: URL(fileURLWithPath: path))
}

try savePng(croppedFront, to: outFrontPath)
print("Saved Front A: \(outFrontPath) (\(cropW)x\(cropH))")

// 2. Build exact mirrored alpha mask for Back B (flipX of Front A so 180° flip aligns 100%)
var frontCropBuf = [UInt8](repeating: 0, count: cropW * cropH * 4)
guard let fcCtx = CGContext(
    data: &frontCropBuf,
    width: cropW,
    height: cropH,
    bitsPerComponent: 8,
    bytesPerRow: cropW * 4,
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
) else { exit(1) }
fcCtx.draw(croppedFront, in: CGRect(x: 0, y: 0, width: cropW, height: cropH))

var backAlpha = [UInt8](repeating: 0, count: cropW * cropH)
for y in 0..<cropH {
    for x in 0..<cropW {
        let srcX = cropW - 1 - x
        backAlpha[y * cropW + x] = frontCropBuf[(y * cropW + srcX) * 4 + 3]
    }
}

// Compute inner distance band (simple BFS distance transform from transparent pixels) for a crisp inner contour accent
let INF = 9999
var dist = [Int](repeating: INF, count: cropW * cropH)
var queue = [Int]()
queue.reserveCapacity(cropW * cropH)
for y in 0..<cropH {
    for x in 0..<cropW {
        let idx = y * cropW + x
        if backAlpha[idx] < 128 || x == 0 || y == 0 || x == cropW - 1 || y == cropH - 1 {
            dist[idx] = 0
            queue.append(idx)
        }
    }
}
var head = 0
let dx4 = [-1, 1, 0, 0]
let dy4 = [0, 0, -1, 1]
while head < queue.count {
    let idx = queue[head]
    head += 1
    let d = dist[idx]
    if d >= 44 { continue }
    let x = idx % cropW
    let y = idx / cropW
    for k in 0..<4 {
        let nx = x + dx4[k]
        let ny = y + dy4[k]
        if nx >= 0 && nx < cropW && ny >= 0 && ny < cropH {
            let nIdx = ny * cropW + nx
            if dist[nIdx] > d + 1 {
                dist[nIdx] = d + 1
                queue.append(nIdx)
            }
        }
    }
}

// Find the widest interior band (250px tall) that is 100% solid (with >= 32px distance from edge)
var bestBandTopY = Int(Double(cropH) * 0.25)
var bestLeft = 0
var bestRight = 0
var bestSpan = 0
let probeH = 210
for topY in Int(Double(cropH) * 0.18)...Int(Double(cropH) * 0.52) {
    // Column x is valid if every pixel in [topY .. topY+probeH] has dist >= 28
    var curStart = -1
    for x in 0..<cropW {
        var colOk = true
        for y in topY..<(topY + probeH) {
            if dist[y * cropW + x] < 28 {
                colOk = false
                break
            }
        }
        if colOk && curStart == -1 { curStart = x }
        if (!colOk || x == cropW - 1) && curStart != -1 {
            let end = colOk ? x : x - 1
            let span = end - curStart + 1
            if span > bestSpan {
                bestSpan = span
                bestBandTopY = topY
                bestLeft = curStart
                bestRight = end
            }
            curStart = -1
        }
    }
}
let textCenterX = CGFloat(bestLeft + bestRight) / 2.0
let bandCenterYTopDown = CGFloat(bestBandTopY) + CGFloat(probeH) / 2.0
print("Best 100% solid interior box: topY=\(bestBandTopY), centerY=\(bandCenterYTopDown), x=\(bestLeft)..\(bestRight) (span=\(bestSpan)px, centerX=\(textCenterX))")

// Render Back B artwork onto full canvas first, then apply exact backAlpha mask
let W = CGFloat(cropW)
let H = CGFloat(cropH)
var backBuf = [UInt8](repeating: 0, count: cropW * cropH * 4)
guard let bCtx = CGContext(
    data: &backBuf,
    width: cropW,
    height: cropH,
    bitsPerComponent: 8,
    bytesPerRow: cropW * 4,
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
) else { exit(1) }

bCtx.setAllowsAntialiasing(true)
bCtx.setShouldAntialias(true)
bCtx.setAllowsFontSmoothing(true)
bCtx.setShouldSmoothFonts(true)

// Base vibrant INUT Orange gradient (high contrast vs dark/RGB front mascot & dark Builder stage)
let gradColors = [
    CGColor(red: 1.00, green: 0.49, blue: 0.19, alpha: 1.0), // #FF7D30
    CGColor(red: 0.953, green: 0.420, blue: 0.129, alpha: 1.0), // #F36B21
    CGColor(red: 0.84, green: 0.31, blue: 0.06, alpha: 1.0), // #D64F0F
] as CFArray
let grad = CGGradient(colorsSpace: colorSpace, colors: gradColors, locations: [0.0, 0.52, 1.0])!
bCtx.drawLinearGradient(grad, start: CGPoint(x: 0, y: H), end: CGPoint(x: W, y: 0), options: [])

// Bold contrasting diagonal graphic stripes (warm cream tint)
bCtx.saveGState()
let stripeSpacing: CGFloat = 68
let stripeW: CGFloat = 24
bCtx.setFillColor(CGColor(red: 1.0, green: 0.96, blue: 0.90, alpha: 0.14))
var sx: CGFloat = -H
while sx < W + H {
    let path = CGMutablePath()
    path.move(to: CGPoint(x: sx, y: 0))
    path.addLine(to: CGPoint(x: sx + stripeW, y: 0))
    path.addLine(to: CGPoint(x: sx + stripeW + H * 0.65, y: H))
    path.addLine(to: CGPoint(x: sx + H * 0.65, y: H))
    path.closeSubpath()
    bCtx.addPath(path)
    bCtx.fillPath()
    sx += stripeSpacing
}
bCtx.restoreGState()

// Subtle geometric halftone dot grid for tactile print/sticker workshop vibe
bCtx.saveGState()
bCtx.setFillColor(CGColor(red: 0.09, green: 0.09, blue: 0.09, alpha: 0.13))
let dotStep: CGFloat = 38
var dy: CGFloat = 18
while dy < H {
    var dx: CGFloat = 18
    while dx < W {
        let r: CGFloat = 5.5
        bCtx.fillEllipse(in: CGRect(x: dx - r, y: dy - r, width: r * 2, height: r * 2))
        dx += dotStep
    }
    dy += dotStep
}
bCtx.restoreGState()

// Bold Charcoal (#171717) graphic center ribbon band aligned to the 100% solid interior head/ear span
let bandCenterY = H - bandCenterYTopDown
let bandH: CGFloat = 290
let bandRect = CGRect(x: 0, y: bandCenterY - bandH / 2.0, width: W, height: bandH)

// Cream crisp border lines above & below dark ribbon
bCtx.setFillColor(CGColor(red: 1.0, green: 0.961, blue: 0.902, alpha: 1.0)) // #FFF5E6
bCtx.fill(CGRect(x: 0, y: bandRect.minY - 14, width: W, height: bandH + 28))

// Dark charcoal band (#171717)
bCtx.setFillColor(CGColor(red: 0.09, green: 0.09, blue: 0.09, alpha: 1.0))
bCtx.fill(bandRect)

func drawCenteredText(_ text: String, attrs: [NSAttributedString.Key: Any], centerX: CGFloat, centerY: CGFloat, in ctx: CGContext) {
    let astr = NSAttributedString(string: text, attributes: attrs)
    let line = CTLineCreateWithAttributedString(astr)
    let bounds = CTLineGetBoundsWithOptions(line, .useOpticalBounds)
    ctx.saveGState()
    ctx.textMatrix = .identity
    ctx.textPosition = CGPoint(x: centerX - bounds.midX, y: centerY - bounds.midY)
    CTLineDraw(line, ctx)
    ctx.restoreGState()
}

// Compute font size that fits comfortably inside bestSpan * 0.88 so EVERY letter has generous solid margin!
let maxTextW = CGFloat(bestSpan) * 0.88
var fontSize: CGFloat = 190
while fontSize > 90 {
    let testFont = loadCustomFont(path: fontBlackPath, size: fontSize)
    let testStr = NSAttributedString(string: "INUT", attributes: [.font: testFont, .kern: 6.0])
    let testBounds = CTLineGetBoundsWithOptions(CTLineCreateWithAttributedString(testStr), .useOpticalBounds)
    if testBounds.width <= maxTextW { break }
    fontSize -= 6
}
print("Selected INUT fontSize=\(fontSize) (maxTextW=\(maxTextW))")

let inutFont = loadCustomFont(path: fontBlackPath, size: fontSize)
let inutShadowAttrs: [NSAttributedString.Key: Any] = [
    .font: inutFont,
    .foregroundColor: NSColor(calibratedRed: 0.953, green: 0.420, blue: 0.129, alpha: 1.0), // #F36B21 offset shadow
    .kern: 6.0,
]
let inutMainAttrs: [NSAttributedString.Key: Any] = [
    .font: inutFont,
    .foregroundColor: NSColor(calibratedRed: 1.0, green: 0.961, blue: 0.902, alpha: 1.0), // #FFF5E6
    .kern: 6.0,
]
drawCenteredText("INUT", attrs: inutShadowAttrs, centerX: textCenterX + 6, centerY: bandCenterY + 22 - 6, in: bCtx)
drawCenteredText("INUT", attrs: inutMainAttrs, centerX: textCenterX, centerY: bandCenterY + 22, in: bCtx)

// Crisp RGB/Cream brand bar + "DESIGN" sublabel cleanly inside the solid band
let barY = bandCenterY - 78
let barTotalW: CGFloat = min(310, maxTextW * 0.72)
let segW = barTotalW / 3.0
let barH: CGFloat = 12
let barX0 = textCenterX - barTotalW / 2.0
bCtx.setFillColor(CGColor(red: 0.953, green: 0.420, blue: 0.129, alpha: 1.0)) // Orange
bCtx.fill(CGRect(x: barX0, y: barY, width: segW - 6, height: barH))
bCtx.setFillColor(CGColor(red: 1.0, green: 0.961, blue: 0.902, alpha: 1.0)) // Cream
bCtx.fill(CGRect(x: barX0 + segW, y: barY, width: segW - 6, height: barH))
bCtx.setFillColor(CGColor(red: 0.18, green: 0.72, blue: 0.98, alpha: 1.0)) // Cyan
bCtx.fill(CGRect(x: barX0 + segW * 2, y: barY, width: segW, height: barH))

let designFont = loadCustomFont(path: fontBoldPath, size: 36)
let designAttrs: [NSAttributedString.Key: Any] = [
    .font: designFont,
    .foregroundColor: NSColor(calibratedRed: 1.0, green: 0.961, blue: 0.902, alpha: 0.94),
    .kern: 12.0,
]
drawCenteredText("DESIGN", attrs: designAttrs, centerX: textCenterX, centerY: bandCenterY - 108, in: bCtx)

// Subtle decorative diagonal corner bars in lower torso for rich print contrast
bCtx.setFillColor(CGColor(red: 0.09, green: 0.09, blue: 0.09, alpha: 0.20))
bCtx.fill(CGRect(x: 0, y: bandRect.minY - 56, width: W, height: 12))
bCtx.fill(CGRect(x: 0, y: bandRect.maxY + 44, width: W, height: 12))

// Apply crisp inner contour highlight (14..26px inside silhouette) AND exact backAlpha mask
// Note: backBuf rows are top-to-bottom in memory for CGContext! Let's verify row orientation:
// In CGContext, memory row 0 corresponds to TOP of image (y=0 in top-down).
for y in 0..<cropH {
    for x in 0..<cropW {
        let pIdx = y * cropW + x
        let a = backAlpha[pIdx]
        let bIdx = pIdx * 4
        if a == 0 {
            backBuf[bIdx + 0] = 0
            backBuf[bIdx + 1] = 0
            backBuf[bIdx + 2] = 0
            backBuf[bIdx + 3] = 0
            continue
        }
        // Subtle cream inner stroke at distance 14..24px from edge for sleek sticker/badge finish (never outside silhouette!)
        let d = dist[pIdx]
        var r = Double(backBuf[bIdx + 0])
        var g = Double(backBuf[bIdx + 1])
        var b = Double(backBuf[bIdx + 2])
        if d >= 14 && d <= 23 {
            // Blend 75% cream #FFF5E6
            r = r * 0.25 + 255.0 * 0.75
            g = g * 0.25 + 245.0 * 0.75
            b = b * 0.25 + 230.0 * 0.75
        } else if d < 14 {
            // Crisp dark charcoal rim 0..13px so edge pops clearly inside clear mica!
            r = r * 0.15 + 23.0 * 0.85
            g = g * 0.15 + 23.0 * 0.85
            b = b * 0.15 + 23.0 * 0.85
        }
        let af = Double(a) / 255.0
        // Premultiply by alpha
        backBuf[bIdx + 0] = UInt8(min(255, max(0, round(r * af))))
        backBuf[bIdx + 1] = UInt8(min(255, max(0, round(g * af))))
        backBuf[bIdx + 2] = UInt8(min(255, max(0, round(b * af))))
        backBuf[bIdx + 3] = a
    }
}

guard let outBackImg = bCtx.makeImage() else {
    fputs("Failed to make back image\n", stderr)
    exit(1)
}
try savePng(outBackImg, to: outBackPath)
print("Saved Back B: \(outBackPath) (\(cropW)x\(cropH))")
