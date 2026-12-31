import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
import { stations } from '../src/experiments/railway-world/engine.ts';
import { facilities, landmarks } from '../src/experiments/railway-world/world/city.ts';
import { journeys } from '../src/experiments/railway-world/world/journeys.ts';
const out = process.argv[2] ?? '/tmp/map-tests';
fs.mkdirSync(out, { recursive: true });
const webgl = !!process.env.WEBGL;
const b = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: [webgl ? '--enable-unsafe-swiftshader' : '--disable-webgl'],
});
try {
  const page = await b.newPage({ hasTouch: true });
  page.setDefaultTimeout(webgl ? 70000 : 12000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(
    (process.env.RAILWAY_ORIGIN ?? 'http://localhost:5260/react-laboratory/') + '#/experiments/railway-world',
  );
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const map = page.getByTestId('city-map');
  const card = page.getByRole('complementary', { name: '沿線情報' });
  const view = () => map.getAttribute('data-view');
  const frame = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
  await btn('一時停止').tap();
  await page.getByLabel('運行時刻').fill('294');
  await page.getByLabel('描画品質').selectOption('Low');
  await btn('地図').click();
  for (const [width, height] of [
    [1280, 800],
    [392, 779],
    [844, 390],
    [820, 1180],
  ]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: width === 392 || width === 820 ? 'dark' : 'light' });
    const shot = async (name) => {
      await frame();
      expect(await page.getByRole('main').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.screenshot({ path: out + '/' + width + '-' + name + '.jpg', quality: 80 });
      console.log(width, name);
    };
    await btn('全域表示').tap();
    if (!webgl) {
      await shot('all');
      for (const [id, name] of stations.entries()) {
        await btn(name + '駅').tap();
        await expect(card.getByRole('heading')).toHaveText(name + '駅');
        await expect(btn('選択解除')).toBeInViewport({ ratio: 0.98 });
        await shot('station' + id);
        await btn('拡大').tap();
        await btn('拡大').tap();
        await shot('block' + id);
        const f = landmarks[id];
        await card.getByRole('button', { name: f.name, exact: true }).tap();
        await expect(card).toContainText(Math.round(f.metres) + ' m');
        await expect(card).toContainText(Math.ceil(f.metres / 80) + '分');
        await shot('site' + id);
        await btn('徒歩経路を見る').tap();
        await shot('route' + id);
        await btn('全域表示').tap();
      }
      await btn('汐見高校').tap();
      await expect(card).toContainText('推定');
      await shot('school');
      for (const name of ['汐見漁港', '魚市場']) {
        await page.getByLabel('駅周辺').selectOption('2');
        await card.getByRole('button', { name, exact: true }).tap();
        await shot(name === '魚市場' ? 'market' : 'port');
      }
      for (const [id, j] of journeys.entries()) {
        await page.getByLabel('移動の例').selectOption(String(id));
        await expect(card).toContainText(j.destination.name);
        await shot('trip' + id);
        await card.getByRole('button', { name: new RegExp(j.origin.name) }).tap();
        expect((await view()).endsWith(',10')).toBe(true);
        await btn('経路全体').tap();
      }
      await btn('選択解除').tap();
      await btn('拡大').tap();
      await expect(map).toHaveAttribute('data-view', /1\.5$/);
      await btn('縮小').tap();
      await map.focus();
      await page.keyboard.press('+');
      await page.keyboard.press('ArrowLeft');
      expect((await view()).startsWith('5000,-350,')).toBe(false);
      await page.keyboard.press('Home');
      await expect(map).toHaveAttribute('data-view', '5000,-350,1');
    } else {
      await btn('汐見高校').tap();
      await btn('徒歩経路を見る').tap();
      const walk = await view();
      await shot('walk');
      await btn('3D · 高台から').tap();
      const town = page.getByLabel('汐見の街並み');
      await expect(town).toHaveValue('7');
      await expect(town).toBeInViewport();
      await shot('hill');
      await town.selectOption('9');
      await shot('port');
      await btn('地図').click();
      await expect(map).toHaveAttribute('data-view', walk);
      await expect(card.getByRole('heading')).toHaveText('汐見高校');
      await btn('全域表示').tap();
      await btn('汐見駅').tap();
      for (const name of ['ホームから見る', '車両近景', '駅設備']) {
        const saved = await view();
        await btn(name).tap();
        await expect(btn(name === 'ホームから見る' ? 'ホーム' : name)).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        await expect(page.getByTestId('station-sign')).toContainText('03汐見');
        await expect(page.getByLabel('運行時刻')).toHaveValue('294');
        await expect(btn('再生')).toBeVisible();
        await expect(page.getByLabel('描画品質')).toHaveValue('Low');
        if (name === 'ホームから見る') await shot('platform');
        await btn('地図').click();
        await expect(map).toHaveAttribute('data-view', saved);
      }
    }
  }
  if (webgl) {
    for (const [id, name] of stations.entries()) {
      await btn('全域表示').tap();
      await btn(name + '駅').tap();
      await btn('ホームから見る').tap();
      await expect(page.getByTestId('station-sign')).toContainText('0' + (id + 1) + name);
      await btn('地図').click();
    }
    await btn('鑑賞').click();
    await btn('再生').tap();
    await btn('地図').click();
    await expect(map).toBeVisible();
    await btn('鑑賞').click();
    await expect(btn('一時停止')).toBeVisible();
  } else {
    await btn('全域表示').tap();
    for (const f of facilities) {
      await page.getByLabel('駅周辺').selectOption(String(f.station));
      await card.getByRole('button', { name: f.name, exact: true }).tap();
      await expect(card).toContainText(Math.round(f.metres) + ' m');
      await btn('徒歩経路を見る').tap();
      await expect(card.getByRole('heading')).toHaveText(f.name);
    }
    await btn('全域表示').tap();
    await btn('汐見高校').tap();
    await btn('徒歩経路を見る').tap();
    for (const [width, height] of [
      [392, 779],
      [844, 390],
      [820, 1180],
    ]) {
      const saved = await view();
      await page.setViewportSize({ width, height });
      await frame();
      await expect(map).toHaveAttribute('data-view', saved);
      await expect(card.getByRole('heading')).toHaveText('汐見高校');
      await btn('徒歩経路を見る').tap();
      await expect(btn('汐見駅')).toBeInViewport();
    }
    await btn('全域表示').tap();
    const rect = await map.boundingBox();
    const x = Math.round(rect.width * 0.36),
      y = Math.round(rect.y + rect.height * 0.32);
    const client = await page.context().newCDPSession(page);
    const touch = (type, xs) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x, y, id })) });
    await touch('touchStart', [x, x + 60]);
    await touch('touchMove', [x - 40, x + 100]);
    await touch('touchEnd', []);
    await frame();
    expect(Number((await view()).split(',')[2])).toBeGreaterThan(1);
    const old = await view();
    await touch('touchStart', [x]);
    await touch('touchMove', [x + 65]);
    await touch('touchEnd', []);
    await frame();
    expect(await view()).not.toBe(old);
    const start = Date.now();
    for (let i = 0; i < 12; i++) {
      const previous = await view();
      await btn('鑑賞').click();
      await expect(map).toHaveCount(0);
      await btn('地図').click();
      await expect(map).toHaveAttribute('data-view', previous);
      if (i % 4 === 3) {
        await client.send('HeapProfiler.collectGarbage');
        console.log(i + 1, await client.send('Memory.getDOMCounters'));
      }
    }
    console.log('cycles ms', Date.now() - start);
  }
  expect(errors).toEqual([]);
  console.log('PASS');
} finally {
  await b.close();
}
