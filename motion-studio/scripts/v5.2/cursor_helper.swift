import Foundation
import CoreGraphics
import AppKit

// Keep cursor associated and respond immediately to stdin commands:
// "m x y" -> move cursor to (x, y)
// "clip /path/to/file.png" -> copy PNG data to macOS clipboard
CGAssociateMouseAndMouseCursorPosition(1)
setbuf(stdout, nil)

while let line = readLine() {
    let parts = line.split(separator: " ", maxSplits: 2)
    guard let cmd = parts.first else { continue }
    if cmd == "m", parts.count >= 3, let x = Double(parts[1]), let y = Double(parts[2]) {
        CGWarpMouseCursorPosition(CGPoint(x: x, y: y))
        CGAssociateMouseAndMouseCursorPosition(1)
    } else if cmd == "clip", parts.count >= 2 {
        let path = String(line.dropFirst(5))
        if let data = try? Data(contentsOf: URL(fileURLWithPath: path)) {
            let pb = NSPasteboard.general
            pb.clearContents()
            let ok = pb.setData(data, forType: .png)
            print("CLIP_OK \(ok)")
        } else {
            print("CLIP_ERR")
        }
    } else if cmd == "q" {
        break
    }
}
