import Foundation

/// Der Schnitt, wie ihn `timeline.ts` beschreibt, plus die Dateien auf dem Gerät.
public struct Plan: Codable {
  public var timeline: Timeline
  /// Kennung der Quelle → Datei-Adresse (file://…)
  public var sources: [String: String]

  public init(timeline: Timeline, sources: [String: String]) {
    self.timeline = timeline
    self.sources = sources
  }

  public static func decode(_ json: String) throws -> Plan {
    try JSONDecoder().decode(Plan.self, from: Data(json.utf8))
  }

  public func url(_ id: String) throws -> URL {
    guard let raw = sources[id], let url = URL(string: raw), url.isFileURL else { throw RenderFailure.missingFile }
    return url
  }
}

public struct Timeline: Codable {
  public var clips: [Clip]
  public var subtitles: [Subtitle]
  public var subtitlesEnabled: Bool
  public var captionStyle: String
  public var captionY: Double
  public var texts: [TextItem]
  public var audio: [AudioItem]

  public init(
    clips: [Clip], subtitles: [Subtitle] = [], subtitlesEnabled: Bool = true, captionStyle: String = "outline",
    captionY: Double = 0.7, texts: [TextItem] = [], audio: [AudioItem] = []
  ) {
    self.clips = clips
    self.subtitles = subtitles
    self.subtitlesEnabled = subtitlesEnabled
    self.captionStyle = captionStyle
    self.captionY = captionY
    self.texts = texts
    self.audio = audio
  }
}

public struct Clip: Codable {
  public var id: String
  public var src: String?
  public var start: Double
  public var end: Double
  public var speed: Double
  public var volume: Double
  public var zoom: Double
  public var x: Double
  public var y: Double
  public var filter: String

  public init(
    id: String, src: String? = nil, start: Double, end: Double, speed: Double = 1, volume: Double = 1,
    zoom: Double = 1, x: Double = 0, y: Double = 0, filter: String = "none"
  ) {
    self.id = id
    self.src = src
    self.start = start
    self.end = end
    self.speed = speed
    self.volume = volume
    self.zoom = zoom
    self.x = x
    self.y = y
    self.filter = filter
  }

  public var source: String { src ?? id }
  /// Länge im fertigen Video, also nach dem Tempo.
  public var length: Double { max(0, end - start) / speed }
}

public struct Subtitle: Codable {
  public var start: Double
  public var end: Double
  public var text: String
  public init(start: Double, end: Double, text: String) {
    self.start = start
    self.end = end
    self.text = text
  }
}

public struct TextItem: Codable {
  public var id: String
  public var text: String
  public var start: Double
  public var end: Double
  public var x: Double
  public var y: Double
  public var size: Double
  public var style: String
  public init(
    id: String, text: String, start: Double, end: Double, x: Double = 0.5, y: Double = 0.3, size: Double = 96,
    style: String = "outline"
  ) {
    self.id = id
    self.text = text
    self.start = start
    self.end = end
    self.x = x
    self.y = y
    self.size = size
    self.style = style
  }
}

public struct AudioItem: Codable {
  public var id: String
  public var kind: String
  public var duration: Double
  public var at: Double
  public var volume: Double
  public init(id: String, kind: String, duration: Double, at: Double = 0, volume: Double = 1) {
    self.id = id
    self.kind = kind
    self.duration = duration
    self.at = at
    self.volume = volume
  }
}

public enum RenderFailure: String, Error, LocalizedError {
  case missingFile = "missing_file"
  case noVideo = "no_video"
  case noAudio = "no_audio"
  case failed = "failed"

  public var errorDescription: String? { rawValue }
}
