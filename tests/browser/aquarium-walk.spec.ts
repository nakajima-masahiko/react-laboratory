import { expect, test } from "@playwright/test";
const titles = [
  "黒潮の大きな旅",
  "いのちのうず潮",
  "珊瑚のひだまり",
  "ゆれる海の森",
  "海月のプラネタリウム",
  "深海の、その先へ",
];
for (const size of [
  { name: "desktop", width: 1440, height: 1100 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`${size.name}: enter, visit all exhibits, read guide and pause`, async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize(size);
    await page.goto("#/experiments/aquarium-walk");
    await expect(page.getByTestId("aquarium-walk")).toHaveAttribute(
      "data-scene-ready",
      "true",
    );
    const root = page.getByTestId("aquarium-walk");
    await root.screenshot({ path: testInfo.outputPath("entrance.png") });
    await page.getByRole("button", { name: "海をめぐる" }).click();
    await expect(
      page.getByRole("heading", { name: titles[0], exact: true }),
    ).toBeVisible();
    for (let i = 0; i < titles.length; i++) {
      await page
        .getByRole("button", { name: `0${i + 1} ${titles[i]}へ移動` })
        .click();
      await expect(
        page.getByRole("heading", { name: titles[i], exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "この海を知る ＋" }).click();
      await expect(root.locator(".aq-description")).toBeVisible();
      await root.screenshot({
        path: testInfo.outputPath(`exhibit-${i + 1}.png`),
      });
      await page.getByRole("button", { name: "解説を閉じる −" }).click();
    }
    await page.getByRole("button", { name: "動きを止める" }).click();
    await expect(
      page.getByRole("button", { name: "生きものを動かす" }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "館内案内" }).click();
    const guide = page.getByRole("region", { name: "館内案内" });
    await expect(guide.getByRole("button")).toHaveCount(7);
    await guide.screenshot({ path: testInfo.outputPath("guide.png") });
    await guide.getByRole("button", { name: /FLOATING STARS/ }).click();
    await expect(
      page.getByRole("heading", { name: titles[4], exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "左を見る" })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBeTruthy();
    expect(errors).toEqual([]);
  });
}
test("keyboard viewing, guide focus return and reduced motion preference", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("#/experiments/aquarium-walk");
  await expect(page.getByTestId("aquarium-walk")).toHaveAttribute(
    "data-scene-ready",
    "true",
  );
  await page.getByRole("button", { name: "海をめぐる" }).click();
  await expect(
    page.getByRole("button", { name: "生きものを動かす" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.down("ArrowRight");
  try {
    await expect(
      page.getByRole("heading", { name: titles[1], exact: true }),
    ).toBeVisible();
  } finally {
    await page.keyboard.up("ArrowRight");
  }
  await page.getByRole("button", { name: "館内案内" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "館内案内" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "館内案内" })).toBeFocused();
});
