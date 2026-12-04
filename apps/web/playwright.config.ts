import { defineConfig, devices } from '@playwright/test'

const port = 4173

// iPhone 15 runs on WebKit. Hosts without WebKit's system libraries can set
// PW_IPHONE_ENGINE=chromium to keep the iPhone viewport, UA and touch on Chromium.
const iphoneEngine =
  process.env.PW_IPHONE_ENGINE === 'chromium' ? { browserName: 'chromium' as const } : {}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'on',
  },
  projects: [
    { name: 'iPhone 15', use: { ...devices['iPhone 15'], ...iphoneEngine } },
    { name: 'Pixel 7', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `VITE_LAB=1 pnpm build && pnpm preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
