import { defineConfig } from "@playwright/test";
import { join } from "node:path";
import shared from "./playwright.config";
const runRoot = process.env.WD_ARTIFACT_ROOT;
const browserStage = process.env.WD_BROWSER_STAGE ?? "ui";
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
    ...(process.env.PW_EXECUTABLE_PATH
      ? { launchOptions: { executablePath: process.env.PW_EXECUTABLE_PATH } }
      : {}),
    ...(process.env.WD_BASE_URL ? { baseURL: process.env.WD_BASE_URL } : {}),
  },
  ...(process.env.WD_BASE_URL ? { webServer: undefined } : {}),
});
