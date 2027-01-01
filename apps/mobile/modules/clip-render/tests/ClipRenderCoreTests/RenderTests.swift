import AVFoundation
import CoreImage
import XCTest

@testable import ClipRenderCore

/// Rendert echte Videos mit selbst erzeugten Quellen und prüft das Ergebnis.
final class RenderTests: XCTestCase {
  private let folder = FileManager.default.temporaryDirectory.appendingPathComponent("clip-render-tests")

  override func setUpWithError() throws {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  }

  func testPlaceFrameMatchesTheWebRules() {
    // Querformat füllt die Höhe und wird mittig beschnitten
    let box = Layout.placeFrame(Clip(id: "a", start: 0, end: 1), width: 1920, height: 1080)
    XCTAssertEqual(box.height, 1920, accuracy: 0.5)
    XCTAssertEqual(box.midX, 540, accuracy: 0.5)
    let left = Layout.placeFrame(Clip(id: "a", start: 0, end: 1, x: -1), width: 1920, height: 1080)
    XCTAssertEqual(left.minX, 0, accuracy: 0.5)
  }

  func testWordAndLines() {
    XCTAssertEqual(Layout.wordAt("eins zwei drei", progress: 0), 0)
    XCTAssertEqual(Layout.wordAt("eins zwei drei", progress: 0.99), 2)
    let lines = Layout.wrapLines("a b c d e f", maxWidth: 3, maxLines: 2) { CGFloat($0.count) }
    XCTAssertEqual(lines, ["a b", "c d …"])
  }

  func testPlanReadsTheTimelineFromTypeScript() throws {
    let json = """
      {"timeline":{"clips":[{"id":"a","name":"x.mov","size":1,"duration":2,"start":0,"end":2,"speed":1,"volume":1,
      "zoom":1,"x":0,"y":0,"filter":"none"}],"subtitles":[],"subtitlesEnabled":true,"captionStyle":"word",
      "captionY":0.7,"texts":[],"audio":[],"exported":false},"sources":{"a":"file:///tmp/a.mov"}}
      """
    let plan = try Plan.decode(json)
    XCTAssertEqual(plan.timeline.clips.first?.length, 2)
    XCTAssertEqual(try plan.url("a").path, "/tmp/a.mov")
    XCTAssertThrowsError(try plan.url("b"))
  }

  func testExportCutsSpeedsAndMixes() async throws {
    let red = try await video("red.mp4", color: .red, size: CGSize(width: 640, height: 360), seconds: 2)
    let green = try await video("green.mp4", color: .green, size: CGSize(width: 360, height: 640), seconds: 2)
    let tone = try tone("tone.wav", seconds: 5)
    let timeline = Timeline(
      clips: [
        Clip(id: "a", start: 0.5, end: 1.5),
        Clip(id: "b", start: 0, end: 2, speed: 2),
      ],
      subtitles: [Subtitle(start: 0, end: 2, text: "Hallo aus dem Test")],
      captionStyle: "word",
      texts: [TextItem(id: "t", text: "Titel", start: 0, end: 2, style: "paper")],
      audio: [AudioItem(id: "m", kind: "music", duration: 5, volume: 0.5)])
    let plan = Plan(
      timeline: timeline,
      sources: ["a": red.absoluteString, "b": green.absoluteString, "m": tone.absoluteString])
    let out = folder.appendingPathComponent("out.mp4")
    var last = 0.0
    try await Exporter.export(plan, to: out) { last = $0 }

    let asset = AVURLAsset(url: out)
    let duration = try await asset.load(.duration).seconds
    XCTAssertEqual(duration, 2, accuracy: 0.15)
    let picture = try await asset.loadTracks(withMediaType: .video)
    let size = try await picture[0].load(.naturalSize)
    XCTAssertEqual(size, CGSize(width: 1080, height: 1920))
    let sound = try await asset.loadTracks(withMediaType: .audio)
    XCTAssertEqual(sound.count, 1)
    XCTAssertGreaterThan(last, 0.5)

    let first = try await pixel(asset, at: 0.5, x: 100, y: 1500)
    XCTAssertGreaterThan(first.r, 180)
    XCTAssertLessThan(first.g, 80)
    let second = try await pixel(asset, at: 1.5, x: 100, y: 1500)
    XCTAssertGreaterThan(second.g, 180)
    XCTAssertLessThan(second.r, 80)
    // Die weiße Fläche hinter dem Text liegt bei y = 0,3 der Höhe
    let plate = Overlay.boxes(timeline, at: 0.5)["t"]!
    let white = try await pixel(asset, at: 0.5, x: Int(plate.minX) + 12, y: Int(plate.midY))
    XCTAssertGreaterThan(min(white.r, white.g, white.b), 200)
  }

  func testSilentCutStillHasAudioTrackAndRotationApplies() async throws {
    // Gedreht gespeichert wie vom iPhone: 640×360 mit 90°-Drehung = Hochformat
    let turned = try await video(
      "turned.mp4", color: .blue, size: CGSize(width: 640, height: 360), seconds: 1,
      transform: CGAffineTransform(a: 0, b: 1, c: -1, d: 0, tx: 360, ty: 0))
    let plan = Plan(
      timeline: Timeline(clips: [Clip(id: "a", start: 0, end: 1)]), sources: ["a": turned.absoluteString])
    let built = try await Builder.build(plan)
    XCTAssertEqual(built.sizes, [CGSize(width: 360, height: 640)])
    let out = folder.appendingPathComponent("silent.mp4")
    try await Exporter.export(plan, to: out) { _ in }
    let asset = AVURLAsset(url: out)
    let sound = try await asset.loadTracks(withMediaType: .audio)
    XCTAssertEqual(sound.count, 1)
    let corner = try await pixel(asset, at: 0.5, x: 20, y: 20)
    XCTAssertGreaterThan(corner.b, 180)
  }

  func testSpeechTrackIsSixteenKilohertzMono() async throws {
    let clip = try await video("mute.mp4", color: .red, size: CGSize(width: 360, height: 640), seconds: 1)
    let plan = Plan(timeline: Timeline(clips: [Clip(id: "a", start: 0, end: 1)]), sources: ["a": clip.absoluteString])
    let data = try await Media.speech(plan)
    XCTAssertEqual(Double(data.count), 32_000, accuracy: 3_200)
  }

  func testStills() async throws {
    let clip = try await video("stills.mp4", color: .red, size: CGSize(width: 360, height: 640), seconds: 1)
    let stills = try await Media.stills(clip, times: [0, 0.5], width: 72, height: 96)
    XCTAssertEqual(stills.count, 2)
    XCTAssertTrue(stills[0].hasPrefix("data:image/jpeg;base64,"))
    let length = try await Media.duration(clip, audio: false)
    XCTAssertEqual(length, 1, accuracy: 0.1)
  }

  // MARK: - Helfer

  private func video(
    _ name: String, color: CIColor, size: CGSize, seconds: Double, transform: CGAffineTransform = .identity
  ) async throws -> URL {
    let url = folder.appendingPathComponent(name)
    try? FileManager.default.removeItem(at: url)
    let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
    let input = AVAssetWriterInput(
      mediaType: .video,
      outputSettings: [
        AVVideoCodecKey: AVVideoCodecType.h264,
        AVVideoWidthKey: Int(size.width),
        AVVideoHeightKey: Int(size.height),
      ])
    input.transform = transform
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(
      assetWriterInput: input,
      sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: Int(size.width),
        kCVPixelBufferHeightKey as String: Int(size.height),
      ])
    writer.add(input)
    XCTAssertTrue(writer.startWriting())
    writer.startSession(atSourceTime: .zero)
    let context = CIContext()
    for frame in 0..<Int(seconds * 30) {
      while !input.isReadyForMoreMediaData { try await Task.sleep(nanoseconds: 2_000_000) }
      var buffer: CVPixelBuffer?
      CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &buffer)
      context.render(CIImage(color: color).cropped(to: CGRect(origin: .zero, size: size)), to: buffer!)
      XCTAssertTrue(adaptor.append(buffer!, withPresentationTime: CMTime(value: Int64(frame), timescale: 30)))
    }
    input.markAsFinished()
    writer.endSession(atSourceTime: CMTime(seconds: seconds, preferredTimescale: 600))
    await writer.finishWriting()
    XCTAssertEqual(writer.status, .completed)
    return url
  }

  private func tone(_ name: String, seconds: Double) throws -> URL {
    let url = folder.appendingPathComponent(name)
    try? FileManager.default.removeItem(at: url)
    let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1)!
    let file = try AVAudioFile(forWriting: url, settings: format.settings)
    let frames = AVAudioFrameCount(seconds * 44_100)
    let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames)!
    buffer.frameLength = frames
    for i in 0..<Int(frames) { buffer.floatChannelData![0][i] = 0.3 * sin(Float(i) * 2 * .pi * 440 / 44_100) }
    try file.write(from: buffer)
    return url
  }

  private func pixel(_ asset: AVAsset, at seconds: Double, x: Int, y: Int) async throws -> (r: Int, g: Int, b: Int) {
    let generator = AVAssetImageGenerator(asset: asset)
    generator.requestedTimeToleranceBefore = .zero
    generator.requestedTimeToleranceAfter = .zero
    let image = try await generator.image(at: CMTime(seconds: seconds, preferredTimescale: 600)).image
    var rgba = [UInt8](repeating: 0, count: 4)
    let ctx = CGContext(
      data: &rgba, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    // Nur den gewünschten Punkt (von oben links gezählt) auf das eine Pixel legen
    ctx.draw(image, in: CGRect(x: -x, y: -(image.height - 1 - y), width: image.width, height: image.height))
    return (Int(rgba[0]), Int(rgba[1]), Int(rgba[2]))
  }
}
