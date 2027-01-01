import AVFoundation

/// Schreibt das fertige Video: MP4, H.264 + AAC, 1080×1920, 30 fps, wie im Web (D-034).
public enum Exporter {
  public static func export(_ plan: Plan, to url: URL, progress: @escaping (Double) -> Void) async throws {
    let built = try await Builder.build(plan)
    try? FileManager.default.removeItem(at: url)

    let reader = try AVAssetReader(asset: built.composition)
    let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
    writer.shouldOptimizeForNetworkUse = true

    let videoTracks = try await built.composition.loadTracks(withMediaType: .video)
    let videoOutput = AVAssetReaderVideoCompositionOutput(
      videoTracks: videoTracks,
      videoSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
    videoOutput.videoComposition = built.videoComposition
    videoOutput.alwaysCopiesSampleData = false
    let videoInput = AVAssetWriterInput(
      mediaType: .video,
      outputSettings: [
        AVVideoCodecKey: AVVideoCodecType.h264,
        AVVideoWidthKey: Int(Layout.width),
        AVVideoHeightKey: Int(Layout.height),
        AVVideoCompressionPropertiesKey: [
          AVVideoAverageBitRateKey: 4_000_000,
          AVVideoMaxKeyFrameIntervalKey: 60,
          AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        ],
      ])
    videoInput.expectsMediaDataInRealTime = false
    reader.add(videoOutput)
    writer.add(videoInput)
    var pumps: [(AVAssetReaderOutput, AVAssetWriterInput)] = [(videoOutput, videoInput)]

    let audioTracks = try await built.composition.loadTracks(withMediaType: .audio)
    if !audioTracks.isEmpty {
      let audioOutput = AVAssetReaderAudioMixOutput(
        audioTracks: audioTracks,
        audioSettings: [
          AVFormatIDKey: kAudioFormatLinearPCM,
          AVSampleRateKey: 48_000,
          AVNumberOfChannelsKey: 2,
          AVLinearPCMBitDepthKey: 16,
          AVLinearPCMIsFloatKey: false,
          AVLinearPCMIsBigEndianKey: false,
          AVLinearPCMIsNonInterleaved: false,
        ])
      audioOutput.audioMix = built.audioMix
      // Tempo ändern, Tonhöhe behalten
      audioOutput.audioTimePitchAlgorithm = .spectral
      let audioInput = AVAssetWriterInput(
        mediaType: .audio,
        outputSettings: [
          AVFormatIDKey: kAudioFormatMPEG4AAC,
          AVSampleRateKey: 48_000,
          AVNumberOfChannelsKey: 2,
          AVEncoderBitRateKey: 128_000,
        ])
      audioInput.expectsMediaDataInRealTime = false
      reader.add(audioOutput)
      writer.add(audioInput)
      pumps.append((audioOutput, audioInput))
    }

    guard reader.startReading(), writer.startWriting() else {
      throw reader.error ?? writer.error ?? RenderFailure.failed
    }
    writer.startSession(atSourceTime: .zero)
    let total = built.duration.seconds

    await withTaskGroup(of: Void.self) { group in
      for (index, (output, input)) in pumps.enumerated() {
        group.addTask {
          await pump(output, input, queue: DispatchQueue(label: "app.clippilot.export.\(index)")) { time in
            if index == 0 { progress(min(1, time / max(total, 0.1))) }
          }
        }
      }
    }

    if reader.status == .failed {
      writer.cancelWriting()
      throw reader.error ?? RenderFailure.failed
    }
    await writer.finishWriting()
    if writer.status != .completed { throw writer.error ?? RenderFailure.failed }
  }

  private static func pump(
    _ output: AVAssetReaderOutput, _ input: AVAssetWriterInput, queue: DispatchQueue, at: @escaping (Double) -> Void
  ) async {
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      var finished = false
      var count = 0
      input.requestMediaDataWhenReady(on: queue) {
        while !finished && input.isReadyForMoreMediaData {
          if let sample = output.copyNextSampleBuffer(), input.append(sample) {
            count += 1
            if count % 15 == 0 { at(CMSampleBufferGetPresentationTimeStamp(sample).seconds) }
          } else {
            finished = true
            input.markAsFinished()
            done.resume()
          }
        }
      }
    }
  }
}
