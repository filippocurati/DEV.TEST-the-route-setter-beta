import { defineConfig, type ReporterDescription } from '@playwright/test';
import { browserProjects } from './scripts/con07-tooling';
import { holdSetsFixtureDirectory, prepareHoldSetsCommand } from './tests/e2e/support/holdSets';
import { prepareRouteStorage } from './scripts/e2e-route-storage.mjs';

const dotnetCommand = (
  globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } }
).process?.env?.DOTNET_COMMAND ?? 'dotnet';
const environment = (
  globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } }
).process?.env;
const frontendPort = Number(environment?.E2E_FRONTEND_PORT ?? 5173);
const backendPort = Number(environment?.E2E_BACKEND_PORT ?? 5080);
const reuseExistingServer = environment?.E2E_REUSE_SERVER === 'true';
const backendCommand = environment?.E2E_BACKEND_COMMAND
  ?? `"${dotnetCommand}" run --no-launch-profile --project ../backend/src/TheRouteSetter.Api/TheRouteSetter.Api.csproj --urls http://127.0.0.1:${backendPort}`;
// Set prese dei test in una cartella temporanea dedicata, ricreata prima di avviare il backend: i
// webServer partono prima del globalSetup e il backend accoda i collider solo alla discovery iniziale.
const holdSetsDirectory = holdSetsFixtureDirectory('e2e');
// Archivio vie in una cartella temporanea vuota per ogni esecuzione: mai la routes-data reale.
// Con E2E_REUSE_SERVER=true il backend gia avviato usa invece la propria configurazione.
const routeStorageRoot = prepareRouteStorage(environment ?? {});
const reporter: ReporterDescription[] = environment?.CI
  ? [['line'], ['junit', { outputFile: 'test-results/playwright-junit.xml' }], ['html', { open: 'never' }]]
  : [['line']];

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  reporter,
  // Verifica (senza modificarlo) che il backend serva il set di base con i collider pronti.
  globalSetup: './tests/e2e/support/globalSetup.ts',
  globalTeardown: './scripts/e2e-global-teardown.mjs',
  use: {
    baseURL: `http://127.0.0.1:${frontendPort}`,
    trace: 'on-first-retry',
  },
  // Optional matrix; an explicitly requested but unavailable browser fails rather than being skipped.
  projects: browserProjects(environment?.E2E_BROWSERS),
  webServer: [
    {
      command: `${prepareHoldSetsCommand(holdSetsDirectory)} && ${backendCommand}`,
      url: `http://127.0.0.1:${backendPort}/api/system/health`,
      reuseExistingServer,
      timeout: 120_000,
      env: { AssetStorage__HoldSetsDirectory: holdSetsDirectory, RouteStorage__RootPath: routeStorageRoot },
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${frontendPort}`,
      url: `http://127.0.0.1:${frontendPort}`,
      reuseExistingServer,
    },
  ],
});
