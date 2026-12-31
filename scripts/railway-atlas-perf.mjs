import { chromium } from '@playwright/test';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 392, height: 779 }, hasTouch: true });
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const save = proto.save,
      restore = proto.restore;
    let depth = 0,
      start = 0;
    window.paints = [];
    proto.save = function () {
      if (depth || this.canvas.closest('.city-area')) {
        if (!depth++) start = performance.now();
      }
      save.call(this);
    };
    proto.restore = function () {
      restore.call(this);
      if (depth && !--depth) {
        const end = performance.now();
        window.paints.push(end - start);
        window.firstPaint ??= end - window.begin;
      }
    };
  });
  await page.goto(
    (process.env.RAILWAY_ORIGIN ?? 'http://localhost:5260/react-laboratory/') + '#/experiments/railway-world',
  );
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  await click('一時停止');
  await page.getByLabel('描画品質').selectOption('Low');
  const client = await page.context().newCDPSession(page);
  await page.evaluate(() =>
    document
      .querySelector('nav')
      .addEventListener('click', () => (window.begin = performance.now()), { once: true }),
  );
  await click('地図');
  const m = page.getByTestId('city-map');
  await m.waitFor();
  await page.waitForFunction(() => window.firstPaint > 0);
  console.log('open ms', await page.evaluate(() => window.firstPaint));
  await click('汐見駅');
  console.log(
    await m.evaluate(async (el) => {
      const tick = () => new Promise((r) => requestAnimationFrame(r));
      await tick();
      window.paints = [];
      const frames = [];
      let t = await tick();
      for (let i = 0; i < 80; i++) {
        el.dispatchEvent(
          new KeyboardEvent('keydown', { key: ['+', 'ArrowLeft', 'ArrowRight', '-'][i % 4], bubbles: true }),
        );
        const next = await tick();
        frames.push(next - t);
        t = next;
      }
      function stats(a) {
        a.sort((x, y) => x - y);
        return [a.length, a[Math.floor(a.length / 2)], a[Math.floor(a.length * 0.95)]];
      }
      return { paint: stats(window.paints), frames: stats(frames) };
    }),
  );
  for (let i = 0; i <= 12; i++) {
    if (i) {
      await click('鑑賞');
      await click('地図');
      await m.waitFor();
      await m.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    }
    if (i % 4 === 0) {
      await client.send('HeapProfiler.collectGarbage');
      console.log(
        i,
        (await client.send('Runtime.getHeapUsage')).usedSize,
        await client.send('Memory.getDOMCounters'),
      );
    }
  }
} finally {
  await browser.close();
}
