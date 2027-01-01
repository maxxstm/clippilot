import AVFoundation
import CoreImage
import ImageIO
import UniformTypeIdentifiers

/// Kleine Helfer rund um einzelne Dateien.
public enum Media {
  /// Dauer einer Datei – prüft gleichzeitig, ob sie lesbar ist.
  public static func duration(_ url: URL, audio: Bool) async throws -> Double {
    let asset = AVURLAsset(url: url, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    let tracks = try await asset.loadTracks(withMediaType: audio ? .audio : .video)
    guard let track = tracks.first, try await track.load(.isPlayable) else {
      throw audio ? RenderFailure.noAudio : RenderFailure.noVideo
    }
    return try await asset.load(.duration).seconds
  }

  /// Standbilder als data:-URL (JPEG), im gewünschten Format beschnitten.
  public static func stills(_ url: URL, times: [Double], width: Int, height: Int) async throws -> [String] {
    let generator = AVAssetImageGenerator(asset: AVURLAsset(url: url))
    generator.appliesPreferredTrackTransform = true
    generator.maximumSize = CGSize(width: width * 3, height: height * 3)
    generator.requestedTimeToleranceBefore = CMTime(seconds: 0.2, preferredTimescale: 600)
    generator.requestedTimeToleranceAfter = CMTime(seconds: 0.2, preferredTimescale: 600)
    var result: [String] = []
    for time in times {
      if let image = try? await generator.image(at: Builder.time(time)).image,
        let small = cover(image, width: width, height: height), let data = jpeg(small) {
        result.append("data:image/jpeg;base64,\(data.base64EncodedString())")
      } else {
        result.append(result.last ?? "")
      }
    }
    return result
  }

  static func cover(_ image: CGImage, width: Int, height: Int) -> CGImage? {
    guard
      let ctx = CGContext(
        data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { return nil }
    let scale = max(CGFloat(width) / CGFloat(image.width), CGFloat(height) / CGFloat(image.height))
    let w = CGFloat(image.width) * scale
    let h = CGFloat(image.height) * scale
    ctx.draw(image, in: CGRect(x: (CGFloat(width) - w) / 2, y: (CGFloat(height) - h) / 2, width: w, height: h))
    return ctx.makeImage()
  }

  static func jpeg(_ image: CGImage) -> Data? {
    let data = NSMutableData()
    guard let target = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil) else {
      return nil
    }
    CGImageDestinationAddImage(target, image, [kCGImageDestinationLossyCompressionQuality: 0.6] as CFDictionary)
    return CGImageDestinationFinalize(target) ? data as Data : nil
  }

  /// Tonspur des Schnitts (nur Clips) als 16 kHz mono, 16 Bit, für Untertitel und Sprechpausen.
  public static func speech(_ plan: Plan) async throws -> Data {
    let built = try await Builder.build(plan, clipsOnly: true)
    let rate = 16_000
    let bytes = Int(max(built.duration.seconds, 0.1) * Double(rate)) * 2
    var result = Data(count: bytes)
    let tracks = try await built.composition.loadTracks(withMediaType: .audio)
    if tracks.isEmpty { return result }
    let reader = try AVAssetReader(asset: built.composition)
    let output = AVAssetReaderAudioMixOutput(
      audioTracks: tracks,
      audioSettings: [
        AVFormatIDKey: kAudioFormatLinearPCM,
        AVSampleRateKey: rate,
        AVNumberOfChannelsKey: 1,
        AVLinearPCMBitDepthKey: 16,
        AVLinearPCMIsFloatKey: false,
        AVLinearPCMIsBigEndianKey: false,
        AVLinearPCMIsNonInterleaved: false,
      ])
    output.audioMix = built.audioMix
    output.audioTimePitchAlgorithm = .spectral
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? RenderFailure.failed }
    while let sample = output.copyNextSampleBuffer() {
      guard let block = CMSampleBufferGetDataBuffer(sample) else { continue }
      let length = CMBlockBufferGetDataLength(block)
      // An der richtigen Stelle einsetzen: Lücken ohne Ton bleiben still
      let at = Int((CMSampleBufferGetPresentationTimeStamp(sample).seconds * Double(rate)).rounded()) * 2
      let count = min(length, bytes - max(0, at))
      if at < 0 || count <= 0 { continue }
      result.withUnsafeMutableBytes { raw in
        _ = CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: count, destination: raw.baseAddress! + at)
      }
    }
    if reader.status == .failed { throw reader.error ?? RenderFailure.failed }
    return result
  }
}
