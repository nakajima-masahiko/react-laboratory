import { test, expect } from '@playwright/test';

test.use({
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--enable-unsafe-swiftshader'],
  },
});
const devices = [
  { width: 1280, height: 800 },
  { width: 820, height: 1180 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
];
for (const viewport of devices)
  for (const colorScheme of ['light', 'dark'] as const) {
    test('汐見線 ' + viewport.width + ' ' + colorScheme, async ({ page }, info) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      await page.goto('./');
      await page.getByRole('link', { name: /RAILWAY WORLD/ }).click();
      const ui = page.getByRole('main').filter({ has: page.getByLabel('汐見線 3D風景') });
      const button = (name: string) => ui.getByRole('button', { name, exact: true });
      const seek = async (time: number) => {
        if (await button('一時停止').isVisible()) await button('一時停止').click();
        await ui.getByRole('slider').fill(String(time));
        await expect(button('再生')).toBeVisible();
        await page.evaluate(
          () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        );
      };
      const shot = async (name: string) => {
        expect(await ui.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        if (colorScheme === 'light') await page.screenshot({ path: info.outputPath(name + '.png') });
      };
      await button('一時停止').click();
      await seek(294);
      await expect(ui).toContainText('快速の通過待ち');
      await shot('overtake');
      const quality = ui.getByRole('combobox', { name: '描画品質' });
      await expect(quality).toHaveValue('Auto');
      if (colorScheme === 'light') {
        // Each viewport changes profile while paused. Time and train must be retained.
        const profile = { 1280: 'Ultra', 820: 'High', 390: 'Low', 844: 'Standard' }[viewport.width]!;
        await quality.selectOption(profile);
        await button('車両近景').click();
        await expect(button('車両近景')).toHaveAttribute('aria-pressed', 'true');
        await expect(quality).toHaveValue(profile);
        await expect(ui).toContainText('07:04:54');
        await button('駅設備').click();
        await expect(button('駅設備')).toHaveAttribute('aria-pressed', 'true');
        await shot('station');
        await quality.selectOption('Auto');
        await button('ホーム').click();
      }
      const state = await ui.locator('footer').innerText();
      await button('5×').click();
      await button('再生').click();
      await seek(294);
      await expect(ui).toContainText('07:04:54');
      expect(await ui.locator('footer').innerText()).toBe(state);
      await button('運転席').click();
      await seek(322);
      await shot('cab');
      await button('上空俯瞰').click();
      await expect(button('上空俯瞰')).toHaveAttribute('aria-pressed', 'true');
      await ui.getByLabel('駅', { exact: true }).selectOption('3');
      await expect(button('ホーム')).toHaveAttribute('aria-pressed', 'true');
      await button('指令').click();
      await seek(294);
      await shot('dispatch');
      await ui.getByRole('button', { name: /快速 301/ }).click();
      await expect(button('編成追尾')).toHaveAttribute('aria-pressed', 'true');
      await expect(ui.getByLabel('列車', { exact: true })).toHaveValue('1');
      await button('15分遅延').click();
      await seek(800);
      await expect(ui).toContainText('始発抑止');
      await button('判断へ').click();
      await expect(ui.getByRole('table')).toContainText('4519.3');
      await shot('compare');
      await button('待避を維持').click();
      await seek(320);
      await expect(ui).toContainText('快速の通過待ち');
      await button('判断へ').click();
      await button('普通を先に出す').click();
      await seek(320);
      await expect(ui).toContainText('走行中');
      await button('リセット').click();
      await expect(ui).toContainText('A 平常運転');
      await ui.getByRole('link').click();
      await page.getByRole('link', { name: /RAILWAY WORLD/ }).click();
      await page.reload();
      await expect(button('指令')).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
