import { test, expect } from '@playwright/test';
test.use({
  hasTouch: true,
  deviceScaleFactor: 2.75,
  viewport: { width: 392, height: 779 },
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--enable-unsafe-swiftshader'],
  },
});
test('汐見線の鑑賞 · 列車一覧と時間帯をタッチとキーボードで操作', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const picker = page.getByRole('button', { name: /列車を選択/ });
  const board = page.getByRole('dialog', { name: '列車を選択' });
  const clock = page.getByRole('slider', { name: '運行時刻' });
  const sky = button('光と時間');
  await page.goto('./#/experiments/railway-world');
  await button('一時停止').tap();
  await clock.fill('294');
  await sky.tap();
  await button('夕暮れ').tap();
  await expect(sky).toContainText('17:45');
  await expect(clock).toHaveValue('294');
  await expect(picker).toHaveAccessibleName(/快速通過待ち/);
  await page.getByLabel('景観時刻').press('ArrowRight');
  await expect(sky).toContainText('17:46');
  await button('閉じる').tap();
  await picker.tap();
  const local = board.getByRole('button', { name: /快速通過待ち.*普通 101.*汐見駅/ });
  const express = board.getByRole('button', { name: /走行中.*快速 301/ });
  await expect(local).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(express).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(picker).toBeFocused();
  await expect(button('編成追尾')).toHaveAttribute('aria-pressed', 'true');
  await button('運転席').tap();
  await expect(button('運転席')).toHaveAttribute('aria-pressed', 'true');
  await picker.tap();
  await expect(express).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(picker).toBeFocused();
  await picker.tap();
  await local.tap();
  await button('ホーム').tap();
  await expect(picker).toHaveAccessibleName(/普通 101.*快速通過待ち/);
  await sky.tap();
  await button('夜').tap();
  await button('映像のみ').tap();
  await button('操作を表示').tap();
  await expect(sky).toContainText('21:00');
  for (const [width, height] of [
    [392, 779],
    [844, 390],
    [360, 640],
    [375, 667],
    [430, 932],
    [820, 1180],
    [1280, 760],
  ]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: width % 2 ? 'light' : 'dark' });
    await expect(sky).toBeInViewport({ ratio: 0.99 });
    await sky.tap();
    const panel = page.getByRole('region', { name: '光と時間' });
    await expect
      .poll(() =>
        panel
          .locator('img')
          .evaluateAll(
            (images) => images.filter((i) => i instanceof HTMLImageElement && i.naturalWidth === 240).length,
          ),
      )
      .toBe(7);
    for (const name of ['夜明け', '夜', '映像のみ'])
      await expect(button(name)).toBeInViewport({ ratio: 0.99 });
    await button(width === 844 ? '昼' : '朝').tap();
    await button('閉じる').tap();
    await expect(clock).toHaveValue('294');
    expect(await page.getByRole('main').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await picker.tap();
    await expect(local).toBeInViewport();
    expect(await board.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    if (width === 844) await express.tap();
    else await page.touchscreen.tap(2, 2);
    await expect(board).toBeHidden();
  }
  await clock.fill('137');
  await expect(picker).toHaveAccessibleName(/停車中/);
  await button('再生').tap();
  await picker.tap();
  const ids = () =>
    board
      .getByRole('button')
      .evaluateAll((rows) => rows.map((r) => r.textContent?.match(/[↑↓].{2} \d+/)?.[0]));
  const original = await ids();
  await expect(express).toBeVisible();
  expect(await ids()).toEqual(original);
  await page.keyboard.press('Escape');
  await button('一時停止').tap();
  await button('15分遅延').tap();
  await button('一時停止').tap();
  await clock.fill('800');
  await expect(picker).toHaveAccessibleName(/始発抑止/);
  await picker.tap();
  await expect(board.getByRole('button', { name: /始発抑止.*301/ })).toHaveAttribute('aria-current', 'true');
  expect(errors).toEqual([]);
});
