import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./integration",
  testMatch: "signin.spec.ts",
  workers: 1,
  timeout: 45000,
  use: { channel: process.env.CHROME_CHANNEL, trace: "off" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 1000 } } },
    {
      name: "mobile",
      use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
    },
  ],
});
