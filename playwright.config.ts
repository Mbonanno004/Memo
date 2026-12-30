import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4173' },
  webServer: [
    {
      command: 'npx vite preview --outDir dist-test --port 4173 --strictPort',
      port: 4173,
      reuseExistingServer: !process.env.CI,
    },
    { command: 'node e2e/server.ts', port: 4174, reuseExistingServer: !process.env.CI },
  ],
})
