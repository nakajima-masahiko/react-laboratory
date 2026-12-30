// Visual probes for a local Vite development server. Use a blank document so
// React's playback loop cannot advance the requested simulation frame.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
const base = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5173/react-laboratory/';
const output = process.env.RAILWAY_OUTPUT ?? 'node_modules/.cache/railway-scenes';
mkdirSync(output, { recursive: true });
const screens = [
  ['arrival', 274, 0],
  ['pass', 294, 0],
  ['signal', 303, 0],
  ['depart', 306, 0],
  ['cab', 322, 2],
  ['follow', 316, 1],
  ['aerial', 294, 3],
  ['sea', 346, 1],
  ['train', 282, 4],
  ['station', 282, 5],
];
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const levels = process.argv.slice(2);
  for (const quality of levels.length ? levels : ['Low', 'Standard', 'High', 'Ultra', 'Auto']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    page.on('pageerror', (e) => {
      console.error(e);
      process.exitCode = 1;
    });
    await page.route(base, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<body style="margin:0"></body>' }),
    );
    await page.goto(base);
    await page.evaluate(async (q) => {
      const path = new URL('src/experiments/railway-world/', location.href);
      const { createScene } = await import(path + 'scene.ts');
      const { simulate } = await import(path + 'engine.ts');
      const canvas = document.createElement('canvas');
      canvas.style = 'width:1280px;height:760px';
      document.body.append(canvas);
      const scene = createScene(canvas, q),
        run = simulate();
      window.take = (time, mode) => {
        scene.draw(run, time, 2, mode, 0, false);
        return canvas.toDataURL('image/webp', 0.93);
      };
      window.measure = async () => {
        const gl = canvas.getContext('webgl2');
        const read = new Uint8Array(4);
        const samples = [];
        for (let i = 0; i < 17; i++) {
          const start = performance.now();
          scene.draw(run, 290 + i * 0.4, 2, 0, 0, true);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, read);
          await new Promise(requestAnimationFrame);
          if (i >= 7) samples.push([performance.now() - start, ...scene.stats()]);
        }
        return samples;
      };
    }, quality);
    const samples = await page.evaluate(() => window.measure());
    const mean = samples[0].map((_, i) => samples.reduce((a, row) => a + row[i], 0) / samples.length);
    const result = { quality, browser: browser.version(), fps: 1000 / mean[0], mean, samples };
    console.log(quality, result.fps, mean);
    writeFileSync(output + '/' + quality + '.json', JSON.stringify(result, null, 2));
    if (quality === 'Ultra' && !process.env.PERF_ONLY)
      for (const [name, time, angle] of screens) {
        const data = await page.evaluate(([t, m]) => window.take(t, m), [time, angle]);
        writeFileSync(output + '/' + name + '.webp', Buffer.from(data.split(',')[1], 'base64'));
      }
    await page.close();
  }
} finally {
  await browser.close();
}
