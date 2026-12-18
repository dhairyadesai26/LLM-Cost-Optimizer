import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: "http://127.0.0.1:3030",
    channel: process.env.CHROME_CHANNEL,
    trace: "retain-on-failure",
  },
  webServer: {
    env: { SITE_URL: "http://127.0.0.1:3030" },
    command: "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3030",
    url: "http://127.0.0.1:3030",
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 1000 } } },
    {
      name: "mobile",
      use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
    },
  ],
});
