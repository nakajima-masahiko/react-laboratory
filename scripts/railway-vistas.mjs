// Run against a Vite dev server. No React animation loop competes with the fixed simulation time.
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
const root = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5262/react-laboratory/';
const out = process.argv[2] ?? '/tmp/railway-vistas';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
});
try {
  for (const q of process.argv.slice(3).length
    ? process.argv.slice(3)
    : ['Low', 'Standard', 'High', 'Ultra', 'Auto']) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.route(root, (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }));
    await page.goto(root);
    const report = await page.evaluate(
      async ([base, quality, check]) => {
        const { simulate } = await import(base + 'engine.ts'),
          { createScene } = await import(base + 'scene.ts');
        const c = document.createElement('canvas');
        document.body.appendChild(c);
        const run = simulate(),
          start = performance.now(),
          scene = createScene(c, quality),
          gl = c.getContext('webgl2'),
          px = new Uint8Array(4);
        c.style.cssText = 'width:392px;height:300px';
        const times = [];
        let load = 0;
        for (let i = 0; i < 10; i++) {
          const a = performance.now();
          scene.draw(run, 294 + i / 30, 2, 0, 0, true, false, 420);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          if (!i) load = performance.now() - start;
          else times.push(performance.now() - a);
        }
        const stats = scene.stats(),
          heap = performance.memory?.usedJSHeapSize,
          cycles = [];
        if (check) {
          const { grove, specimen } = await import(base + 'vegetation.ts');
          const { PerspectiveCamera, Frustum } = await import(
            new URL('../../../node_modules/three/build/three.module.js', base).href
          );
          const cam = new PerspectiveCamera();
          const anchors = [0, 1, 2, 3].map((level) => {
            const g = grove({ value: 0 }, level);
            g.plant(specimen(3, -2, -9, 'pine', 7));
            g.update(cam, new Frustum(), 1, 420);
            const [wood, leaves] = g.group.children;
            const m = wood.instanceMatrix.array;
            const half = (1 - 0.04 / Math.hypot(m[4], m[5], m[6])) / 2;
            const anchor = [0, 1, 2].map((k) => +(m[12 + k] - half * m[4 + k]).toFixed(4));
            for (const m of [wood, leaves]) {
              m.dispose();
              m.geometry.dispose();
              m.material.map?.dispose();
              m.material.dispose();
            }
            return anchor;
          });
          if (anchors.some((a) => a[0] !== 3 || a[2] !== -9 || a.join() !== anchors[0].join()))
            throw Error('tree drift');
          for (let n = 0; n < 3; n++) {
            for (const mode of [7, 8, 9, 10, 11, 12, 13, 0])
              scene.draw(run, 294, 2, mode, 0, true, false, 420);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            cycles.push([...scene.stats().slice(2, 4), scene.info().programs]);
          }
        }
        window.shot = (m, t, d, w, h) => {
          c.style.cssText = 'width:' + w + 'px;height:' + h + 'px';
          scene.draw(run, t, 2, m, 0, false, false, d);
          return c.toDataURL('image/jpeg', 0.93).split(',')[1];
        };
        return { quality, load, times, stats, heap, cycles };
      },
      [root + 'src/experiments/railway-world/', q, !!process.env.CYCLE && q === 'Low'],
    );
    console.log(JSON.stringify(report));
    if (report.cycles.length) expect(report.cycles[2]).toEqual(report.cycles[1]);
    if (process.env.SHOTS) {
      for (const [m, t = 294, d = 420] of [
        [0],
        [4],
        [1, 250],
        [7, 290],
        [8],
        [9, 294, 1065],
        [10],
        [11],
        [12],
        [13, 294, 1260],
        [7, 290, 300],
        [7, 290, 720],
        [7, 290, 1065],
        [7, 290, 1260],
      ]) {
        const file = await page.evaluate(
          (a) => window.shot(...a),
          [m, t, d, m === 0 || m === 4 ? 850 : 1280, m === 0 || m === 4 ? 500 : 800],
        );
        fs.writeFileSync(out + '/' + q + '-' + m + '-' + d + '.jpg', Buffer.from(file, 'base64'));
      }
    }
    expect(errors).toEqual([]);
    await page.close();
  }
} finally {
  await browser.close();
}
