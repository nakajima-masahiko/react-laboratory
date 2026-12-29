import type { Locator, Page } from "@playwright/test";
// The card drops a tap at the same spot within 0.45 s of an accepted one
// (#151). A script can be that quick: resume, blur, resume. These helpers
// press at the pace of a person, so an intended press always counts.
const GUARD_MS = 450;
const pressed = new WeakMap<Page, number>();
/** Notes a press made without pressCard. */
export const cardPressed = (page: Page) => void pressed.set(page, Date.now());
/** Presses a card button, after the guard of the previous press is over. */
export async function pressCard(
  button: Locator,
  how: "tap" | "click" = "click",
) {
  const page = button.page();
  const rest = (pressed.get(page) ?? 0) + GUARD_MS + 50 - Date.now();
  if (rest > 0) await new Promise((resolve) => setTimeout(resolve, rest));
  await button[how]();
  cardPressed(page);
}
/** From the first screen on to the title of the course last chosen. */
export async function enter(page: Page) {
  await page.getByTestId("wd-ready").press("Enter");
}
/** From the title to the map of a group of courses. */
export async function openGroup(page: Page, group: "open" | "world" | "secret") {
  await page.getByTestId("wd-course-open").click();
  await page.getByRole("button", { name: "入口へもどる" }).click();
  await page.getByTestId(`wd-door-${group}`).click();
}
/** Unfolds the weather and the pace on a map. */
export async function openConditions(page: Page) {
  await page.locator(".wd-weather summary").click();
}
