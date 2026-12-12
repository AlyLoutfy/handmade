import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4387'
export default defineConfig({
  testDir: 'tests',
  use: { baseURL, channel: process.env.PW_CHANNEL || undefined, screenshot: 'only-on-failure' },
  timeout: 45_000,
  webServer: {
    command: 'node server/index.ts',
    env: {
      NODE_ENV: 'test',
      PORT: '4387',
      DATA_DIR: ':memory:',
      DATABASE_URL: '',
      APP_URL: '',
      PAYMOB_SECRET_KEY: '',
      PAYMOB_PUBLIC_KEY: '',
      PAYMOB_HMAC_SECRET: '',
      PAYMOB_INTEGRATION_IDS: '',
    },
    url: baseURL + '/api/health',
    reuseExistingServer: false,
  },
})
