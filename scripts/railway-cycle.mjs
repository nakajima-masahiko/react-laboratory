import { chromium, expect } from '@playwright/test';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
});
try {
  const page = await browser.newPage({ viewport: { width: 392, height: 779 }, deviceScaleFactor: 2.75 });
  const base = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5173/react-laboratory/';
  await page.route(base, (r) =>
    r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"></body>' }),
  );
  await page.goto(base);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const result = await page.evaluate(async (legacy) => {
    const path = '/react-laboratory/src/experiments/railway-world/';
    const { createScene } = await import(path + 'scene.ts');
    const { simulate } = await import(path + 'engine.ts');
    if (!legacy) {
      const { daylight, wrap } = await import(path + 'day.ts');
      const sky = daylight();
      if (wrap(-1) !== 1439 || wrap(1440) !== 0 || wrap(3 * 1440 + 60) !== 60) throw Error('wrap');
      const last = sky.u.lightDir.value.clone();
      for (let i = 0; i <= 14400; i++) {
        sky.sample(i / 10);
        if (i && last.distanceTo(sky.u.lightDir.value) > 0.005) throw Error('jump ' + i);
        last.copy(sky.u.lightDir.value);
      }
      sky.sample(0);
      if (last.distanceTo(sky.u.lightDir.value) > 1e-7) throw Error('midnight');
    }
    const canvas = document.createElement('canvas');
    canvas.style = 'width:392px;height:574px';
    document.body.append(canvas);
    const run = simulate();
    const data = [];
    for (const quality of ['Low', 'Standard']) {
      const scene = createScene(canvas, quality);
      const gl = canvas.getContext('webgl2');
      const pixel = new Uint8Array(4);
      const minutes = legacy ? [420] : [420, 1065, 1260];
      for (const minute of minutes) {
        const rows = [];
        for (let i = -2; i < 6; i++) {
          const start = performance.now();
          scene.draw(run, 294 + i * 0.1, 2, 0, 0, true, false, minute);
          const submitted = performance.now();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          const end = performance.now();
          if (i >= 0)
            rows.push({
              ms: end - start,
              submit: submitted - start,
              read: end - submitted,
              counts: scene.stats(),
              programs: scene.info().programs,
            });
          await new Promise(requestAnimationFrame);
        }
        data.push({ quality, minute, rows });
      }
      if (!legacy && quality === 'Low') {
        const cycles = [];
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 24; j++) {
            const m = (i % 2 ? 23 - j : j) * 60;
            scene.draw(run, 294, 2, 0, 0, true, false, m);
            await new Promise(requestAnimationFrame);
          }
          scene.draw(run, 294, 2, 0, 0, true, false, 1260);
          const pixels = new Uint8Array(canvas.width * canvas.height * 4);
          gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          cycles.push({
            counts: scene.stats(),
            programs: scene.info().programs,
            brightness: pixels.reduce((s, b) => s + b, 0),
            heap: performance.memory?.usedJSHeapSize,
          });
        }
        if (new Set(cycles.map((c) => [...c.counts, c.programs, c.brightness].join())).size !== 1)
          throw Error(JSON.stringify(cycles));
        data.push({ cycles });
      }
      scene.destroy();
    }
    return data;
  }, !!process.env.LEGACY);
  expect(errors).toEqual([]);
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}
