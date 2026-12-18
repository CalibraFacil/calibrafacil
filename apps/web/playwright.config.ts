import { defineConfig, devices } from '@playwright/test'
import { PREVIEW_API_URL } from './e2e/preview-api-url'

const port = Number(process.env.PLAYWRIGHT_PORT ?? 4173)
const host = process.env.PLAYWRIGHT_HOST ?? '127.0.0.1'
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://${host}:${port}`
const shouldStartWebServer = !process.env.PLAYWRIGHT_BASE_URL
const previewDir = 'node_modules/.cache/e2e-dist'

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    locale: 'pt-BR',
  },
  webServer: shouldStartWebServer
    ? {
        command: `pnpm exec vite build --outDir ${previewDir} --emptyOutDir && pnpm exec vite preview --outDir ${previewDir} --host ${host} --port ${port} --strictPort`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: {
          VITE_API_URL: PREVIEW_API_URL,
          VITE_PORTAL_APP_URL:
            process.env.VITE_PORTAL_APP_URL ?? 'http://127.0.0.1:5174',
        },
      }
    : undefined,
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
