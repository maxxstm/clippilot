Pod::Spec.new do |s|
  s.name           = 'ClipRender'
  s.version        = '1.0.0'
  s.summary        = 'Videoschnitt des ClipPilot-Studios mit AVFoundation'
  s.description    = 'Vorschau und Export des Schnitts auf dem Gerät (D-126)'
  s.author         = 'ClipPilot'
  s.homepage       = 'https://github.com/maxxstm/clippilot'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
