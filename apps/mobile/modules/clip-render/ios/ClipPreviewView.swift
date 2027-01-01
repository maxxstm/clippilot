import AVFoundation
import ExpoModulesCore
import UIKit

/// Spielt den Schnitt live ab, ohne ihn vorher zu berechnen. Jedes Bild kommt aus demselben Compositor wie
/// beim Export, nur in halber Größe.
class ClipPreviewView: ExpoView {
  let onState = EventDispatcher()

  private let player = AVPlayer()
  private let playerLayer = AVPlayerLayer()
  private var plan: Plan?
  private var built: Built?
  private var structure = ""
  private var generation = 0
  private var timeObserver: Any?
  private var endObserver: NSObjectProtocol?
  private var playing = false
  private var wanted: Double = 0
  private var seeking = false

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
    playerLayer.player = player
    playerLayer.videoGravity = .resizeAspect
    layer.addSublayer(playerLayer)
    player.actionAtItemEnd = .pause
    timeObserver = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 30), queue: .main) {
      [weak self] _ in
      guard let self, self.playing else { return }
      self.wanted = self.player.currentTime().seconds
      self.report()
    }
  }

  deinit {
    if let timeObserver { player.removeTimeObserver(timeObserver) }
    if let endObserver { NotificationCenter.default.removeObserver(endObserver) }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    playerLayer.frame = bounds
  }

  /// Neuer Stand. Hat sich nur das Aussehen geändert (Text, Filter, Ausschnitt), bleibt das Video geladen.
  func load(_ json: String) {
    generation += 1
    let current = generation
    guard let next = try? Plan.decode(json), !next.timeline.clips.isEmpty else {
      player.replaceCurrentItem(with: nil)
      plan = nil
      built = nil
      structure = ""
      return
    }
    Task { @MainActor [weak self] in
      guard let built = try? await Builder.build(next), let self, current == self.generation else { return }
      built.videoComposition.renderSize = CGSize(width: Layout.width / 2, height: Layout.height / 2)
      let signature = Self.signature(next)
      self.plan = next
      self.built = built
      if signature == self.structure, let item = self.player.currentItem {
        item.videoComposition = built.videoComposition
        item.audioMix = built.audioMix
        self.report()
        return
      }
      self.structure = signature
      self.setPlaying(false)
      let item = AVPlayerItem(asset: built.composition)
      item.videoComposition = built.videoComposition
      item.audioMix = built.audioMix
      item.audioTimePitchAlgorithm = .spectral
      if let observer = self.endObserver { NotificationCenter.default.removeObserver(observer) }
      self.endObserver = NotificationCenter.default.addObserver(
        forName: .AVPlayerItemDidPlayToEndTime, object: item, queue: .main
      ) { [weak self] _ in
        guard let self else { return }
        self.wanted = self.built?.duration.seconds ?? 0
        self.setPlaying(false)
        self.report()
      }
      self.player.replaceCurrentItem(with: item)
      self.seek(min(self.wanted, built.duration.seconds))
    }
  }

  /// Alles, was die Spuren verändert. Lautstärke steckt im Audio-Mix und braucht kein neues Video.
  private static func signature(_ plan: Plan) -> String {
    let clips = plan.timeline.clips.map {
      "\(plan.sources[$0.source] ?? "")|\($0.start)|\($0.end)|\($0.speed)|\($0.volume > 0)"
    }
    let audio = plan.timeline.audio.map { "\($0.id)|\($0.at)|\($0.volume > 0)" }
    return (clips + audio).joined(separator: ";")
  }

  func seek(_ time: Double) {
    wanted = max(0, min(time, built?.duration.seconds ?? time))
    report()
    chase()
  }

  /// Beim Wischen kommen viele Sprünge: immer nur einer läuft, danach der neueste.
  private func chase() {
    if seeking || player.currentItem == nil { return }
    let target = wanted
    seeking = true
    // Genau auf dem Ende liegt kein Bild mehr
    let end = (built?.duration.seconds ?? target) - 1.0 / 60
    player.seek(
      to: Builder.time(max(0, min(target, end))), toleranceBefore: .zero, toleranceAfter: .zero
    ) { [weak self] _ in
      DispatchQueue.main.async {
        guard let self else { return }
        self.seeking = false
        if !self.playing && abs(self.wanted - target) > 0.001 { self.chase() }
      }
    }
  }

  func play() {
    guard player.currentItem != nil, let built else { return }
    let session = AVAudioSession.sharedInstance()
    // Auch mit Stummschalter hörbar; während einer Sprachaufnahme nichts umstellen
    if session.category != .playAndRecord {
      try? session.setCategory(.playback, mode: .moviePlayback)
      try? session.setActive(true)
    }
    if wanted >= built.duration.seconds - 0.05 {
      wanted = 0
      player.seek(to: .zero, toleranceBefore: .zero, toleranceAfter: .zero)
    }
    setPlaying(true)
    player.play()
    report()
  }

  func pause() {
    player.pause()
    if playing {
      setPlaying(false)
      report()
    }
  }

  private func setPlaying(_ value: Bool) { playing = value }

  private func report() {
    guard let plan, let built else { return }
    var boxes: [String: [Double]] = [:]
    for (id, box) in Overlay.boxes(plan.timeline, at: wanted) {
      boxes[id] = [Double(box.minX), Double(box.minY), Double(box.width), Double(box.height)]
    }
    var index = 0
    var offset = 0.0
    for (i, clip) in plan.timeline.clips.enumerated() {
      index = i
      offset += clip.length
      if wanted < offset { break }
    }
    let size = index < built.sizes.count ? built.sizes[index] : .zero
    onState([
      "time": wanted, "playing": playing, "boxes": boxes,
      "width": Double(size.width), "height": Double(size.height),
    ])
  }
}
