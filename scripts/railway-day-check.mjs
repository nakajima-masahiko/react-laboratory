import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
const dir = process.argv[2] ?? '/tmp/day';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 392, height: 779 }, hasTouch: true });
  page.setDefaultTimeout(75000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const range = (name) => page.getByRole('slider', { name, exact: true });
  await page.goto(
    (process.env.UI_ORIGIN ?? 'http://localhost:4173/react-laboratory/') + '#/experiments/railway-world',
  );
  await btn('一時停止').tap();
  await range('運行時刻').fill('294');
  await btn('光と時間').tap();
  for (const [name, value] of [
    ['夜', 1260],
    ['朝', 420],
    ['夕暮れ', 1065],
    ['午後', 990],
    ['夜明け', 300],
    ['昼', 720],
    ['薄暮', 1110],
  ]) {
    await btn(name).tap();
    await expect(range('景観時刻')).toHaveValue(String(value));
    await expect(range('運行時刻')).toHaveValue('294');
  }
  for (const [width, height, colorScheme] of [
    [392, 779, 'light'],
    [844, 390, 'dark'],
    [820, 1180, 'light'],
    [1280, 800, 'dark'],
  ]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme });
    await expect(btn('映像のみ')).toBeInViewport({ timeout: 30000 });
    expect(await page.getByRole('main').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await page.screenshot({ path: dir + '/' + width + '.png' });
  }
  await page.setViewportSize({ width: 392, height: 779 });
  await range('景観時刻').fill('1438');
  await page.getByLabel('景観速度').selectOption('24');
  await btn('景観を再生').tap();
  await expect
    .poll(async () => Number(await range('景観時刻').inputValue()), { timeout: 40000 })
    .toBeLessThan(800);
  await btn('景観を停止').tap();
  await expect(range('運行時刻')).toHaveValue('294');
  await btn('夕暮れ').tap();
  await btn('映像のみ').tap();
  await expect(page.locator('header')).toBeHidden();
  await btn('操作を表示').tap();
  await btn('指令').tap();
  await expect(page.locator('header time')).toHaveText('07:04:54');
  await btn('鑑賞').tap();
  await expect(btn('光と時間')).toContainText('17:45');
  await btn('再生').tap();
  await expect
    .poll(async () => Number(await range('運行時刻').inputValue()), { timeout: 30000 })
    .toBeGreaterThan(294);
  await btn('一時停止').tap();
  await expect(btn('光と時間')).toContainText('17:45');
  await range('運行時刻').fill('294');
  console.log('controls passed');
  if (process.env.BENCH) {
    await btn('性能モニター設定').tap();
    await page.getByLabel('測定時間帯').selectOption('0');
    await page.getByLabel('測定画質').selectOption('Standard');
    await btn('性能テストを実行').tap();
    await btn('中止').tap();
    await expect(btn('光と時間')).toContainText('17:45');
    await btn('性能テストを実行').tap();
    const report = page.getByRole('dialog');
    await report.waitFor({ timeout: 600000 });
    await expect(report.locator('tbody tr')).toHaveCount(18);
    for (const ext of ['JSON', 'CSV']) {
      const d = page.waitForEvent('download');
      await btn(ext + '保存').tap();
      await (await d).saveAs(dir + '/benchmark.' + ext.toLowerCase());
    }
    const r = JSON.parse(fs.readFileSync(dir + '/benchmark.json'));
    expect(r.version).toBe('0.4.1');
    expect(r.rows.every((x) => x.history.length && x.lighting && x.frames / x.fps >= 9.999)).toBe(true);
    expect([...new Set(r.rows.map((x) => x.sceneryTime))]).toEqual(['07:00', '17:45', '21:00']);
    expect(r.resized).toBe(false);
    await report.getByRole('button', { name: '閉じる' }).tap();
    await expect(range('運行時刻')).toHaveValue('294');
    await expect(btn('光と時間')).toContainText('17:45');
    console.log('benchmark passed');
  }
  expect(errors).toEqual([]);
} finally {
  await browser.close();
}
