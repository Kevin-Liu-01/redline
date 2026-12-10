// Draws the app icon: the redline mark from the favicon, an "r" on an ink tile with the red line running past its edge.
// Usage: swift scripts/icon.swift <out.iconset>
import AppKit

let out = URL(fileURLWithPath: CommandLine.arguments[1])
try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)

func hex(_ v: UInt32) -> CGColor {
    CGColor(srgbRed: CGFloat((v >> 16) & 255) / 255, green: CGFloat((v >> 8) & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
}

func draw(_ px: Int) -> Data {
    let cs = CGColorSpace(name: CGColorSpace.sRGB)!
    let ctx = CGContext(data: nil, width: px, height: px, bitsPerComponent: 8, bytesPerRow: 0, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let s = CGFloat(px) / 1024
    // Work in the favicon's 32-unit grid, y down, with the 2...30 tile on Apple's 824 pt icon body (100 pt margins).
    ctx.translateBy(x: 0, y: CGFloat(px))
    ctx.scaleBy(x: s, y: -s)
    let u: CGFloat = 824 / 28
    func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: 100 + (x - 2) * u, y: 100 + (y - 2) * u) }

    // The tile is the squircle macOS masks icons with, so macOS 26 shows it as drawn instead of shrinking it onto a grey plate.
    let tile = CGMutablePath()
    for i in 0..<720 {
        let t = CGFloat(i) / 720 * 2 * .pi, c = cos(t), n = sin(t), e: CGFloat = 2 / 5
        let q = CGPoint(x: 512 + 412 * (c < 0 ? -1 : 1) * pow(abs(c), e), y: 512 + 412 * (n < 0 ? -1 : 1) * pow(abs(n), e))
        if i == 0 { tile.move(to: q) } else { tile.addLine(to: q) }
    }
    tile.closeSubpath()
    ctx.addPath(tile)
    ctx.clip()
    let shade = CGGradient(colorsSpace: cs, colors: [hex(0x2A2725), hex(0x121110)] as CFArray, locations: [0, 1])!
    ctx.drawLinearGradient(shade, start: CGPoint(x: 512, y: 100), end: CGPoint(x: 512, y: 924), options: [])

    // The r: M8 27V17A7 7 0 0 1 15 10H19V16H16.5A2.5 2.5 0 0 0 14 18.5V27Z, arcs as cubic quarter circles.
    let k: CGFloat = 0.5523
    let r = CGMutablePath()
    r.move(to: p(8, 27))
    r.addLine(to: p(8, 17))
    r.addCurve(to: p(15, 10), control1: p(8, 17 - 7 * k), control2: p(15 - 7 * k, 10))
    r.addLine(to: p(19, 10))
    r.addLine(to: p(19, 16))
    r.addLine(to: p(16.5, 16))
    r.addCurve(to: p(14, 18.5), control1: p(16.5 - 2.5 * k, 16), control2: p(14, 18.5 - 2.5 * k))
    r.addLine(to: p(14, 27))
    r.closeSubpath()
    ctx.addPath(r)
    ctx.setFillColor(hex(0xFBFAF6))
    ctx.fillPath()

    // The red line runs from the r's shoulder off the tile's edge, cut by the squircle.
    let a = p(19, 10), b = p(32, 16)
    ctx.setFillColor(hex(0xD2321B))
    ctx.fill(CGRect(x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y))

    // A hairline of light along the rim, as macOS 26's own icons have.
    ctx.addPath(tile)
    ctx.setStrokeColor(CGColor(gray: 1, alpha: 0.12))
    ctx.setLineWidth(6)
    ctx.strokePath()

    let img = ctx.makeImage()!
    return NSBitmapImageRep(cgImage: img).representation(using: .png, properties: [:])!
}

for (name, px) in [("16x16", 16), ("16x16@2x", 32), ("32x32", 32), ("32x32@2x", 64), ("128x128", 128), ("128x128@2x", 256),
                   ("256x256", 256), ("256x256@2x", 512), ("512x512", 512), ("512x512@2x", 1024)] {
    try! draw(px).write(to: out.appendingPathComponent("icon_\(name).png"))
}
