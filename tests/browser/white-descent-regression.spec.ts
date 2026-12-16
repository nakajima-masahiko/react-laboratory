import { expect, test } from "@playwright/test";
test("lint boundary regression: CandleCore, aquarium walk and aquarium depth", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./#/experiments/candle-core-lab");
  await expect(
    page.getByRole("heading", { name: "CandleCore Lab", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".ccl-chart canvas").first()).toBeVisible();
  await page
    .getByRole("button", { name: "Append one candle", exact: true })
    .click();
  await expect(page.locator(".ccl-lab")).toContainText("181");
  await page.goto("./#/experiments/aquarium-walk");
  await expect(
    page.getByTestId("aquarium-walk").locator("canvas"),
  ).toBeVisible();
  await page.getByRole("button", { name: "水族館に入る", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "水族館に入る", exact: true }),
  ).toHaveCount(0);
  await page.keyboard.down("KeyW");
  await page.keyboard.up("KeyW");
  await page.keyboard.press("Escape");
  await page.goto("./#/experiments/aquarium-ux");
  await expect(
    page
      .getByRole("img", {
        name: "魚群、大型生物、クラゲ、深海生物が漂う水中世界",
      })
      .locator("canvas"),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "海域" })
    .getByRole("button", { name: /深海/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "光の外にも、世界はある。" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
