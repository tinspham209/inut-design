import Foundation
import CoreGraphics
import AppKit

// V6 macOS Real OS Cursor & Input Helper
// Supports:
//   m x y          -> move cursor smoothly (mouseMoved CGEvent + warp)
//   d x y          -> leftMouseDown CGEvent at (x, y)
//   g x y          -> leftMouseDragged CGEvent at (x, y)
//   u x y          -> leftMouseUp CGEvent at (x, y)
//   clip /path     -> copy PNG data to macOS NSPasteboard
//   check          -> print AXIsProcessTrusted status
//   q              -> quit
CGAssociateMouseAndMouseCursorPosition(1)
setbuf(stdout, nil)

func postMouse(_ type: CGEventType, x: Double, y: Double) {
    let pt = CGPoint(x: x, y: y)
    CGWarpMouseCursorPosition(pt)
    CGAssociateMouseAndMouseCursorPosition(1)
    if let ev = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: pt, mouseButton: .left) {
        ev.post(tap: .cghidEventTap)
    }
}

while let line = readLine() {
    let parts = line.split(separator: " ", maxSplits: 2)
    guard let cmd = parts.first else { continue }
    if cmd == "check" {
        print("AX_TRUSTED \(AXIsProcessTrusted())")
    } else if cmd == "m", parts.count >= 3, let x = Double(parts[1]), let y = Double(parts[2]) {
        postMouse(.mouseMoved, x: x, y: y)
    } else if cmd == "d", parts.count >= 3, let x = Double(parts[1]), let y = Double(parts[2]) {
        postMouse(.leftMouseDown, x: x, y: y)
    } else if cmd == "g", parts.count >= 3, let x = Double(parts[1]), let y = Double(parts[2]) {
        postMouse(.leftMouseDragged, x: x, y: y)
    } else if cmd == "u", parts.count >= 3, let x = Double(parts[1]), let y = Double(parts[2]) {
        postMouse(.leftMouseUp, x: x, y: y)
    } else if cmd == "w", parts.count >= 3, let x = Double(parts[1]), let y = Double(parts[2]) {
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
