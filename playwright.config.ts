import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 4000 },
  reporter: "line",
  use: { baseURL, locale: "ar-SY", timezoneId: "Asia/Damascus", colorScheme: "light" },
  projects: [
    { name: "android", use: { ...devices["Pixel 7"], browserName: "chromium" } },
    { name: "iphone", use: { ...devices["iPhone 13"], browserName: "webkit" } },
  ],
  webServer: [
    { command: "npm run dev -- --port 4173 --strictPort", url: baseURL },
    { command: "npm run build && npx --no-install vite preview --host localhost --port 4186 --strictPort --base /VIMA/",
      url: "http://localhost:4186/VIMA/" },
  ],
});
