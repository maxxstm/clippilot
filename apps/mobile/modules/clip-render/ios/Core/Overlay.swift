import CoreGraphics
import CoreText
import Foundation

/// Texte und Untertitel über dem Bild, nachgebaut nach `drawText` in `compose.ts`.
public enum Overlay {
  struct Line {
    var x: CGFloat
    var y: CGFloat
    var text: String
  }

  struct Item {
    var key: String?
    var lines: [Line]
    var size: CGFloat
    var style: String
    var plate: CGRect
    var activeWord: Int?
  }

  static func font(_ size: CGFloat) -> CTFont {
    // Die Markenschrift registriert die App beim Start; fehlt sie, nimmt iOS eine fette Systemschrift
    for name in ["FunnelDisplay-Bold", "FunnelDisplay_700Bold"] {
      let font = CTFontCreateWithName(name as CFString, size, nil)
      let actual = CTFontCopyPostScriptName(font) as String
      if actual == name { return font }
    }
    return CTFontCreateUIFontForLanguage(.emphasizedSystem, size, nil)
      ?? CTFontCreateWithName("Helvetica-Bold" as CFString, size, nil)
  }

  static func attributed(_ text: String, _ font: CTFont, _ color: CGColor) -> CTLine {
    let attributes: [NSAttributedString.Key: Any] = [
      NSAttributedString.Key(kCTFontAttributeName as String): font,
      NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String): true,
    ]
    return CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: attributes))
  }

  static func measure(_ text: String, _ font: CTFont) -> CGFloat {
    CGFloat(CTLineGetTypographicBounds(attributed(text, font, CGColor(gray: 1, alpha: 1)), nil, nil, nil))
  }

  static func item(
    key: String?, text: String, x: Double, y: Double, size: CGFloat, style: String, activeWord: Int?
  ) -> Item {
    let font = font(size)
    let lines = text.components(separatedBy: "\n").flatMap { part -> [String] in
      part.trimmingCharacters(in: .whitespaces).isEmpty
        ? [""]
        : Layout.wrapLines(part, maxWidth: Layout.width - 140, maxLines: 6) { measure($0, font) }
    }
    let lineH = size * 1.18
    let widths = lines.map { measure($0, font) }
    let w = max(widths.max() ?? 0, size)
    let h = CGFloat(lines.count) * lineH
    let cx = CGFloat(x) * Layout.width
    let top = CGFloat(y) * Layout.height - h / 2
    let padX = size * 0.34
    let padY = size * 0.2
    return Item(
      key: key,
      lines: lines.enumerated().map { i, line in
        Line(x: cx - widths[i] / 2, y: top + (CGFloat(i) + 0.5) * lineH, text: line)
      },
      size: size,
      style: style,
      plate: CGRect(x: cx - w / 2 - padX, y: top - padY, width: w + padX * 2, height: h + padY * 2),
      activeWord: activeWord)
  }

  /// Alles, was an der Stelle `time` über dem Bild liegt.
  static func items(_ t: Timeline, at time: Double) -> [Item] {
    var result: [Item] = []
    for x in t.texts where time >= x.start && time < x.end
      && !x.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      result.append(item(key: x.id, text: x.text, x: x.x, y: x.y, size: CGFloat(x.size), style: x.style, activeWord: nil))
    }
    if t.subtitlesEnabled, let sub = Layout.subtitle(t.subtitles, at: time) {
      let text = sub.line.text.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
      let word = t.captionStyle == "word"
        ? Layout.wordAt(sub.line.text, progress: (time - sub.line.start) / (sub.line.end - sub.line.start))
        : nil
      let style = t.captionStyle == "word" ? "outline" : t.captionStyle
      result.append(item(key: nil, text: text, x: 0.5, y: t.captionY, size: 78, style: style, activeWord: word))
    }
    return result
  }

  /// Flächen der eigenen Texte, zum Antippen und Verschieben in der Vorschau.
  public static func boxes(_ t: Timeline, at time: Double) -> [String: CGRect] {
    var result: [String: CGRect] = [:]
    for item in items(t, at: time) {
      if let key = item.key { result[key] = item.plate }
    }
    return result
  }

  /// Ändert sich nur, wenn sich das Bild der Ebene ändert. So wird nicht jedes Einzelbild neu gezeichnet.
  static func signature(_ t: Timeline, at time: Double) -> String {
    var parts = t.texts.enumerated().filter { time >= $0.element.start && time < $0.element.end }.map { "t\($0.offset)" }
    if t.subtitlesEnabled, let sub = Layout.subtitle(t.subtitles, at: time) {
      let word = t.captionStyle == "word"
        ? Layout.wordAt(sub.line.text, progress: (time - sub.line.start) / (sub.line.end - sub.line.start))
        : 0
      parts.append("s\(sub.index).\(word)")
    }
    return parts.joined(separator: "|")
  }

  static func rgb(_ hex: UInt32, _ alpha: CGFloat = 1) -> CGColor {
    CGColor(
      colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!,
      components: [CGFloat((hex >> 16) & 255) / 255, CGFloat((hex >> 8) & 255) / 255, CGFloat(hex & 255) / 255, alpha])!
  }

  /// Zeichnet die Ebene in 1080 × 1920; nil, wenn gerade nichts zu sehen ist.
  public static func image(_ t: Timeline, at time: Double) -> CGImage? {
    let items = items(t, at: time)
    if items.isEmpty { return nil }
    guard
      let ctx = CGContext(
        data: nil, width: Int(Layout.width), height: Int(Layout.height), bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    else { return nil }
    // Wie auf dem Canvas: Ursprung oben links
    ctx.translateBy(x: 0, y: Layout.height)
    ctx.scaleBy(x: 1, y: -1)
    ctx.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
    for item in items { draw(item, ctx) }
    return ctx.makeImage()
  }

  static func draw(_ item: Item, _ ctx: CGContext) {
    let font = font(item.size)
    let fill = item.style == "paper" ? rgb(0x0B0B0C) : rgb(0xFFFFFF)
    let plate: CGColor?
    switch item.style {
    case "box": plate = rgb(0x070708, 0.78)
    case "accent": plate = rgb(0xE5007D)
    case "paper": plate = rgb(0xFFFFFF)
    default: plate = nil
    }
    if let plate {
      let radius = min(item.size * 0.28, item.plate.width / 2, item.plate.height / 2)
      ctx.setFillColor(plate)
      ctx.addPath(CGPath(roundedRect: item.plate, cornerWidth: radius, cornerHeight: radius, transform: nil))
      ctx.fillPath()
    }
    // textBaseline "middle" des Canvas
    let baseline = (CTFontGetAscent(font) - CTFontGetDescent(font)) / 2
    var word = 0
    for line in item.lines {
      let y = line.y + baseline
      if plate == nil {
        ctx.setTextDrawingMode(.stroke)
        ctx.setLineWidth(item.size * 0.17)
        ctx.setLineJoin(.round)
        ctx.setStrokeColor(rgb(0x000000, 0.88))
        ctx.textPosition = CGPoint(x: line.x, y: y)
        CTLineDraw(attributed(line.text, font, fill), ctx)
      }
      ctx.setTextDrawingMode(.fill)
      guard let active = item.activeWord else {
        ctx.setFillColor(fill)
        ctx.textPosition = CGPoint(x: line.x, y: y)
        CTLineDraw(attributed(line.text, font, fill), ctx)
        continue
      }
      var x = line.x
      for part in line.text.components(separatedBy: " ") {
        ctx.setFillColor(word == active ? rgb(0xFF5CB3) : fill)
        ctx.textPosition = CGPoint(x: x, y: y)
        CTLineDraw(attributed(part, font, fill), ctx)
        x += measure("\(part) ", font)
        word += 1
      }
    }
  }
}
