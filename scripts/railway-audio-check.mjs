import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
const dir = process.argv[2] ?? '/tmp/check-audio';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 392, height: 779 }, hasTouch: true });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.contexts = [];
    window.AudioContext = class extends AudioContext {
      constructor(...args) {
        super(...args);
        window.contexts.push(this);
      }
    };
  });
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const open = btn('音響設定');
  const states = () => page.evaluate(() => window.contexts.map((c) => c.state));
  const shot = (name) => page.screenshot({ path: dir + '/' + name + '.jpg', quality: 90 });
  await page.goto(
    (process.env.RAILWAY_ORIGIN ?? 'http://localhost:5250/react-laboratory/') + '#/experiments/railway-world',
  );
  await btn('一時停止').tap();
  await page.getByLabel('運行時刻').fill('294');
  expect(await states()).toEqual([]);
  await open.tap();
  await btn('音響 OFF').tap();
  await expect.poll(states).toEqual(['running']);
  for (const [width, height] of [
    [392, 779],
    [360, 640],
    [844, 390],
    [820, 1180],
    [1280, 760],
  ]) {
    await page.setViewportSize({ width, height });
    await shot(width);
    await expect(btn('初期設定に戻す')).toBeInViewport({ ratio: 0.99 });
    await expect(open).toBeInViewport({ ratio: 0.99 });
    expect(await page.getByRole('main').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 392, height: 779 });
  const preset = page.getByLabel('音響プリセット');
  for (const name of ['環境音のみ', '海辺の駅', '静かな夜', '鉄道ファン', '標準'])
    await preset.selectOption(name);
  await btn('放送字幕・合図 ON').click();
  await expect(page.getByLabel('駅放送', { exact: true })).toHaveValue('0');
  await btn('初期設定に戻す').click();
  await page.getByLabel('マスター音量').fill('43');
  await btn('閉じる').tap();
  await btn('1×').tap();
  await btn('再生').tap();
  for (const name of ['編成追尾', '運転席', '上空俯瞰', '車両近景', '駅設備', 'ホーム'])
    await btn(name).tap();
  await btn('一時停止').tap();
  await page.getByLabel('運行時刻').fill('282');
  await btn('再生').tap();
  await expect(page.getByRole('status').filter({ hasText: '快速列車' })).toBeVisible({ timeout: 30000 });
  await shot('notice');
  const station = page.getByLabel('駅', { exact: true });
  await station.selectOption('3');
  await expect(page.getByRole('status').filter({ hasText: '快速列車' })).toHaveCount(0);
  await btn('一時停止').tap();
  await btn('車両近景').tap();
  for (const id of ['5', '4', '3', '1', '0', '2']) {
    await station.selectOption(id);
    await expect(btn('車両近景')).toHaveAttribute('aria-pressed', 'true');
    expect(await states()).toEqual(['running']);
  }
  await btn('地図').tap();
  await expect.poll(states).toEqual(['suspended']);
  await btn('汐見駅').tap();
  await btn('ホームから見る').tap();
  await expect.poll(states).toEqual(['running']);
  await btn('指令').tap();
  await expect.poll(states).toEqual(['suspended']);
  await btn('鑑賞').tap();
  await expect.poll(states).toEqual(['running']);
  await open.tap();
  await btn('音響 ON').tap();
  await expect.poll(states).toEqual(['closed']);
  await btn('音響 OFF').tap();
  await expect.poll(states).toEqual(['closed', 'running']);
  await page.evaluate(() => (location.hash = '#/'));
  await expect.poll(states).toEqual(['closed', 'closed']);
  await page.evaluate(() => (location.hash = '#/experiments/railway-world'));
  await open.tap();
  await expect(btn('音響 OFF')).toBeVisible();
  await expect(page.getByLabel('マスター音量')).toHaveValue('43');
  expect(errors).toEqual([]);
  console.log('audio UI passed');
} finally {
  await browser.close();
}
