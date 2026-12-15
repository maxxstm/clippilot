import { defineConfig } from 'vitest/config';

// Unit-Tests für die geteilte Edge-Function-Logik (_shared). Läuft unter Node; Imports nutzen .ts-Endungen wie in Deno.
export default defineConfig({
  test: { include: ['_shared/**/*.test.ts'], environment: 'node' },
});
