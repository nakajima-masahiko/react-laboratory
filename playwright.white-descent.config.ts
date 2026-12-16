import { defineConfig } from "@playwright/test";
import shared from "./playwright.config";
export default defineConfig({
  ...shared,
  testIgnore: [],
  testMatch: process.env.WD_PRODUCTION
    ? /white-descent-production.spec.ts/
    : process.env.WD_REGRESSION
      ? /(kart-rush|html-in-canvas|white-descent-regression)\.spec\.ts/
      : /white-descent.spec.ts/,
  retries: 0,
  use: {
    ...shared.use,
    ...(process.env.PW_EXECUTABLE_PATH
      ? { launchOptions: { executablePath: process.env.PW_EXECUTABLE_PATH } }
      : {}),
    ...(process.env.WD_BASE_URL ? { baseURL: process.env.WD_BASE_URL } : {}),
  },
  ...(process.env.WD_BASE_URL ? { webServer: undefined } : {}),
});
