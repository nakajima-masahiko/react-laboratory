import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const PAGE = '#/experiments/western-race';
const SIZES = [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
];

function watch(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.text().includes('Shader Error')) errors.push(m.text()); });
  return errors;
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const viewport of SIZES) {
  test(`走り出し、操作し、止めて戻れる ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors = watch(page);
    await page.goto(PAGE);
    const race = page.getByTestId('western-race');
    await expect(race).toHaveAttribute('data-status', 'ready');
    await expect(page.getByTestId('ground-map')).toBeVisible();
    await page.getByRole('button', { name: 'イライジャ' }).click();
    await expect(page.getByRole('button', { name: 'イライジャ' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'コヨーテ' }).click();
    await expect(page.getByRole('button', { name: 'コヨーテ' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('pair')).toContainText('コヨーテはかかり気味');
    await page.getByRole('button', { name: 'クララ' }).click();
    await expect(page.getByTestId('pair')).toContainText('コヨーテは落ち着いている');
    await expect(page.getByRole('button', { name: '走る', exact: true })).toBeInViewport();
    await page.getByRole('button', { name: '走る', exact: true }).click();
    await expect(race).toHaveAttribute('data-phase', 'race');
    await expect(page.getByTestId('hint')).toContainText('光の輪', { timeout: 90_000 });

    await expect(page.getByTestId('place')).toHaveText(/^[1-8] \/ 8位$/);

    // 操作の部品が画面に収まり、重ならない
    const boxes = await Promise.all([
      page.getByRole('button', { name: '追う' }), page.getByRole('button', { name: '抑える' }),
      page.getByRole('button', { name: /気合い/ }), page.getByTestId('steer'),
    ].map((l) => l.boundingBox()));
    for (const b of boxes) {
      expect(b).not.toBeNull();
      if (!b) continue;
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(viewport.width);
      expect(b.y + b.height).toBeLessThanOrEqual(viewport.height);
    }
    const [push, rein, , steer] = boxes;
    expect(steer && rein && steer.x + steer.width <= rein.x).toBeTruthy();
    expect(push && rein && rein.x + rein.width <= push.x + 1).toBeTruthy();

    await page.getByRole('button', { name: '追う' }).dispatchEvent('pointerdown', { pointerId: 5, isPrimary: true });
    await expect(page.locator('.wr-hit')).toBeAttached({ timeout: 5_000 });
    await page.getByRole('button', { name: /気合い/ }).dispatchEvent('pointerdown', { pointerId: 6, isPrimary: true });
    await expect(page.getByRole('button', { name: '気合い 残り2回' })).toBeVisible();
    if (steer) {
      const [x, y] = [steer.x + steer.width / 2, steer.y + steer.height - 60];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 50, y);
      await expect(page.getByTestId('steer')).toHaveAttribute('data-active', 'true');
      await page.mouse.up();
      await expect(page.getByTestId('steer')).toHaveAttribute('data-active', 'false');
    }
    await page.getByRole('button', { name: '騎手の目' }).click();
    await expect(page.getByRole('button', { name: '後ろから' })).toBeVisible();

    // 止めると時計も止まる
    await page.getByRole('button', { name: '一時停止' }).click();
    const stopped = page.getByRole('dialog', { name: '一時停止' });
    await expect(stopped).toBeVisible();
    await expect(race).toHaveAttribute('data-phase', 'pause');
    await stopped.getByRole('button', { name: '続ける' }).click();
    await expect(race).toHaveAttribute('data-phase', 'race');
    // 端末の「戻る」では、ページを離れずに止まる
    await page.goBack();
    await expect(race).toHaveAttribute('data-phase', 'pause');
    await page.getByRole('button', { name: 'やめる' }).click();
    await expect(race).toHaveAttribute('data-phase', 'menu');
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
    await race.getByRole('link', { name: '← ホーム' }).click();
    await expect(page.getByRole('heading', { name: /Sunset Derby/ })).toBeVisible();
  });
}

test('8 頭で走り切ると、着順と時計が残る', async ({ page }) => {
  test.setTimeout(900_000);
  await page.setViewportSize({ width: 480, height: 330 });
  const errors = watch(page);
  await page.goto(PAGE);
  const race = page.getByTestId('western-race');
  await expect(race).toHaveAttribute('data-status', 'ready');
  // 組を選んで開き直しても、選んだ組のまま
  await page.getByRole('button', { name: 'マテオ' }).click();
  await page.getByRole('button', { name: 'ミッドナイト' }).click();
  // 調整を終えた馬で走る
  await page.evaluate(() => localStorage.setItem('western-race:camp', JSON.stringify({ midnight: { spirit: 0, flesh: 0, day: 3 }, honey: { spirit: 0.5, flesh: 0, day: 1 } })));
  await page.reload();
  await expect(race).toHaveAttribute('data-status', 'ready');
  await expect(page.getByRole('button', { name: 'マテオ' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'ミッドナイト' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('camp-note')).toContainText('最高の仕上がり');
  await page.getByRole('button', { name: '走る', exact: true }).click();
  // ゴールの後は、判定人が着順を告げてから結果へ移る
  await expect(race).toHaveAttribute('data-phase', 'judge', { timeout: 800_000 });
  await expect(page.getByTestId('judge')).toContainText('1着');
  await expect(race).toHaveAttribute('data-phase', 'result', { timeout: 60_000 });
  await expect(page.getByTestId('rank')).toHaveText(/^[1-8] 着/);
  // 一度も追わずに走ったので、次は追うように教える
  await expect(page.getByTestId('lesson')).toHaveAttribute('data-lever', 'pace');
  await expect(page.getByTestId('lesson')).toContainText('「追う」をもっと使う');
  await expect(page.getByRole('list', { name: '操作ごとの採点' }).getByRole('listitem')).toHaveCount(4);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  const order = page.getByTestId('order').getByRole('listitem');
  await expect(order).toHaveCount(8);
  await expect(order.filter({ hasText: /ミッドナイト.*マテオ/ })).toHaveAttribute('data-own', 'true');
  const time = Number((await page.getByTestId('time').locator('b').textContent()) ?? 0);
  expect(time).toBeGreaterThan(48);
  expect(await page.evaluate(() => Number(localStorage.getItem('western-race:best-field')))).toBeCloseTo(time, 1);
  // 調整の効き目を伝え、使い終える。ほかの馬の調整は残る
  await expect(page.getByTestId('camp-result')).toContainText('最高の仕上がり');
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('western-race:camp') ?? '{}') as object))).toEqual(['honey']);
  // 練習の時計とは混ざらない
  expect(await page.evaluate(() => localStorage.getItem('western-race:best'))).toBeNull();
  // リプレイを場面ごとに送り、見終えても結果は変わらない
  const placed = await page.getByTestId('order').textContent();
  await page.getByRole('button', { name: 'リプレイ' }).click();
  await expect(race).toHaveAttribute('data-phase', 'replay');
  await expect(page.getByTestId('replay')).toContainText('号砲');
  for (const title of ['牧場', '大通り', 'ゴール']) {
    await page.getByRole('button', { name: '次の場面' }).click();
    await expect(page.getByTestId('replay')).toContainText(title);
  }
  await page.getByRole('button', { name: '結果へ戻る' }).click();
  await expect(race).toHaveAttribute('data-phase', 'result');
  await expect(page.getByTestId('order')).toHaveText(placed ?? '');
  await page.getByRole('button', { name: 'もう一度走る' }).click();
  await expect(race).toHaveAttribute('data-phase', 'race');
  await expect(page.getByTestId('left')).toHaveText('800');
  // 直すところが、次のレースの目標になる
  await expect(page.getByTestId('aim')).toContainText('大通りでは毎回');
  expect(errors).toEqual([]);
});

test('1 頭の練習をキーボードで走り切り、時計が残る', async ({ page }) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 480, height: 330 });
  const errors = watch(page);
  await page.goto(PAGE);
  const race = page.getByTestId('western-race');
  await expect(race).toHaveAttribute('data-status', 'ready');
  await page.getByRole('button', { name: '1頭で練習' }).click();
  await expect(page.getByTestId('place')).toHaveCount(0);
  await expect(page.getByTestId('hint')).toContainText('光の輪', { timeout: 90_000 });
  await page.keyboard.down('ArrowRight');
  await page.keyboard.press(' ');
  await expect(page.locator('.wr-hit')).toBeAttached({ timeout: 5_000 });
  await page.keyboard.up('ArrowRight');
  await expect(race).toHaveAttribute('data-phase', 'result', { timeout: 500_000 });
  const time = Number((await page.getByTestId('time').locator('b').textContent()) ?? 0);
  expect(time).toBeGreaterThan(48);
  expect(time).toBeLessThan(65);
  await expect(page.getByTestId('rate')).toContainText('fps');
  expect(await page.evaluate(() => Number(localStorage.getItem('western-race:best')))).toBeCloseTo(time, 1);
  await page.getByRole('button', { name: 'もう一度走る' }).click();
  await expect(race).toHaveAttribute('data-phase', 'race');
  await expect(page.getByTestId('left')).toHaveText('800');
  expect(errors).toEqual([]);
});

for (const viewport of SIZES) {
  test(`走りを観察できる ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors = watch(page);
    await page.goto(PAGE);
    await expect(page.getByTestId('western-race')).toHaveAttribute('data-status', 'ready');
    await page.getByRole('button', { name: '走りを観察' }).click();
    const lab = page.getByTestId('western-race-lab');
    await expect(lab).toHaveAttribute('data-status', 'ready');
    await expect(lab.locator('canvas')).toBeVisible();
    await expect(page.getByTestId('gait')).toContainText('襲歩');

    const drift = page.getByLabel('ずれの測定').locator('[data-ok="true"]');
    await expect(drift).toHaveCount(4);
    await page.getByRole('combobox', { name: '騎手' }).selectOption('サム');
    await page.getByRole('combobox', { name: '馬' }).selectOption('ハニー');
    await expect(page.getByRole('combobox', { name: '騎手' })).toHaveValue('sam');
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

    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
    await lab.getByRole('button', { name: '← レースへ戻る' }).click();
    await expect(page.getByTestId('western-race')).toHaveAttribute('data-phase', 'menu');
  });
}

test('厩舎で馬にさわり、手入れの具合を残してレースへ戻れる', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const errors = watch(page);
  await page.goto(PAGE);
  await expect(page.getByTestId('western-race')).toHaveAttribute('data-status', 'ready');
  await page.getByRole('button', { name: 'ハニー' }).click();
  await page.getByRole('button', { name: '厩舎へ' }).click();
  const stable = page.getByTestId('western-race-stable');
  await expect(stable).toHaveAttribute('data-status', 'ready');
  await expect(page.getByRole('heading', { name: /ハニー/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ブラシ' })).toHaveAttribute('aria-pressed', 'true');
  // 胴の上でブラシを動かすと、馬がさわられたしぐさをする
  const [x, y] = [560, 380];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(async () => {
    for (const dx of [-60, -30, 0, 30, 60, 30, 0, -30]) await page.mouse.move(x + dx, y);
    await expect(page.getByTestId('sign')).toHaveAttribute('data-sign', /^(wait|soft|calm)$/, { timeout: 100 });
  }).toPass({ timeout: 40_000 });
  await page.mouse.up();
  const care = () => page.evaluate(() => (JSON.parse(localStorage.getItem('western-race:care') ?? '{}') as Record<string, { shine: number; trust: number }>).honey);
  expect((await care()).trust).toBeGreaterThan(0);

  // どの画面の大きさでも、操作の部品が収まる
  for (const viewport of SIZES) {
    await page.setViewportSize(viewport);
    for (const name of ['手でなでる', '呼ぶ', '顔のそばへ', '次の馬']) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  }
  await page.getByRole('button', { name: '手でなでる' }).click();
  await page.getByRole('button', { name: '呼ぶ' }).click();
  await page.getByRole('button', { name: '顔のそばへ' }).click();
  await expect(page.getByRole('button', { name: '全身を見る' })).toBeVisible();
  // 隣の馬を見に行っても、選んだ組は変わらない
  await page.getByRole('button', { name: '次の馬' }).click();
  await expect(page.getByRole('heading', { name: /アイアンサイド/ })).toBeVisible();
  await page.getByRole('button', { name: '← レースへ戻る' }).click();
  await expect(page.getByTestId('western-race')).toHaveAttribute('data-status', 'ready');
  await expect(page.getByRole('button', { name: 'ハニー' })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('体調を見て 3 日の過ごし方を選び、仕上がりをレースへ持って行ける', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const errors = watch(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('western-race:camp')) localStorage.setItem('western-race:camp', JSON.stringify({ honey: { spirit: -0.6, flesh: -0.6, day: 0 } }));
  });
  await page.goto(PAGE);
  const race = page.getByTestId('western-race');
  await expect(race).toHaveAttribute('data-status', 'ready');
  await page.getByRole('button', { name: 'ダスティ' }).click();
  await expect(page.getByTestId('camp-note')).toHaveCount(0);
  await page.getByRole('button', { name: '厩舎へ' }).click();
  await expect(page.getByTestId('western-race-stable')).toHaveAttribute('data-status', 'ready');
  await page.getByRole('button', { name: '体調と調整' }).click();
  await page.getByRole('button', { name: '次の馬' }).click();
  await page.getByRole('button', { name: '前の馬' }).click();
  await expect(page.getByRole('heading', { name: /ダスティ/ })).toBeVisible();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: '次の馬' }).click();
  await expect(page.getByRole('heading', { name: /ハニー/ })).toBeVisible();
  const camp = page.getByTestId('camp');
  await expect(camp).toContainText('あと3日');
  await expect(camp).toContainText('あばらが浮く');

  // どの画面の大きさでも、部品が収まる
  for (const viewport of SIZES) {
    await page.setViewportSize(viewport);
    for (const name of ['休ませる', '麦を多め', '歩かせて見る', 'この日を過ごす']) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 480, height: 640 });
  await page.getByText('見方', { exact: true }).click();
  await expect(page.getByText('休ませる。')).toBeVisible();
  await page.getByText('見方', { exact: true }).click();

  // 歩き方は、歩かせて初めて分かる
  await expect(camp).toContainText('歩かせると分かる');
  await page.getByRole('button', { name: '歩かせて見る' }).click();
  await expect(camp).toContainText('足取りが重い');
  await page.getByRole('button', { name: '馬房へ戻す' }).click();
  await expect(page.getByRole('button', { name: '歩かせて見る' })).toBeVisible();

  // 疲れてやせた馬を、休ませて食べさせる。最後の日は軽く走らせる
  await page.getByRole('button', { name: '麦を多め' }).click();
  for (const [day, work] of [[1, '休ませる'], [2, '軽い運動']] as const) {
    await page.getByRole('button', { name: work }).click();
    await page.getByRole('button', { name: 'この日を過ごす' }).click();
    await expect(camp).toHaveAttribute('data-busy', 'true');
    await expect(page.getByRole('button', { name: '次の馬' })).toBeDisabled();
    await page.getByRole('button', { name: 'とばす' }).click();
    await expect(camp).toHaveAttribute('data-day', String(day));
  }
  // とばさなくても、ひとりでに次の日になる
  await page.getByRole('button', { name: 'いつもの量' }).click();
  await page.getByRole('button', { name: '休ませる' }).click();
  await page.getByRole('button', { name: 'この日を過ごす' }).click();
  await expect(camp).toContainText('レースの日');
  await expect(page.getByTestId('verdict')).toContainText('仕上がり');
  await page.getByRole('button', { name: 'この馬でレースへ' }).click();
  await expect(race).toHaveAttribute('data-status', 'ready');
  await expect(page.getByRole('button', { name: 'ハニー' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('camp-note')).toContainText('仕上がり');
  expect(errors).toEqual([]);
});
