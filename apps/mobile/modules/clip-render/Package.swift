// swift-tools-version:5.9
// Nur für die Tests: Der Kern des Videoschnitts läuft ohne Expo auch auf dem Mac (GitHub Actions).
import PackageDescription

let package = Package(
  name: "ClipRenderCore",
  platforms: [.macOS(.v13), .iOS(.v16)],
  targets: [
    .target(name: "ClipRenderCore", path: "ios/Core"),
    .testTarget(name: "ClipRenderCoreTests", dependencies: ["ClipRenderCore"], path: "tests/ClipRenderCoreTests"),
  ]
)
