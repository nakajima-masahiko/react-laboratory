import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { expect, test } from "@playwright/test";
import { SkiSession } from "../../src/experiments/white-descent/session";
import type { Input } from "../../src/experiments/white-descent/engine";
import type { TestAPI } from "../../src/experiments/white-descent/use-descent";
import { compareSnapshots } from "../../harness/white-descent/oracle.mjs";
declare global {
  interface Window {
    __WHITE_DESCENT__?: TestAPI;
  }
}
test.use({ trace: "off" });
const root = resolve(
  process.env.WD_ARTIFACT_ROOT ?? "validation-artifacts/white-descent-parity",
);
const fixture = JSON.parse(
  readFileSync("harness/white-descent/fixtures/parity.json", "utf8"),
) as { seeds: number[]; segments: { ticks: number; input: Input }[] };
for (const seed of fixture.seeds)
  test(`Node/browser fixed-tick parity seed ${seed}`, async ({
    page,
    context,
  }) => {
    await mkdir(join(root, "browser"), { recursive: true });
    if (seed === 23)
      await context.tracing.start({
        screenshots: true,
        snapshots: true,
        sources: false,
      });
    try {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`./?wdSeed=${seed}#/experiments/white-descent`);
      await expect(
        page.getByRole("button", { name: "滑走をはじめる" }),
      ).toBeVisible();
      await page.evaluate(() => window.__WHITE_DESCENT__!.clock("manual"));
      await page.getByRole("button", { name: "滑走をはじめる" }).click();
      const node = new SkiSession(seed);
      node.dispatch("start");
      const checkpoints = [];
      for (const segment of fixture.segments) {
        node.setInput(segment.input);
        node.stepTicks(segment.ticks);
        const actual = await page.evaluate((s) => {
          const api = window.__WHITE_DESCENT__!;
          api.setInput(s.input);
          api.stepTicks(s.ticks);
          return api.snapshot();
        }, segment);
        const expected = node.snapshot(),
          mismatches = compareSnapshots(expected, actual);
        checkpoints.push({ tick: actual.tick, expected, actual, mismatches });
        expect(mismatches).toEqual([]);
        expect(actual.tick).toBe(expected.tick);
        expect(actual.finishCount).toBe(expected.finishCount);
      }
      expect(node.race.phase).toBe("finished");
      expect(errors).toEqual([]);
      await page.screenshot({
        path: join(root, "browser", `parity-${seed}.png`),
      });
      await writeFile(
        join(root, "browser", `parity-${seed}.json`),
        JSON.stringify(
          {
            runId: process.env.WD_RUN_ID ?? "standalone",
            seed,
            tolerance: 1e-9,
            scope:
              "diagnostic: actual game instance with manual clock, NOT UI completion evidence",
            checkpoints,
          },
          null,
          2,
        ) + "\n",
      );
    } finally {
      if (seed === 23)
        await context.tracing.stop({
          path: join(root, "browser", "parity-23.trace.zip"),
        });
    }
  });

test("interruption cancels automatic input until explicitly requested again", async ({
  page,
}) => {
  await page.goto("./#/experiments/white-descent");
  await page.getByRole("button", { name: "滑走をはじめる" }).click();
  // #151: the UI start counts 3-2-1 first; starting releases all input.
  await expect(page.getByTestId("white-descent")).toHaveAttribute(
    "data-phase",
    "skiing",
  );
  await page.evaluate(() => window.__WHITE_DESCENT__!.auto(true));
  await expect
    .poll(() =>
      page.evaluate(() => window.__WHITE_DESCENT__!.snapshot().input.tuck),
    )
    .toBe(true);
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  await page.getByRole("button", { name: "滑走を再開" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__WHITE_DESCENT__!.snapshot().automation.enabled,
      ),
    )
    .toBe(false);
  await expect
    .poll(() => page.evaluate(() => window.__WHITE_DESCENT__!.snapshot().input))
    .toEqual({ steer: 0, tuck: false, brake: false });
});
