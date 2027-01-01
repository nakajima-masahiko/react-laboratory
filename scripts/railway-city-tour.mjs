import { chromium, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { facilities } from '../src/experiments/railway-world/world/city.ts';
import { siteView } from '../src/experiments/railway-world/views.ts';
const dir = process.argv[2] ?? '/tmp/city-tour';
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 392, height: 779 }, hasTouch: true });
  page.setDefaultTimeout(60000);
  page.on('pageerror', (e) => {
    throw e;
  });
  await page.goto(
    (process.env.RAILWAY_ORIGIN ?? 'http://localhost:5263/react-laboratory/') + '#/experiments/railway-world',
  );
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const town = page.getByLabel(/の街並み$/);
  const card = page.getByRole('complementary', { name: '沿線情報' });
  let i = 0;
  async function shot() {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    await page.screenshot({ path: dir + '/' + String(i++).padStart(2, '0') + '.jpg', quality: 88 });
  }
  await btn('一時停止').tap();
  await page.getByLabel('描画品質').selectOption('Low');
  await page.getByLabel('運行時刻').fill('294');
  await shot();
  await page.getByLabel('駅', { exact: true }).selectOption('1');
  await shot();
  await town.selectOption('20');
  await shot();
  await town.selectOption('21');
  await shot();
  await btn('地図').tap();
  await shot();
  for (const f of [...facilities].sort((a, b) => Number(b.id === 'aqua') - Number(a.id === 'aqua'))) {
    const film = f.id === 'aqua';
    await page.getByLabel('駅周辺').selectOption(String(f.station));
    if (film) await shot();
    await card.getByRole('button', { name: f.name, exact: true }).tap();
    if (film) await shot();
    await btn('徒歩経路を見る').tap();
    const saved = await page.getByTestId('city-map').getAttribute('data-view');
    if (film) await shot();
    await card.getByRole('button', { name: /^3D/ }).tap();
    await expect(town).toHaveValue(String(siteView[f.id]));
    await expect(town).toBeInViewport();
    if (film) {
      await shot();
      await town.selectOption('36');
      await shot();
      await btn('光と時間').tap();
      await shot();
      await btn('夕暮れ').tap();
      await shot();
      await page.locator('.rw-day').getByRole('button', { name: '閉じる' }).tap();
      await shot();
    }
    await btn('地図').tap();
    await expect(card.getByRole('heading')).toHaveText(f.name);
    await expect(page.getByTestId('city-map')).toHaveAttribute('data-view', saved);
    if (film) await shot();
    console.log(f.id);
  }
} finally {
  await browser.close();
}
