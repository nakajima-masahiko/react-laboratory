import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "aquarium-walk.spec.ts",
  outputDir: "validation-artifacts/aquarium",
  timeout: 180_000,
  workers: 1,
  retries: 0,
  expect: { timeout: 30_000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4175/react-laboratory/",
    viewport: { width: 1440, height: 1100 },
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
      ],
    },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  // The aquarium does not depend on the private candle-core experiment.
  webServer: {
    command: "npx vite --host 127.0.0.1 --port 4175 --strictPort",
    url: "http://127.0.0.1:4175/react-laboratory/",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
