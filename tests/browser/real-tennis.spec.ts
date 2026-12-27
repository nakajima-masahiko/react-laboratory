import { expect, test } from '@playwright/test';

const PAGE = '#/experiments/real-tennis';

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
  { width: 320, height: 568 },
  { width: 844, height: 390 },
  { width: 568, height: 320 },
]) {
  test(`試合とフォーム研究を操作できる ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(PAGE);
    const game = page.getByTestId('real-tennis');
    await expect(game.locator('canvas')).toBeVisible();
    await expect(game).toHaveAttribute('data-phase', 'title');
    // はじめるボタンはスクロールせずに見えている
    await expect(page.getByRole('button', { name: '試合をはじめる' })).toBeInViewport({ ratio: 1 });

    await page.getByRole('button', { name: '試合をはじめる' }).click();
    await expect(game).toHaveAttribute('data-phase', 'serve');
    await expect(async () => {
      await page.keyboard.press('Space');
      await expect(game).toHaveAttribute('data-phase', 'toss', { timeout: 500 });
    }).toPass();
    await page.getByRole('button', { name: '一時停止' }).click();
    await expect(page.getByRole('dialog', { name: '一時停止' })).toBeVisible();
    await expect(game).toHaveAttribute('data-phase', 'paused');
    await page.getByRole('button', { name: 'タイトルへ' }).click();
    await expect(game).toHaveAttribute('data-phase', 'title');

    await page.getByRole('button', { name: 'フォーム研究' }).click();
    await expect(game).toHaveAttribute('data-phase', 'lab');
    await page.getByRole('button', { name: 'サーブ', exact: true }).click();
    await page.getByRole('button', { name: 'トロフィー' }).click();
    await expect(page.getByRole('button', { name: '再生', exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('table', { name: '関節の角度' })).toContainText('左膝の曲がり');
    await page.getByRole('button', { name: '閉じる' }).click();
    await expect(game).toHaveAttribute('data-phase', 'title');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test('練習で打ち返せる', async ({ page }) => {
  await page.goto(PAGE);
  await page.getByRole('button', { name: '軽量' }).click();
  await page.getByRole('button', { name: '練習' }).click();
  await expect(page.getByTestId('real-tennis')).toHaveAttribute('data-phase', 'rally');
  // 輪が出ている間に押せば、時機に応じた評価が出る
  await expect(async () => {
    await page.keyboard.press('Space');
    await expect(page.locator('.rt-feedback')).toBeVisible({ timeout: 250 });
  }).toPass({ timeout: 60_000 });
  await expect(page.locator('.rt-feedback')).toContainText('km/h');
});

test('タッチ端末では操作パッドで打てる', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:4173/react-laboratory/${PAGE}`);
  await page.getByRole('button', { name: '試合をはじめる' }).tap();
  const drive = page.getByRole('button', { name: 'ドライブ' });
  await expect(drive).toBeInViewport({ ratio: 1 });
  await expect(async () => {
    await drive.tap();
    await expect(page.getByTestId('real-tennis')).toHaveAttribute('data-phase', 'toss', { timeout: 500 });
  }).toPass();
  await context.close();
});

test('動画でないファイルを選ぶと、理由を表示する', async ({ page }) => {
  await page.goto(PAGE);
  await page.getByRole('button', { name: '自分の動画' }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'broken.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video') });
  await expect(page.getByRole('alert')).toContainText('再生できない形式');
  await expect(page.getByRole('button', { name: 'フォームを取り出す' })).toBeDisabled();
});
