/* eslint-disable no-console -- Build-Skript, Ausgabe gewollt */
// Ergänzt dist/index.html nach `expo export` um PWA-Tags (Manifest, iOS-Homescreen) und deutsche Texte.
// Idempotent: mehrfaches Ausführen fügt nichts doppelt ein.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../dist/index.html', import.meta.url));
if (!existsSync(file)) {
  console.error('dist/index.html fehlt – zuerst `expo export --platform web` ausführen.');
  process.exit(1);
}

// Globale Regeln, die es nur im Browser gibt (Farben wie in src/theme/colors.ts)
const css = [
  'html,body{background:#070708;color-scheme:dark}',
  'body{-webkit-tap-highlight-color:transparent;-webkit-font-smoothing:antialiased;overscroll-behavior-y:none}',
  '::selection{background:#E5007D;color:#FFFFFF}',
  // Tastatur-Fokus überall sichtbar; Felder zeigen ihn über ihren Rahmen
  ':focus:not(:focus-visible){outline:none}',
  ':focus-visible{outline:2px solid #FF5CB3;outline-offset:2px}',
  'input:focus-visible,textarea:focus-visible{outline:none}',
  'input:-webkit-autofill{-webkit-text-fill-color:#FFFFFF;box-shadow:inset 0 0 0 1000px #212124}',
  '*{scrollbar-width:thin;scrollbar-color:#56565E transparent}',
  '@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition-duration:0s!important;animation-duration:0s!important}}',
].join('');

// Schutz gegen eingeschleusten Code (D-100): Skripte nur aus der App selbst, Daten nur zum eigenen Server.
// Bilder und Videos kommen von wechselnden Adressen (Openverse, Pexels, YouTube), deshalb dort nur https.
const server = process.env.EXPO_PUBLIC_SUPABASE_URL ? new URL(process.env.EXPO_PUBLIC_SUPABASE_URL).origin : null;
const policy = [
  "default-src 'self'",
  // WebAssembly braucht der Ton-Encoder beim Rendern
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  `img-src 'self' https: data: blob: ${server}`,
  `media-src 'self' https: data: blob: ${server}`,
  // videos.pexels.com: Autocut lädt die B-Roll auf das Gerät (D-141)
  `connect-src 'self' data: blob: ${server} https://videos.pexels.com`,
  'frame-src https://www.instagram.com https://www.youtube-nocookie.com https://www.youtube.com https://www.tiktok.com',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');
if (!server) console.warn('EXPO_PUBLIC_SUPABASE_URL fehlt, die Seite bekommt keine Content-Security-Policy.');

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
    '<meta name="apple-mobile-web-app-title" content="Max Media AI" />',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
    `<style>${css}</style>`,
  ].join('\n    ');
  if (server)
    html = html.replace(
      /<meta charset="utf-8" ?\/?>/i,
      (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
    );
  html = html.replace('</head>', `    ${tags}\n  </head>`);
  html = html.replace(
    /<noscript>[\s\S]*?<\/noscript>/,
    '<noscript>Bitte aktiviere JavaScript, um Max Media AI zu nutzen.</noscript>',
  );
  html = html.replace('<meta httpEquiv="X-UA-Compatible"', '<meta http-equiv="X-UA-Compatible"');
  html = html.replace('initial-scale=1, shrink-to-fit=no', 'initial-scale=1, viewport-fit=cover');
  writeFileSync(file, html);
}
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
// Android verifiziert darüber, dass die App aus dem Play Store zu dieser Adresse gehört (D-087).
// ANDROID_CERT_SHA256: Fingerabdrücke aus der Play Console, mit Komma getrennt.
const fingerprints = (process.env.ANDROID_CERT_SHA256 || '')
  .split(',')
  .map((f) => f.trim())
  .filter(Boolean);
if (fingerprints.length) {
  mkdirSync(`${dist}.well-known`, { recursive: true });
  const statements = [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: 'app.clippilot', sha256_cert_fingerprints: fingerprints },
    },
  ];
  writeFileSync(`${dist}.well-known/assetlinks.json`, JSON.stringify(statements, null, 2));
}
// GitHub Pages: unbekannte Pfade (z. B. /clippilot/idea/123) liefern 404.html → gleiche App starten;
// .nojekyll, damit Ordner mit Unterstrich (_expo) ausgeliefert werden
// Ohne Unterordner (Cloudflare Pages) stört die Datei: Ohne sie liefert Cloudflare die App mit Status 200.
if (base) copyFileSync(file, `${dist}404.html`);
writeFileSync(`${dist}.nojekyll`, '');
console.log(`PWA-Tags in dist/index.html geprüft (Basis-Pfad: ${base || '/'}).`);
