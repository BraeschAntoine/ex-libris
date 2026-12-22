import { defineConfig, devices } from '@playwright/test';

const URL_APPLI = 'http://localhost:8787';

export default defineConfig({
  testDir: 'tests/acceptance',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  expect: { timeout: 5_000 },
  timeout: 20_000,
  // Chromium complet : la version « headless shell » n'a pas de caméra.
  use: { channel: 'chromium', baseURL: URL_APPLI, locale: 'fr-FR', timezoneId: 'Europe/Paris', screenshot: 'only-on-failure' },
  projects: [
    { name: 'ordinateur', use: { ...devices['Desktop Chrome'] } },
    { name: 'telephone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    { command: 'node tests/acceptance/catalogue/serveur.ts', url: 'http://localhost:8788' },
    // Appli complète en local, avec une base jetable et le faux catalogue.
    { command: 'npm run dev:test', url: URL_APPLI, env: { CATALOGUE_URL: 'http://localhost:8788' } },
  ],
});
