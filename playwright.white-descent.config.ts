import { defineConfig } from "@playwright/test";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import shared from "./playwright.config";
const runRoot = process.env.WD_ARTIFACT_ROOT;
const browserStage = process.env.WD_BROWSER_STAGE ?? "ui";
// Two preview servers can run side by side on different ports.
const port = process.env.WD_PORT || "4173";
const origin = `http://127.0.0.1:${port}/react-laboratory/`;
// Each test opens its own page and writes its own files. A real-time test
// slows down below 10 frames a second, so one of 4 CPUs stays free.
const workers =
  Number(process.env.WD_WORKERS) || (availableParallelism() >= 4 ? 3 : 1);
export default defineConfig({
  ...shared,
  testIgnore: [],
  testMatch:
    browserStage === "feedback"
      ? /white-descent-feedback\.spec\.ts/
      : browserStage === "trial"
        ? /white-descent-trial\.spec\.ts/
        : process.env.WD_PRODUCTION
          ? /white-descent-production.spec.ts/
          : process.env.WD_REGRESSION
            ? /(kart-rush|html-in-canvas|white-descent-regression)\.spec\.ts/
            : /white-descent(?:-parity|-carving|-matrix)?.spec.ts/,
  retries: 0,
  fullyParallel: true,
  workers,
  metadata: { runId: process.env.WD_RUN_ID ?? "standalone" },
  ...(runRoot
    ? {
        outputDir: join(runRoot, "browser", browserStage, "artifacts"),
        reporter: [
          ["list"],
          [
            "json",
            {
              outputFile: join(
                runRoot,
                "browser",
                browserStage,
                "results.json",
              ),
            },
          ],
          [
            "html",
            {
              outputFolder: join(runRoot, "browser", browserStage, "report"),
              open: "never",
            },
          ],
        ],
      }
    : {}),
  use: {
    ...shared.use,
    baseURL: process.env.WD_BASE_URL || origin,
    ...(process.env.WD_TRACE
      ? { trace: process.env.WD_TRACE as "on" | "off" }
      : {}),
    ...(process.env.PW_EXECUTABLE_PATH
      ? { launchOptions: { executablePath: process.env.PW_EXECUTABLE_PATH } }
      : {}),
  },
  webServer: process.env.WD_BASE_URL
    ? undefined
    : {
        command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
        url: origin,
        reuseExistingServer: false,
        timeout: 30_000,
      },
});
