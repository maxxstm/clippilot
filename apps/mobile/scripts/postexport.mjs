/* eslint-disable no-console -- Build-Skript, Ausgabe gewollt */
// Ergänzt dist/index.html nach `expo export` um PWA-Tags (Manifest, iOS-Homescreen) und deutsche Texte.
// Idempotent: mehrfaches Ausführen fügt nichts doppelt ein.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../dist/index.html', import.meta.url));
if (!existsSync(file)) {
  console.error('dist/index.html fehlt – zuerst `expo export --platform web` ausführen.');
  process.exit(1);
}

const MARKER = '<!-- clippilot-pwa -->';
let html = readFileSync(file, 'utf8');

if (!html.includes(MARKER)) {
  const tags = [
    MARKER,
    '<link rel="manifest" href="/manifest.webmanifest" />',
    '<meta name="description" content="Tägliche Video-Ideen, automatischer Schnitt und Posting für Creator." />',
    '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />',
    '<meta name="apple-mobile-web-app-capable" content="yes" />',
    '<meta name="mobile-web-app-capable" content="yes" />',
    '<meta name="apple-mobile-web-app-title" content="ClipPilot" />',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  ].join('\n    ');
  html = html.replace('</head>', `    ${tags}\n  </head>`);
  html = html.replace(
    /<noscript>[\s\S]*?<\/noscript>/,
    '<noscript>Bitte aktiviere JavaScript, um ClipPilot zu nutzen.</noscript>',
  );
  html = html.replace('<meta httpEquiv="X-UA-Compatible"', '<meta http-equiv="X-UA-Compatible"');
  html = html.replace('initial-scale=1, shrink-to-fit=no', 'initial-scale=1, viewport-fit=cover');
  writeFileSync(file, html);
}
console.log('PWA-Tags in dist/index.html geprüft.');
