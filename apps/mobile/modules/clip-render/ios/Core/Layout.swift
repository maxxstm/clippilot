import CoreGraphics
import Foundation

/// Maße und Rechenregeln wie in `compose.ts` und `timeline.ts`. Koordinaten: Ursprung oben links.
public enum Layout {
  public static let width: CGFloat = 1080
  public static let height: CGFloat = 1920

  /// Lage des Quellbilds im Hochformat: füllend, dann Zoom und Ausschnitt.
  public static func placeFrame(_ clip: Clip, width w0: CGFloat, height h0: CGFloat) -> CGRect {
    let scale = max(width / w0, height / h0) * CGFloat(clip.zoom)
    let w = w0 * scale
    let h = h0 * scale
    return CGRect(
      x: (width - w) / 2 - (CGFloat(clip.x) * (w - width)) / 2,
      y: (height - h) / 2 - (CGFloat(clip.y) * (h - height)) / 2,
      width: w, height: h)
  }

  /// Welches Wort ist gerade dran? Die Zeit verteilt sich nach Wortlänge.
  public static func wordAt(_ text: String, progress: Double) -> Int {
    let words = text.split(whereSeparator: { $0.isWhitespace })
    if words.isEmpty { return 0 }
    // UTF-16 wie `String.length` in JavaScript
    let weights = words.map { Double($0.utf16.count + 2) }
    let total = weights.reduce(0, +)
    var sum = 0.0
    for (i, weight) in weights.enumerated() {
      sum += weight
      if progress * total < sum { return i }
    }
    return words.count - 1
  }

  public static func wrapLines(_ text: String, maxWidth: CGFloat, maxLines: Int, measure: (String) -> CGFloat) -> [String] {
    var lines: [String] = []
    var line = ""
    for word in text.split(whereSeparator: { $0.isWhitespace }).map(String.init) {
      let candidate = line.isEmpty ? word : "\(line) \(word)"
      if measure(candidate) <= maxWidth || line.isEmpty {
        line = candidate
      } else {
        lines.append(line)
        line = word
      }
    }
    if !line.isEmpty { lines.append(line) }
    if lines.count <= maxLines { return lines }
    var kept = Array(lines.prefix(maxLines))
    kept[maxLines - 1] += " …"
    return kept
  }

  public static func subtitle(_ subs: [Subtitle], at time: Double) -> (index: Int, line: Subtitle)? {
    for (i, s) in subs.enumerated() where time >= s.start && time < s.end
      && !s.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      return (i, s)
    }
    return nil
  }
}
