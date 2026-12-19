import { expect, test } from "@playwright/test";
test("release build exposes no test controls and works through normal UI", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("link", { name: /WHITE DESCENT/ }).click();
  await expect(
    page.getByTestId("white-descent").locator("canvas"),
  ).toBeVisible();
  expect(await page.evaluate(() => "__WHITE_DESCENT__" in window)).toBe(false);
  await page.getByRole("button", { name: "滑走をはじめる" }).click();
  // #151: the full course counts 3-2-1 before the run starts.
  await expect(page.getByTestId("white-descent")).toHaveAttribute(
    "data-phase",
    "skiing",
  );
  await expect
    .poll(async () => Number(await page.getByTestId("wd-speed").textContent()))
    .toBeGreaterThan(10);
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  await expect(page.getByTestId("white-descent")).toHaveAttribute(
    "data-phase",
    "paused",
  );
  expect(await page.evaluate(() => "__WHITE_DESCENT__" in window)).toBe(false);
});

test("release trial starts without diagnostics or test overrides", async ({
  page,
}) => {
  await page.goto("./?wdTrial=C&wdSeed=1#/experiments/white-descent/trial");
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  await page.getByRole("button", { name: "滑走をはじめる" }).click();
  await expect(page.getByTestId("white-descent")).toHaveAttribute(
    "data-phase",
    "skiing",
  );
  await expect
    .poll(async () => Number(await page.getByTestId("wd-speed").textContent()))
    .toBeGreaterThan(10);
  expect(await page.evaluate(() => "__WHITE_DESCENT__" in window)).toBe(false);
  expect(await canvas.getAttribute("data-render-tick")).toBeNull();
  expect(await canvas.getAttribute("data-spray")).toBeNull();
});

test("release trial-plus supports real touch without diagnostics", async ({
  browser,
}, info) => {
  const context = await browser.newContext({
    baseURL: info.project.use.baseURL,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  try {
    const page = await context.newPage();
    await page.goto(
      "./?wdTrial=C&wdSeed=1#/experiments/white-descent/trial-plus",
    );
    await page.getByRole("button", { name: "滑走をはじめる" }).tap();
    await expect(page.getByTestId("cross-pad")).toBeVisible();
    await expect
      .poll(async () =>
        Number(await page.getByTestId("wd-speed").textContent()),
      )
      .toBeGreaterThan(10);
    expect(await page.evaluate(() => "__WHITE_DESCENT__" in window)).toBe(
      false,
    );
    expect(
      await page.locator("canvas").getAttribute("data-render-tick"),
    ).toBeNull();
    await page.getByRole("button", { name: "一時停止" }).tap();
    await expect(page.getByRole("button", { name: "リトライ" })).toBeVisible();
  } finally {
    await context.close();
  }
});
