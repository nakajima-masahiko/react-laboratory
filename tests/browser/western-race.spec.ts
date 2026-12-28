import { expect, test } from '@playwright/test';

const PAGE = '#/experiments/western-race';

for (const viewport of [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`走りを観察できる ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.text().includes('Shader Error')) errors.push(m.text()); });
    await page.goto(PAGE);
    const race = page.getByTestId('western-race');
    await expect(race).toHaveAttribute('data-status', 'ready');
    await expect(race.locator('canvas')).toBeVisible();
    await expect(page.getByTestId('gait')).toContainText('襲歩');

    const drift = page.getByLabel('ずれの測定').locator('[data-ok="true"]');
    await expect(drift).toHaveCount(4);
    await page.getByRole('button', { name: 'イライジャ' }).click();
    await expect(page.getByRole('button', { name: 'イライジャ' })).toHaveAttribute('aria-pressed', 'true');
    for (const name of ['正面', '斜め後ろ', '1/10', '骨格']) {
      await page.getByRole('button', { name, exact: true }).click();
      await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
    // コマ送りを押すと止まる
    await page.getByRole('button', { name: '1コマ進める' }).click();
    await expect(page.getByRole('button', { name: '動かす' })).toBeVisible();
    await page.getByRole('button', { name: '1コマ戻す' }).click();
    await expect(drift).toHaveCount(4);

    await page.getByRole('button', { name: '等速' }).click();
    await page.getByRole('button', { name: '動かす' }).click();
    await page.getByRole('button', { name: '停止' }).click();
    await expect(page.getByTestId('gait')).toContainText('停止', { timeout: 90_000 });
    await expect(drift).toHaveCount(4);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
    await race.getByRole('link', { name: '← ホーム' }).click();
    await expect(page.getByRole('heading', { name: /西部直線競馬/ })).toBeVisible();
  });
}
