/* eslint-disable no-console -- Build-Skript, Ausgabe gewollt */
// Ergänzt dist/index.html nach `expo export` um PWA-Tags (Manifest, iOS-Homescreen) und deutsche Texte.
// Idempotent: mehrfaches Ausführen fügt nichts doppelt ein.
import { copyFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../dist/index.html', import.meta.url));
if (!existsSync(file)) {
  console.error('dist/index.html fehlt – zuerst `expo export --platform web` ausführen.');
  process.exit(1);
}

// Globale Regeln, die es nur im Browser gibt (Farben wie in src/theme/colors.ts)
const css = [
  'html,body{background:#0D0D13;color-scheme:dark}',
  'body{-webkit-tap-highlight-color:transparent;-webkit-font-smoothing:antialiased;overscroll-behavior-y:none}',
  '::selection{background:#4169E1;color:#FFFFFF}',
  // Tastatur-Fokus überall sichtbar; Felder zeigen ihn über ihren Rahmen
  ':focus:not(:focus-visible){outline:none}',
  ':focus-visible{outline:2px solid #8FA9FF;outline-offset:2px}',
  'input:focus-visible,textarea:focus-visible{outline:none}',
  'input:-webkit-autofill{-webkit-text-fill-color:#F4F5FA;box-shadow:inset 0 0 0 1000px #21212D}',
  '*{scrollbar-width:thin;scrollbar-color:#484A5C transparent}',
  '@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition-duration:0s!important;animation-duration:0s!important}}',
].join('');

const MARKER = '<!-- clippilot-pwa -->';
// Basis-Pfad beim Hosting in einem Unterordner (GitHub Pages: /clippilot), sonst leer (D-051)
const raw = (process.env.EXPO_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');
const base = raw ? (raw.startsWith('/') ? raw : `/${raw}`) : '';
let html = readFileSync(file, 'utf8');

if (!html.includes(MARKER)) {
  const tags = [
    MARKER,
    `<link rel="manifest" href="${base}/manifest.webmanifest" />`,
    '<meta name="description" content="Tägliche Video-Ideen, automatischer Schnitt und Posting für Creator." />',
    `<link rel="apple-touch-icon" href="${base}/icons/apple-touch-icon.png" />`,
    '<meta name="apple-mobile-web-app-capable" content="yes" />',
    '<meta name="mobile-web-app-capable" content="yes" />',
    '<meta name="apple-mobile-web-app-title" content="ClipPilot" />',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
    `<style>${css}</style>`,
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
// GitHub Pages: unbekannte Pfade (z. B. /clippilot/idea/123) liefern 404.html → gleiche App starten;
// .nojekyll, damit Ordner mit Unterstrich (_expo) ausgeliefert werden
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
copyFileSync(file, `${dist}404.html`);
writeFileSync(`${dist}.nojekyll`, '');
console.log(`PWA-Tags in dist/index.html geprüft (Basis-Pfad: ${base || '/'}).`);
