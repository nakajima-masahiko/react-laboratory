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
