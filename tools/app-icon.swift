// Turns a one-colour SVG into a Mac app icon with all ten sizes. Needs macOS and Apple's Command Line Tools.
// swift tools/app-icon.swift <in.svg> <out.icns> [top colour] [bottom colour] [icon colour]
import AppKit

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data("\(message)\n".utf8))
    exit(1)
}

func color(_ hex: String) -> NSColor {
    let digits = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
    guard digits.count == 6, let value = UInt32(digits, radix: 16) else { fail("not a colour like f2502a: \(hex)") }
    let channel = { (shift: UInt32) in CGFloat(value >> shift & 255) / 255 }
    return NSColor(srgbRed: channel(16), green: channel(8), blue: channel(0), alpha: 1)
}

let arguments = Array(CommandLine.arguments.dropFirst())
guard (2...5).contains(arguments.count) else {
    fail("usage: swift tools/app-icon.swift <in.svg> <out.icns> [top colour] [bottom colour] [icon colour]")
}
guard let svg = NSImage(contentsOfFile: arguments[0]), svg.isValid, svg.size.width > 0, svg.size.height > 0 else {
    fail("cannot read \(arguments[0])")
}
let colors = arguments.dropFirst(2).map(color) + ["fa983a", "e24a32", "fff4e4"].map(color).dropFirst(max(0, arguments.count - 2))

func bitmap(_ pixels: Int, draw: () -> Void) -> NSBitmapImageRep {
    let bitmap = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
        isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
    draw()
    NSGraphicsContext.restoreGraphicsState()
    return bitmap
}

func png(pixels: Int) -> Data {
    let unit = CGFloat(pixels) / 1024
    let whole = CGRect(x: 0, y: 0, width: pixels, height: pixels)
    let fit = 500 * unit / max(svg.size.width, svg.size.height)
    let size = CGSize(width: svg.size.width * fit, height: svg.size.height * fit)
    let shape = bitmap(pixels) {
        svg.draw(in: CGRect(x: whole.midX - size.width / 2, y: whole.midY - size.height / 2, width: size.width, height: size.height))
        // An SVG's currentColor arrives as black, so the drawing is used as a stencil.
        colors[2].setFill()
        whole.fill(using: .sourceIn)
    }
    let icon = bitmap(pixels) {
        // 824 of 1024 is the tile size in Apple's icon template.
        let tile = CGRect(x: 100 * unit, y: 100 * unit, width: 824 * unit, height: 824 * unit)
        NSGradient(starting: colors[1], ending: colors[0])!
            .draw(in: NSBezierPath(roundedRect: tile, xRadius: 185 * unit, yRadius: 185 * unit), angle: 90)
        shape.draw(in: whole, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: false, hints: nil)
    }
    return icon.representation(using: .png, properties: [:])!
}

let iconset = FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString).iconset")
try FileManager.default.createDirectory(at: iconset, withIntermediateDirectories: true)
for size in [16, 32, 128, 256, 512] {
    try png(pixels: size).write(to: iconset.appending(path: "icon_\(size)x\(size).png"))
    try png(pixels: size * 2).write(to: iconset.appending(path: "icon_\(size)x\(size)@2x.png"))
}
let iconutil = try Process.run(
    URL(filePath: "/usr/bin/iconutil"), arguments: ["--convert", "icns", "--output", arguments[1], iconset.path])
iconutil.waitUntilExit()
try FileManager.default.removeItem(at: iconset)
exit(iconutil.terminationStatus)
