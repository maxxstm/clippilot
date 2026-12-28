import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 8081);

// In der CI darf kein Test mangels lokalem Stack übersprungen werden
if (process.env.E2E_REQUIRE_STACK) {
  const missing = ['E2E_MAILPIT_URL', 'E2E_SERVICE_KEY', 'E2E_IDEAS_URL', 'E2E_CRON_SECRET'].filter(
    (name) => !process.env[name],
  );
  if (missing.length) throw new Error(`Für die Browser-Tests fehlt: ${missing.join(', ')}`);
}

/** Web-Smoke-Tests gegen den statischen Web-Build (dist/). Vorher: npm run build:web */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'de-DE',
    // Die Abos kommen einmal am Tag beim Öffnen (D-079); nur plans.spec.ts prüft das
    storageState: {
      cookies: [],
      origins: [
        { origin: `http://localhost:${PORT}`, localStorage: [{ name: 'clippilot.paywall', value: '9999-12-31' }] },
      ],
    },
    trace: 'retain-on-failure',
    ...(process.env.PLAYWRIGHT_CHROME_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHROME_CHANNEL } : {}),
  },
  projects: [{ name: 'mobile-chrome', use: { ...devices['Pixel 7'] } }],
  webServer: {
    command: `npx serve -s dist -l ${PORT} --no-clipboard`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
