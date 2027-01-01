import { expect, test } from '@playwright/test';

const PAGE = '#/experiments/pterosaur-launch';

test('作品ギャラリーの最後から開ける', async ({ page }) => {
  await page.goto('');
  const works = page.getByRole('link', { name: /体験する/ });
  await expect(works.last()).toContainText('翼竜の離陸');
  await works.last().click();
  await expect(page.getByRole('heading', { level: 1, name: '翼竜の離陸' })).toBeVisible();
});

for (const viewport of [{ width: 1180, height: 820 }, { width: 390, height: 844 }]) {
  test(`再生・局面・骨格表示を操作できる (${viewport.width}px)`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text());
    });
    await page.setViewportSize(viewport);
    await page.goto(PAGE);
    const slider = page.getByRole('slider', { name: '時刻' });
    await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(-0.35);
    await page.getByRole('button', { name: '一時停止' }).click();
    await expect(page.getByRole('button', { name: '再生', exact: true })).toBeVisible();

    await page.getByRole('button', { name: '前肢で跳ぶ' }).click();
    await expect(page.getByRole('heading', { level: 2, name: '前肢で跳ぶ' })).toBeVisible();
    await expect(page.getByText('接地 手だけ')).toBeVisible();
    await slider.fill('2');
    await expect(page.getByText('接地 なし')).toBeVisible();

    const skeleton = page.getByRole('button', { name: '骨格を透視' });
    await skeleton.click();
    await expect(skeleton).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}
