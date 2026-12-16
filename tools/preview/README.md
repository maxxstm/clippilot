# Handy-Vorschau (Artifact)

Statische Vorschau ohne Login/Backend. Nutzt DemoIdeaGenerator, Timeline und BrowserRenderEngine der App.

Build: `NODE_PATH=node_modules npx esbuild tools/preview/app.ts --bundle --minify --format=iife --outfile=<out>/app.js` und `index.html` daneben kopieren.
