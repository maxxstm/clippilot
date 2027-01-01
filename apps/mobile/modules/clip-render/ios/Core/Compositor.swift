import AVFoundation
import CoreImage
import CoreImage.CIFilterBuiltins

/// Zwischenspeicher für die Textebene eines Schnitts.
final class OverlayCache {
  private let lock = NSLock()
  private var key: String?
  private var image: CIImage?

  func image(_ t: Timeline, at time: Double) -> CIImage? {
    let next = Overlay.signature(t, at: time)
    lock.lock()
    defer { lock.unlock() }
    if next != key {
      key = next
      image = Overlay.image(t, at: time).map { CIImage(cgImage: $0) }
    }
    return image
  }
}

/// Was der Compositor für die Dauer eines Clips wissen muss.
final class ClipInstruction: NSObject, AVVideoCompositionInstructionProtocol {
  let timeRange: CMTimeRange
  let enablePostProcessing = false
  let containsTweening = true
  let requiredSourceTrackIDs: [NSValue]?
  let passthroughTrackID = kCMPersistentTrackID_Invalid

  let trackID: CMPersistentTrackID
  let clip: Clip
  let orientation: CGImagePropertyOrientation
  let timeline: Timeline
  let overlay: OverlayCache

  init(
    timeRange: CMTimeRange, trackID: CMPersistentTrackID, clip: Clip, orientation: CGImagePropertyOrientation,
    timeline: Timeline, overlay: OverlayCache
  ) {
    self.timeRange = timeRange
    self.trackID = trackID
    self.clip = clip
    self.orientation = orientation
    self.timeline = timeline
    self.overlay = overlay
    requiredSourceTrackIDs = [NSNumber(value: trackID)]
  }
}

/// Zeichnet jedes Bild: Quelle drehen, ins Hochformat setzen, Filter, Texte. Vorschau und Export nutzen
/// denselben Weg, deshalb sieht das fertige Video aus wie im Studio (D-069).
final class Compositor: NSObject, AVVideoCompositing {
  private static let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
  // Der Canvas im Web mischt Farben in sRGB, nicht linear
  private let context = CIContext(options: [.workingColorSpace: Compositor.sRGB])

  let sourcePixelBufferAttributes: [String: any Sendable]? = [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
  ]
  let requiredPixelBufferAttributesForRenderContext: [String: any Sendable] = [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
  ]

  func renderContextChanged(_ newRenderContext: AVVideoCompositionRenderContext) {}

  func startRequest(_ request: AVAsynchronousVideoCompositionRequest) {
    guard let instruction = request.videoCompositionInstruction as? ClipInstruction,
      let output = request.renderContext.newPixelBuffer()
    else {
      request.finish(with: RenderFailure.failed)
      return
    }
    autoreleasepool {
      let source = request.sourceFrame(byTrackID: instruction.trackID).map { CIImage(cvPixelBuffer: $0) }
      var image = Compositor.frame(source, instruction: instruction, time: request.compositionTime.seconds)
      let size = request.renderContext.size
      if size.width != Layout.width {
        image = image.transformed(by: CGAffineTransform(scaleX: size.width / Layout.width, y: size.height / Layout.height))
      }
      context.render(image, to: output, bounds: CGRect(origin: .zero, size: size), colorSpace: Compositor.sRGB)
      request.finish(withComposedVideoFrame: output)
    }
  }

  static func frame(_ source: CIImage?, instruction: ClipInstruction, time: Double) -> CIImage {
    let full = CGRect(x: 0, y: 0, width: Layout.width, height: Layout.height)
    var image = CIImage(color: CIColor.black).cropped(to: full)
    if let source {
      let upright = source.oriented(instruction.orientation)
      let extent = upright.extent
      let box = Layout.placeFrame(instruction.clip, width: extent.width, height: extent.height)
      // Core Image zählt von unten
      let transform = CGAffineTransform(translationX: -extent.minX, y: -extent.minY)
        .concatenating(CGAffineTransform(scaleX: box.width / extent.width, y: box.height / extent.height))
        .concatenating(CGAffineTransform(translationX: box.minX, y: Layout.height - box.minY - box.height))
      image = upright.transformed(by: transform).composited(over: image).cropped(to: full)
      image = look(instruction.clip.filter, image)
    }
    if let overlay = instruction.overlay.image(instruction.timeline, at: time) {
      image = overlay.composited(over: image)
    }
    return image.cropped(to: full)
  }

  private enum Blend { case softLight, overlay, saturation }

  /// Dieselben Farbschichten wie `LOOKS` in `compose.ts`.
  private static func look(_ name: String, _ image: CIImage) -> CIImage {
    let layers: [(UInt32, Blend, CGFloat)]
    switch name {
    case "warm": layers = [(0xFF8A2A, .softLight, 0.42)]
    case "cool": layers = [(0x2A7BFF, .softLight, 0.4)]
    case "vivid": layers = [(0xFF0000, .saturation, 0.28), (0xFFFFFF, .softLight, 0.12)]
    case "bright": layers = [(0xFFFFFF, .softLight, 0.45)]
    case "cinema": layers = [(0x0A4A5C, .softLight, 0.5), (0xFFB36B, .overlay, 0.14)]
    case "bw": layers = [(0x808080, .saturation, 1)]
    default: return image
    }
    var result = image
    for (hex, blend, alpha) in layers {
      let color = CIImage(color: CIColor(cgColor: Overlay.rgb(hex, alpha))).cropped(to: image.extent)
      let filter: CIFilter & CICompositeOperation
      switch blend {
      case .softLight: filter = CIFilter.softLightBlendMode()
      case .overlay: filter = CIFilter.overlayBlendMode()
      case .saturation: filter = CIFilter.saturationBlendMode()
      }
      filter.inputImage = color
      filter.backgroundImage = result
      result = filter.outputImage?.cropped(to: image.extent) ?? result
    }
    return result
  }
}
