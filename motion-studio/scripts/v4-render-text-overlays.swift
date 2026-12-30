import Cocoa
import Foundation

// Usage: v4-render-text-overlays <spec.json> <outDir>
struct OverlaySpec: Decodable {
    let id: String
    let lines: [String]
    let yCenter: CGFloat
    let fontSize: CGFloat
    let kind: String // "sub" | "cta"
}

let args = CommandLine.arguments
guard args.count >= 3 else {
    fputs("Usage: v4-render-text-overlays <spec.json> <outDir>\n", stderr)
    exit(1)
}

let specData = try Data(contentsOf: URL(fileURLWithPath: args[1]))
let specs = try JSONDecoder().decode([OverlaySpec].self, from: specData)
let outDir = args[2]
try FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true)

let W: CGFloat = 1080
let H: CGFloat = 1920

for item in specs {
    let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: Int(W),
        pixelsHigh: Int(H),
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    )!
    rep.size = NSSize(width: W, height: H)

    NSGraphicsContext.saveGraphicsState()
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.current = ctx
    let cg = ctx.cgContext
    cg.setAllowsAntialiasing(true)
    cg.setShouldAntialias(true)
    cg.setAllowsFontSmoothing(true)
    cg.setShouldSmoothFonts(true)

    // Clear transparent canvas
    cg.clear(CGRect(x: 0, y: 0, width: W, height: H))

    // Note: NSGraphicsContext origin is bottom-left; convert top-down yCenter to bottom-up
    let para = NSMutableParagraphStyle()
    para.alignment = .center
    para.lineSpacing = item.kind == "cta" ? 10 : 8

    if item.kind == "cta" {
        let titleFont = NSFont.systemFont(ofSize: item.fontSize, weight: .bold)
        let urlFont = NSFont.systemFont(ofSize: item.fontSize - 2, weight: .heavy)

        let titleShadow = NSShadow()
        titleShadow.shadowColor = NSColor(calibratedWhite: 0, alpha: 0.72)
        titleShadow.shadowBlurRadius = 10
        titleShadow.shadowOffset = NSSize(width: 0, height: -2)

        let titleStr = NSAttributedString(
            string: item.lines[0],
            attributes: [
                .font: titleFont,
                .foregroundColor: NSColor(calibratedWhite: 0.98, alpha: 1.0),
                .paragraphStyle: para,
                .shadow: titleShadow,
            ]
        )
        let urlStr = NSAttributedString(
            string: item.lines.count > 1 ? item.lines[1] : "",
            attributes: [
                .font: urlFont,
                .foregroundColor: NSColor(calibratedRed: 0.957, green: 0.478, blue: 0.157, alpha: 1.0), // #F47A28 INUT Orange
                .paragraphStyle: para,
                .shadow: titleShadow,
            ]
        )

        let tSize = titleStr.boundingRect(with: NSSize(width: 920, height: 200), options: [.usesLineFragmentOrigin]).size
        let uSize = urlStr.boundingRect(with: NSSize(width: 920, height: 200), options: [.usesLineFragmentOrigin]).size
        let gap: CGFloat = 10
        let totalH = ceil(tSize.height) + gap + ceil(uSize.height)
        let topYFromTop = item.yCenter - totalH / 2.0

        // Draw title (top) and URL (bottom) — NO fake button box per Section 06
        let titleBottom = H - (topYFromTop + ceil(tSize.height))
        let urlBottom = H - (topYFromTop + totalH)

        // Subtle soft dark backdrop gradient strip ONLY behind text for readability on any frame
        let padX: CGFloat = 34
        let padY: CGFloat = 18
        let bgW = max(ceil(tSize.width), ceil(uSize.width)) + padX * 2
        let bgH = totalH + padY * 2
        let bgRect = CGRect(x: (W - bgW) / 2.0, y: H - (item.yCenter + bgH / 2.0), width: bgW, height: bgH)
        let path = NSBezierPath(roundedRect: bgRect, xRadius: 18, yRadius: 18)
        NSColor(calibratedRed: 0.08, green: 0.086, blue: 0.106, alpha: 0.84).setFill()
        path.fill()

        titleStr.draw(in: CGRect(x: 60, y: titleBottom, width: W - 120, height: ceil(tSize.height) + 8))
        urlStr.draw(in: CGRect(x: 60, y: urlBottom, width: W - 120, height: ceil(uSize.height) + 8))
    } else {
        // Subtitle: single clean sans-serif family, max 2 short lines, high contrast, safe margins
        let font = NSFont.systemFont(ofSize: item.fontSize, weight: .bold)
        let fullText = item.lines.joined(separator: "\n")

        let shadow = NSShadow()
        shadow.shadowColor = NSColor(calibratedWhite: 0, alpha: 0.8)
        shadow.shadowBlurRadius = 8
        shadow.shadowOffset = NSSize(width: 0, height: -2)

        let attrStr = NSAttributedString(
            string: fullText,
            attributes: [
                .font: font,
                .foregroundColor: NSColor(calibratedWhite: 0.99, alpha: 1.0),
                .paragraphStyle: para,
                .shadow: shadow,
            ]
        )

        // Keep away from right edge (80px left, 100px right safe margin)
        let maxTextW: CGFloat = 860
        let measured = attrStr.boundingRect(with: NSSize(width: maxTextW, height: 300), options: [.usesLineFragmentOrigin]).size
        let textW = ceil(measured.width)
        let textH = ceil(measured.height)

        let padX: CGFloat = 28
        let padY: CGFloat = 14
        let pillW = textW + padX * 2
        let pillH = textH + padY * 2
        let centerX: CGFloat = W / 2.0 - 12 // slightly left-biased away from right Reels UI buttons
        let pillRect = CGRect(
            x: centerX - pillW / 2.0,
            y: H - (item.yCenter + pillH / 2.0),
            width: pillW,
            height: pillH
        )
        let pill = NSBezierPath(roundedRect: pillRect, xRadius: 16, yRadius: 16)
        NSColor(calibratedRed: 0.06, green: 0.065, blue: 0.085, alpha: 0.82).setFill()
        pill.fill()

        let textRect = CGRect(
            x: centerX - maxTextW / 2.0,
            y: H - (item.yCenter + textH / 2.0) - 2,
            width: maxTextW,
            height: textH + 8
        )
        attrStr.draw(in: textRect)
    }

    NSGraphicsContext.restoreGraphicsState()

    let pngData = rep.representation(using: .png, properties: [:])!
    let outPath = (outDir as NSString).appendingPathComponent("\(item.id).png")
    try pngData.write(to: URL(fileURLWithPath: outPath))
}
print("Rendered \(specs.count) text overlays into \(outDir)")
