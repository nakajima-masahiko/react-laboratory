import { chromium, expect } from '@playwright/test';
import { simulate, stations } from '../src/experiments/railway-world/engine.ts';
import fs from 'node:fs';
const dir = process.argv[2] ?? '/tmp/station-ui';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ hasTouch: true });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const select = page.getByLabel('駅', { exact: true });
  const clock = page.getByLabel('運行時刻', { exact: true });
  const sign = page.getByTestId('station-sign');
  const quality = page.getByLabel('描画品質');
  await page.goto(
    (process.env.RAILWAY_ORIGIN ?? 'http://localhost:5252/react-laboratory/') + '#/experiments/railway-world',
  );
  await button('一時停止').tap();
  await quality.selectOption('Low');
  const run = simulate();
  const shot = async (name) => {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    expect(await page.getByRole('main').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 82 });
    console.log(name);
  };
  for (const [width, height] of [
    [392, 779],
    [1280, 800],
    [820, 1180],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    for (const [mode, name] of [
      [0, 'ホーム'],
      [4, '車両近景'],
      [5, '駅設備'],
    ]) {
      await button(name).tap();
      for (const [s, station] of stations.entries()) {
        if ((width === 820 || width === 844) && s !== 5) continue;
        const t = s
          ? run.events.find((e) => e.id === '101' && e.kind === '着' && e.station === s).time + 3
          : 12;
        await clock.fill(String(t));
        await select.selectOption(String(s));
        await expect(button(name)).toHaveAttribute('aria-pressed', 'true');
        await expect(sign).toContainText('0' + (s + 1) + station);
        await expect(page.getByText(/汐見 待避線/)).toHaveCount(s === 2 ? 1 : 0);
        await expect(clock).toHaveValue(String(t));
        await expect(button('再生')).toBeVisible();
        await shot([width, s, mode].join('-'));
      }
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await clock.fill('84');
  await select.selectOption('1');
  for (const [i, name] of ['朝', '昼', '夕暮れ', '夜'].entries()) {
    await button('光と時間').tap();
    await button(name).tap();
    await button('閉じる').tap();
    await shot('light-' + i);
  }
  await quality.selectOption('Standard');
  await expect(button('駅設備')).toHaveAttribute('aria-pressed', 'true');
  await expect(sign).toContainText('桜町');
  await expect(button('光と時間')).toContainText('21:00');
  for (const name of ['編成追尾', '上空俯瞰', '運転席']) {
    await button(name).tap();
    await select.selectOption('1');
    await expect(button('ホーム')).toHaveAttribute('aria-pressed', 'true');
  }
  for (const [t, label] of [
    [0, /快速 301/],
    [1200, /普通 101/],
  ]) {
    await clock.fill(String(t));
    await page.getByRole('button', { name: /列車を選択/ }).tap();
    await page.getByRole('dialog').getByRole('button', { name: label }).tap();
    await expect(button('編成追尾')).toHaveAttribute('aria-pressed', 'true');
    await expect(sign).toContainText(t ? '海浜公園' : '星川中央');
    await button('車両近景').tap();
    await expect(sign).toContainText('桜町');
    await expect(select).toHaveValue('1');
  }
  expect(errors).toEqual([]);
  console.log('PASS');
} finally {
  await browser.close();
}
