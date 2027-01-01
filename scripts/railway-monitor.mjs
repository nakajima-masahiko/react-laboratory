import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const path = (process.argv[2] ?? '/tmp/railway-ui') + '/';
fs.mkdirSync(path, { recursive: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1100, height: 680 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text());
  });
  const base = process.env.UI_ORIGIN ?? 'http://localhost:4173/react-laboratory/';
  await page.goto(base + '?perf=1');
  await page.getByRole('link', { name: /RAILWAY WORLD/ }).click();
  const button = (name) => page.getByRole('button', { name, exact: true });
  const meter = page.getByRole('complementary', { name: '描画性能' });
  const shot = (name) => page.screenshot({ path: path + name + '.png', timeout: 60000 });
  await meter.getByText(/FPS/).waitFor({ timeout: 60000 });
  await expect.poll(() => meter.locator('.rw-graph i').count(), { timeout: 30000 }).toBeGreaterThan(3);
  await shot('monitor');
  await button('一時停止').click();
  await page.getByRole('slider').fill('294');
  await button('編成追尾').click();
  await page.keyboard.press('p');
  await expect(meter).toBeHidden();
  await button('性能モニター設定').click();
  await button('折りたたむ').click();
  await button('展開').click();
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 1100, height: 680 },
  ]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await shot('screen' + viewport.width);
    console.log(viewport, await page.locator('main').evaluate((e) => [e.scrollWidth, e.clientWidth]));
  }
  const restore = async () => {
    await expect(button('再生')).toBeVisible({ timeout: 30000 });
    await expect(button('編成追尾')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('slider')).toHaveValue('294');
    await expect(page.getByRole('combobox', { name: '描画品質' })).toHaveValue('Auto');
  };
  const start = async (name) => {
    await page.getByLabel('測定画質').selectOption(name);
    await button('性能テストを実行').click();
    await button('中止').waitFor();
  };
  await start('all');
  await shot('running');
  await button('中止').click();
  await restore();
  console.log('abort ok');
  const city = !!process.env.CITY;
  if (city) await page.getByLabel('測定コース').selectOption('city');
  for (const target of city ? ['Low'] : ['current', 'Auto']) {
    await start(target);
    const report = page.getByRole('dialog');
    await report.waitFor({ timeout: 240000 });
    await expect(report.locator('tbody tr')).toHaveCount(city ? 7 : 6);
    await shot('results-' + target);
    for (const ext of ['JSON', 'CSV']) {
      const dl = page.waitForEvent('download');
      await button(ext + '保存').click();
      await (await dl).saveAs(path + target + '.' + ext.toLowerCase());
    }
    await button('テキストをコピー').click();
    await expect(report).toContainText('コピーしました');
    const data = JSON.parse(fs.readFileSync(path + target + '.json'));
    console.log(
      target,
      data.rows.map((r) => [r.name, r.frames, r.history.length]),
      data.build,
    );
    if (data.rows.some((r) => !(r.fps > 0 && r.triangles > 0))) throw Error('bad metrics');
    if (city) {
      expect(data.rows.map((r) => r.viewId)).toEqual([14, 20, 7, 25, 30, 36, 1]);
      expect(data.rows.map((r) => r.stationId)).toEqual([0, 1, 2, 3, 4, 5, 2]);
      expect(fs.readFileSync(path + target + '.csv', 'utf8')).toContain('stationId,viewId');
    }
    if (target === 'Auto') await expect(report.locator('tbody')).toContainText('%');
    await button('閉じる').click();
    await restore();
  }
  if (process.env.ALL) {
    await button('再生').click();
    await start('all');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor({ timeout: 900000 });
    await expect(dialog.locator('tbody tr')).toHaveCount(30);
    const download = page.waitForEvent('download');
    await button('JSON保存').click();
    await (await download).saveAs(path + 'all.json');
    const report = JSON.parse(fs.readFileSync(path + 'all.json'));
    for (const r of report.rows) {
      if (r.frames / r.fps < 9.999 || r.triangles < 1 || (r.quality !== 'Auto' && r.effective !== r.quality))
        throw Error(JSON.stringify(r));
    }
    await button('閉じる').click();
    await expect(button('一時停止')).toBeVisible();
    console.log('All qualities completed');
  }
  console.log('errors', errors);
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
