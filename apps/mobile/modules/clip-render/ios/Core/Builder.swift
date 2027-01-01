import AVFoundation
import CoreImage

/// Der Schnitt als AVFoundation-Bausteine.
public struct Built {
  public let composition: AVMutableComposition
  public let videoComposition: AVMutableVideoComposition
  public let audioMix: AVMutableAudioMix
  public let duration: CMTime
  /// Gedrehte Bildgröße je Clip, in der Reihenfolge der Clips
  public let sizes: [CGSize]
}

public enum Builder {
  public static let fps: Int32 = 30

  static func time(_ seconds: Double) -> CMTime { CMTime(seconds: seconds, preferredTimescale: 90_000) }

  static func orientation(_ t: CGAffineTransform) -> CGImagePropertyOrientation {
    switch (t.a.rounded(), t.b.rounded(), t.c.rounded(), t.d.rounded()) {
    case (0, 1, -1, 0): return .right
    case (0, -1, 1, 0): return .left
    case (-1, 0, 0, -1): return .down
    case (0, 1, 1, 0): return .leftMirrored
    case (0, -1, -1, 0): return .rightMirrored
    case (-1, 0, 0, 1): return .upMirrored
    case (1, 0, 0, -1): return .downMirrored
    default: return .up
    }
  }

  /// `clipsOnly` lässt Musik und Sprachaufnahmen weg (für Untertitel und Sprechpausen).
  public static func build(_ plan: Plan, clipsOnly: Bool = false) async throws -> Built {
    let composition = AVMutableComposition()
    guard
      let video = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
    else { throw RenderFailure.failed }
    var sound: AVMutableCompositionTrack?
    var parameters: [AVMutableAudioMixInputParameters] = []
    var soundParameters: AVMutableAudioMixInputParameters?
    var instructions: [ClipInstruction] = []
    var sizes: [CGSize] = []
    let overlay = OverlayCache()
    var cursor = CMTime.zero

    for clip in plan.timeline.clips {
      let asset = AVURLAsset(url: try plan.url(clip.source), options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
      guard let track = try await asset.loadTracks(withMediaType: .video).first else { throw RenderFailure.noVideo }
      let (available, natural, transform) = try await track.load(.timeRange, .naturalSize, .preferredTransform)
      let wanted = CMTimeRange(start: time(clip.start), end: time(clip.end))
      var range = wanted.intersection(available)
      if range.duration <= .zero { range = available }
      let length = time(range.duration.seconds / clip.speed)
      try video.insertTimeRange(range, of: track, at: cursor)
      video.scaleTimeRange(CMTimeRange(start: cursor, duration: range.duration), toDuration: length)

      if clip.volume > 0, let source = try await asset.loadTracks(withMediaType: .audio).first {
        let audible = try await source.load(.timeRange)
        let part = range.intersection(audible)
        if part.duration > .zero {
          if sound == nil {
            sound = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
            if let sound { soundParameters = AVMutableAudioMixInputParameters(track: sound) }
          }
          if let sound {
            let end = sound.timeRange.duration
            if end < cursor { sound.insertEmptyTimeRange(CMTimeRange(start: end, end: cursor)) }
            try sound.insertTimeRange(part, of: source, at: cursor)
            sound.scaleTimeRange(
              CMTimeRange(start: cursor, duration: part.duration),
              toDuration: time(part.duration.seconds / clip.speed))
            soundParameters?.setVolume(Float(clip.volume), at: cursor)
          }
        }
      }

      let rotated = natural.applying(transform)
      sizes.append(CGSize(width: abs(rotated.width), height: abs(rotated.height)))
      instructions.append(
        ClipInstruction(
          timeRange: CMTimeRange(start: cursor, duration: length), trackID: video.trackID, clip: clip,
          orientation: orientation(transform), timeline: plan.timeline, overlay: overlay))
      cursor = cursor + length
    }
    if instructions.isEmpty { throw RenderFailure.noVideo }
    if let soundParameters { parameters.append(soundParameters) }

    let total = cursor.seconds
    if !clipsOnly {
      for item in plan.timeline.audio {
        let length = max(0, min(item.duration, total - item.at))
        if length <= 0 || item.volume == 0 { continue }
        let asset = AVURLAsset(url: try plan.url(item.id))
        guard let source = try await asset.loadTracks(withMediaType: .audio).first,
          let track = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
        else { continue }
        let available = try await source.load(.timeRange)
        let part = CMTimeRange(start: .zero, duration: time(length)).intersection(available)
        let at = time(item.at)
        try track.insertTimeRange(part, of: source, at: at)
        let input = AVMutableAudioMixInputParameters(track: track)
        input.setVolume(Float(item.volume), at: .zero)
        // Musik klingt am Ende aus, statt hart abzubrechen
        if item.kind == "music" {
          let fade = time(min(1, part.duration.seconds / 2))
          input.setVolumeRamp(
            fromStartVolume: Float(item.volume), toEndVolume: 0,
            timeRange: CMTimeRange(start: at + part.duration - fade, duration: fade))
        }
        parameters.append(input)
      }
    }

    // Plattformen erwarten eine Tonspur. Ist nichts zu hören, kommt Stille ins Video (wie im Web).
    if !clipsOnly && composition.tracks(withMediaType: .audio).isEmpty {
      let silence = try Silence.file(seconds: total)
      // Die Spur hält ihre Datei nicht selbst fest, deshalb bleibt `asset` bis zum Einfügen erhalten
      let asset = AVURLAsset(url: silence)
      if let source = try await asset.loadTracks(withMediaType: .audio).first,
        let track = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) {
        let available = try await source.load(.timeRange)
        try track.insertTimeRange(
          CMTimeRange(start: .zero, duration: cursor).intersection(available), of: source, at: .zero)
        _ = asset
      }
    }

    let videoComposition = AVMutableVideoComposition()
    videoComposition.customVideoCompositorClass = Compositor.self
    videoComposition.frameDuration = CMTime(value: 1, timescale: fps)
    videoComposition.renderSize = CGSize(width: Layout.width, height: Layout.height)
    videoComposition.instructions = instructions
    let audioMix = AVMutableAudioMix()
    audioMix.inputParameters = parameters
    return Built(
      composition: composition, videoComposition: videoComposition, audioMix: audioMix, duration: cursor, sizes: sizes)
  }
}

/// Eine stumme WAV-Datei im Zwischenspeicher.
enum Silence {
  static func file(seconds: Double) throws -> URL {
    let rate: UInt32 = 8_000
    let bytes = UInt32(max(seconds, 0.1) * Double(rate)) * 2
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("silence-\(bytes).wav")
    if FileManager.default.fileExists(atPath: url.path) { return url }
    var data = Data()
    func text(_ s: String) { data.append(contentsOf: Array(s.utf8)) }
    func number<T: FixedWidthInteger>(_ n: T) { withUnsafeBytes(of: n.littleEndian) { data.append(contentsOf: $0) } }
    text("RIFF")
    number(36 + bytes)
    text("WAVEfmt ")
    number(UInt32(16))
    number(UInt16(1))
    number(UInt16(1))
    number(rate)
    number(rate * 2)
    number(UInt16(2))
    number(UInt16(16))
    text("data")
    number(bytes)
    data.append(Data(count: Int(bytes)))
    try data.write(to: url, options: .atomic)
    return url
  }
}
