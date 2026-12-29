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
    await expect(page.getByRole('button', { name: '遊び方を体験' })).toBeInViewport({ ratio: 1 });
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
  await page.getByRole('button', { name: '移動も自分で' }).click();
  await page.getByRole('button', { name: '練習' }).click();
  await expect(page.getByTestId('real-tennis')).toHaveAttribute('data-phase', 'rally');
  // 輪が出ている間に押せば、時機に応じた評価が出る
  await expect(async () => {
    await page.keyboard.press('Space');
    await expect(page.locator('.rt-feedback')).toBeVisible({ timeout: 250 });
  }).toPass({ timeout: 60_000 });
  await expect(page.locator('.rt-feedback')).toContainText('km/h');
});

for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 820, height: 1180 }]) {
  test(`タップだけで、遊び方の体験から試合まで進める ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:4173/react-laboratory/${PAGE}`);
    await page.getByRole('button', { name: '遊び方を体験' }).tap();
    const hint = page.locator('.rt-hint');
    const tapSide = (x: number) => page.touchscreen.tap(viewport.width * x, viewport.height * 0.6);
    // 球が止まって待つので、案内どおりに押せば進む
    for (const [text, x, next] of [['画面をタップ', 0.5, '2 / 5'], ['画面の右側', 0.8, '3 / 5'], ['画面の左側', 0.2, '4 / 5']] as const) {
      await expect(page.locator('.rt-hint.is-now')).toContainText(text, { timeout: 40_000 });
      // 合図の文字は、打点のそばで画面の中に出る
      await expect(page.locator('.rt-now')).toBeInViewport({ ratio: 1 });
      await expect(hint).toBeInViewport({ ratio: 1 });
      await tapSide(x);
      await expect(page.locator('.rt-meter')).toBeVisible();
      await expect(page.locator('.rt-practice')).toContainText(next, { timeout: 20_000 });
    }
    const done = page.getByRole('dialog', { name: '体験の終わり' });
    await expect(async () => {
      if (await page.locator('.rt-now').isVisible()) await tapSide(0.5);
      await expect(done).toBeVisible({ timeout: 50 });
    }).toPass({ intervals: [30], timeout: 90_000 });
    await done.getByRole('button', { name: '試合をはじめる' }).tap();
    const game = page.getByTestId('real-tennis');
    await expect(async () => {
      await tapSide(0.5);
      await expect(game).toHaveAttribute('data-phase', /toss|rally/, { timeout: 500 });
    }).toPass();
    // 押さなくても自動で返し、ラリーが始まる
    await expect(game).toHaveAttribute('data-phase', 'rally', { timeout: 20_000 });
    await context.close();
  });
}

for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 320, height: 568 }]) {
  test(`ためて打ち分ける体験を、押して離すだけで進める ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:4173/react-laboratory/${PAGE}`);
    await page.getByRole('button', { name: '打ち分け' }).tap();
    const spill = await page.locator('.rt-title').evaluate((e) => e.scrollWidth - e.clientWidth);
    expect(spill).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: '遊び方を体験' }).tap();
    // 本物の指と同じく、押す・ずらす・離すを別々に送る
    const cdp = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    for (const [name, dx, next] of [['ドライブ', 0, '2 / 7'], ['ドライブ', 40, '3 / 7'], ['スライス', 0, '4 / 7'], ['ドロップ', 0, '5 / 7'], ['ロブ', 0, '6 / 7']] as const) {
      const button = page.getByRole('button', { name, exact: true });
      await expect(page.locator('.rt-hint')).toContainText(`「${name}」を押し続ける`, { timeout: 40_000 });
      await expect(page.locator('.rt-hint')).toBeInViewport({ ratio: 1 });
      await expect(button).toBeInViewport({ ratio: 1 });
      const box = (await button.boundingBox())!;
      // 端末の「戻る」が始まる画面の端から離れている
      expect(viewport.width - box.x - box.width).toBeGreaterThanOrEqual(44);
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await touch('touchStart', x, y);
      if (dx) await touch('touchMove', x + dx, y);
      await expect(page.locator('.rt-power')).toContainText(name);
      await expect(page.locator('.rt-now')).toHaveText('離す！', { timeout: 40_000 });
      await touch('touchEnd');
      await expect(page.locator('.rt-practice')).toContainText(next, { timeout: 20_000 });
    }
    await context.close();
  });
}

test('ためている間に「戻る」が働いても、ページを離れずに一時停止する', async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4173/react-laboratory/');
  await page.goto(`http://127.0.0.1:4173/react-laboratory/${PAGE}`);
  const game = page.getByTestId('real-tennis');
  await page.getByRole('button', { name: '打ち分け' }).tap();
  await page.getByRole('button', { name: '遊び方を体験' }).tap();
  const cdp = await context.newCDPSession(page);
  for (let i = 0; i < 2; i++) {
    const box = (await page.getByRole('button', { name: 'ドライブ', exact: true }).boundingBox())!;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 50, y: box.y + 40 }] });
    await expect(page.locator('.is-held')).toBeVisible();
    await page.evaluate(() => history.back());
    await expect(game).toHaveAttribute('data-phase', 'paused');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.getByRole('button', { name: '続ける' }).tap();
    await expect(game).not.toHaveAttribute('data-phase', 'paused');
    await expect(page.locator('.is-held, .rt-power')).toHaveCount(0);
  }
  // 画面のボタンでタイトルへ戻った後は、「戻る」1 回で一覧へ戻れる
  await page.getByRole('button', { name: '一時停止' }).tap();
  await page.getByRole('button', { name: 'タイトルへ' }).tap();
  await expect.poll(() => page.evaluate(() => Boolean(history.state?.rtGuard))).toBe(false);
  await page.evaluate(() => history.back());
  await expect(game).toHaveCount(0);
  await context.close();
});

test('タッチ端末では操作パッドで打てる', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:4173/react-laboratory/${PAGE}`);
  await page.getByRole('button', { name: '移動も自分で' }).tap();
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

test('相手のタイプを選んで試合を始め、一時停止をまたいでスティックの倒しが残らない', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:4173/react-laboratory/${PAGE}`);
  const rival = page.getByRole('group', { name: '相手のタイプ' });
  await rival.getByRole('button', { name: '攻める' }).tap();
  await expect(rival.getByRole('button', { name: '攻める' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '移動も自分で' }).tap();
  await page.getByRole('button', { name: '試合をはじめる' }).tap();
  const stick = page.getByRole('application', { name: '移動と狙いのスティック' });
  const box = (await stick.boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 44, y }] });
  const knob = stick.locator('i');
  await expect(knob).not.toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  // 指を置いたまま一時停止し、その間に離す
  await page.getByRole('button', { name: '一時停止' }).evaluate((e: HTMLElement) => e.click());
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.getByRole('button', { name: '続ける' }).tap();
  await expect(stick).toBeVisible();
  await expect(knob).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await context.close();
});

test('球の軌道の表示を試合中に切り替えられ、読み直しても残る', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(PAGE);
  await page.getByRole('button', { name: '試合をはじめる' }).click();
  const path = page.getByRole('button', { name: /^軌道/ });
  await expect(path).toHaveAttribute('aria-pressed', 'true');
  for (const name of [/^音/, '軽量', /^軌道/, '一時停止']) {
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
  await path.click();
  await expect(path).toHaveAttribute('aria-pressed', 'false');
  // 切り替えても試合は続いている
  await expect(page.getByTestId('real-tennis')).toHaveAttribute('data-phase', /serve|toss|rally/);
  await page.reload();
  await expect(path).toHaveAttribute('aria-pressed', 'false');
  await path.click();
  await expect(path).toHaveAttribute('aria-pressed', 'true');
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 568, height: 320 }]) {
  test(`選手の顔と体格を選べて、次に開いた時も残る ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(PAGE);
    await page.getByRole('button', { name: 'つよい' }).click();
    await page.getByRole('button', { name: '選手を選ぶ' }).click();
    const picker = page.getByRole('region', { name: '選手を選ぶ' });
    for (const name of ['顔 E', '大柄']) {
      await picker.getByRole('button', { name }).click();
      await expect(picker.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    }
    const done = picker.getByRole('button', { name: '決定' });
    await done.scrollIntoViewIfNeeded();
    await done.click();
    // 開く前に選んだ設定は消えない
    await expect(page.getByRole('button', { name: 'つよい' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: '選手を選ぶ' })).toContainText('顔 E・大柄');
    // 「戻る」はページを離れずに、選ぶ画面だけを閉じる
    await page.getByRole('button', { name: '選手を選ぶ' }).click();
    await expect(picker).toBeVisible();
    await page.goBack();
    await expect(picker).toBeHidden();
    await expect(page.getByRole('button', { name: '試合をはじめる' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: '選手を選ぶ' })).toContainText('顔 E・大柄');
    await page.getByRole('button', { name: '試合をはじめる' }).click();
    await expect(page.getByTestId('real-tennis')).toHaveAttribute('data-phase', 'serve');
    expect(errors).toEqual([]);
  });
}

test('顔のデータを読み込めなくても、はじめの顔で遊べる', async ({ page }) => {
  await page.route('**/faces*.bin', (r) => r.abort());
  await page.goto(PAGE);
  await page.getByRole('button', { name: '選手を選ぶ' }).click();
  await expect(page.getByRole('button', { name: '顔 A' })).toBeDisabled();
  await expect(page.getByText('顔のデータを読み込めませんでした')).toBeVisible();
  await page.getByRole('button', { name: '決定' }).click();
  await page.getByRole('button', { name: '試合をはじめる' }).click();
  await expect(page.getByTestId('real-tennis')).toHaveAttribute('data-phase', 'serve');
});
