// Real UI checks, including a paused repaint and density changes without reloading WebGL.
import { chromium, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const dir = process.argv[2] ?? '/tmp/town-ui';
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 392, height: 779 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.setDefaultTimeout(60000);
  await page.goto(
    (process.env.RAILWAY_ORIGIN ?? 'http://localhost:5264/react-laboratory/') + '#/experiments/railway-world',
  );
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const shot = async (name) => {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 90 });
  };
  await btn('一時停止').tap();
  const clock = page.getByLabel('運行時刻');
  await clock.fill('294');
  await page.getByLabel('描画品質').selectOption('Low');
  const town = page.getByLabel(/の街並み$/);
  await town.selectOption('11');
  await shot('school');
  await btn('光と時間').tap();
  const amount = page.getByLabel('街の人と交通');
  await expect(amount).toHaveValue('-1');
  await amount.selectOption('0');
  await btn('閉じる').tap();
  await shot('empty');
  await btn('光と時間').tap();
  await amount.selectOption('2');
  await btn('午後').tap();
  await shot('controls');
  await btn('閉じる').tap();
  await shot('return');
  await expect(clock).toHaveValue('294');
  for (const [station, id, period] of [
    [0, 38, '朝'],
    [1, 40, '夕暮れ'],
    [3, 42, '午後'],
    [4, 43, '夜'],
    [5, 44, '夕暮れ'],
    [2, 11, '朝'],
  ]) {
    await page.getByLabel('駅', { exact: true }).selectOption(String(station));
    await town.selectOption(String(id));
    await btn('光と時間').tap();
    await btn(period).tap();
    await btn('閉じる').tap();
    await expect(town).toHaveValue(String(id));
    await shot('station' + station);
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await btn('光と時間').tap();
  await amount.selectOption('3');
  await shot('landscape');
  await btn('映像のみ').tap();
  await shot('film');
  await expect(clock).toHaveValue('294');
  expect(errors).toEqual([]);
  console.log('Living Towns UI passed');
} finally {
  await browser.close();
}
