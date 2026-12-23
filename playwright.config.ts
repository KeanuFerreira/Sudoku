import { defineConfig, devices } from "@playwright/test";

// Safari's engine only runs where its browser is installed (in CI); Chromium runs everywhere.
const withWebKit = !!process.env.CI;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:4173", trace: process.env.CI ? "retain-on-failure" : "off" },
  webServer: { command: "npm run preview -- --port 4173 --strictPort", url: "http://localhost:4173", reuseExistingServer: !process.env.CI },
  projects: [
    { name: "phone-chromium", use: { ...devices["iPhone 15"], browserName: "chromium" } },
    { name: "tablet-chromium", use: { ...devices["iPad Pro 11 landscape"], browserName: "chromium" } },
    ...(withWebKit
      ? [
          { name: "phone-webkit", use: { ...devices["iPhone 15"] } },
          { name: "tablet-webkit", use: { ...devices["iPad Pro 11 landscape"] } },
        ]
      : []),
  ],
});
