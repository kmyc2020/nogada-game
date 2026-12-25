import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// 클라우드 세션에는 Chromium이 미리 설치되어 있다(`playwright install` 금지).
// PW_CHROMIUM_PATH가 있으면 그것을, 없으면 세션 기본 경로를 쓰고, 둘 다 없으면(CI 등) Playwright가 설치한 브라우저를 쓴다.
const SESSION_CHROMIUM = '/opt/pw-browsers/chromium';
const executablePath =
  process.env.PW_CHROMIUM_PATH ?? (existsSync(SESSION_CHROMIUM) ? SESSION_CHROMIUM : undefined);
const launchOptions = executablePath ? { executablePath } : {};

const PORT = 4323;
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'off',
    launchOptions,
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'small',
      use: {
        viewport: { width: 360, height: 640 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  // e2e 스크립트가 먼저 빌드하고, 여기서는 빌드 결과를 미리보기 서버로 띄운다.
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !isCI,
    timeout: 30_000,
  },
});
