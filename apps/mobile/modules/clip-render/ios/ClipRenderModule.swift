import ExpoModulesCore

/// Brücke zwischen der App (TypeScript) und dem Videoschnitt in `Core/`.
public class ClipRenderModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ClipRender")

    Events("onProgress")

    AsyncFunction("probe") { (uri: String, audio: Bool) async throws -> Double in
      try await Self.coded { try await Media.duration(try Self.file(uri), audio: audio) }
    }

    AsyncFunction("stills") { (uri: String, times: [Double], width: Int, height: Int) async throws -> [String] in
      try await Self.coded { try await Media.stills(try Self.file(uri), times: times, width: width, height: height) }
    }

    AsyncFunction("speech") { (plan: String) async throws -> String in
      try await Self.coded { try await Media.speech(try Plan.decode(plan)).base64EncodedString() }
    }

    AsyncFunction("render") { (plan: String) async throws -> String in
      try await Self.coded {
        let target = FileManager.default.temporaryDirectory.appendingPathComponent("clippilot-\(UUID().uuidString).mp4")
        try await Exporter.export(try Plan.decode(plan), to: target) { ratio in
          self.sendEvent("onProgress", ["ratio": ratio])
        }
        return target.absoluteString
      }
    }

    View(ClipPreviewView.self) {
      Events("onState")

      Prop("plan") { (view: ClipPreviewView, plan: String) in
        view.load(plan)
      }

      AsyncFunction("seek") { (view: ClipPreviewView, time: Double) in
        view.seek(time)
      }

      AsyncFunction("play") { (view: ClipPreviewView) in
        view.play()
      }

      AsyncFunction("pause") { (view: ClipPreviewView) in
        view.pause()
      }
    }
  }

  private static func file(_ uri: String) throws -> URL {
    guard let url = URL(string: uri), url.isFileURL else { throw RenderFailure.missingFile }
    return url
  }

  /// Die App unterscheidet Fehler an ihrem Code (`missing_file`, `no_video` …).
  private static func coded<T>(_ work: () async throws -> T) async throws -> T {
    do {
      return try await work()
    } catch let failure as RenderFailure {
      throw Exception(name: "ClipRenderError", description: failure.rawValue, code: failure.rawValue)
    } catch {
      throw Exception(name: "ClipRenderError", description: error.localizedDescription, code: "failed")
    }
  }
}
