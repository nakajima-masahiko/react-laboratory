import { chromium } from '@playwright/test';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e));
  page.on('console', (m) => {
    if (m.type() !== 'warning') console.log(m.text());
  });
  const base = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5173/react-laboratory/';
  await page.route(base, (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await page.goto(base);
  await page.evaluate(async () => {
    const root = '/react-laboratory/src/experiments/railway-world/';
    const { createScene } = await import(root + 'scene.ts');
    const { simulate } = await import(root + 'engine.ts');
    const canvas = document.createElement('canvas');
    canvas.style = 'width:320px;height:180px';
    document.body.append(canvas);
    const run = simulate(),
      scene = createScene(canvas, 'Low');
    let frames = 0,
      minute = -1,
      start = performance.now();
    await new Promise((resolve) => {
      function render() {
        const now = (performance.now() - start) / 1000;
        scene.draw(run, 259 + now, 2, 0, 0, true);
        frames++;
        if (Math.floor(now / 60) > minute) {
          minute = Math.floor(now / 60);
          console.log(
            JSON.stringify({
              elapsed: now,
              frames,
              counts: scene.stats(),
              programs: scene.info().programs,
              heap: performance.memory?.usedJSHeapSize,
            }),
          );
        }
        if (now < 1800) requestAnimationFrame(render);
        else resolve();
      }
      render();
    });
    scene.destroy();
  });
} finally {
  await browser.close();
}
