import { chromium } from '@playwright/test';
import fs from 'node:fs';
const dir = process.argv[2] || '/tmp/shiomi-sound';
fs.mkdirSync(dir, { recursive: true });
// [camera, starting operation second, scenery start/end minutes, duration]
const shots = [
  [0, 198, 300, 315, 8],
  [0, 260, 420, 420, 15],
  [6, 275, 420, 420, 9],
  [0, 284, 420, 420, 7],
  [0, 291, 1065, 1065, 10],
  [0, 301, 1065, 1065, 15],
  [2, 322, 1065, 1090, 7],
  [1, 336, 1110, 1260, 7],
  [0, 215, 1260, 1260, 6],
];
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
try {
  const p = await browser.newPage();
  const base = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5250/react-laboratory/';
  await p.route(base, (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await p.routeWebSocket('**/*', () => {});
  await p.goto(base);
  p.on('pageerror', console.error);
  await p.evaluate(async (film) => {
    const path = '/react-laboratory/src/experiments/railway-world/';
    const { simulate } = await import(path + 'engine.ts');
    const { createScene } = await import(path + 'scene.ts');
    const c = document.createElement('canvas');
    document.body.append(c);
    c.style.cssText = 'width:640px;height:360px';
    const scene = createScene(c, film ? 'Standard' : 'Low'),
      run = simulate();
    window.lab = { path, run, scene, c };
  }, !!process.env.FILM);
  if (process.env.FILM) {
    let index = 0;
    for (const [mode, t, a, b, d] of shots)
      for (let j = 0; j < d * 8; j++) {
        const file = dir + '/' + String(index++).padStart(4, '0') + '.jpg';
        if (fs.existsSync(file)) continue;
        const data = await p.evaluate(
          ([mode, t, m]) => {
            const { scene, c, run } = window.lab;
            scene.draw(run, t, 2, mode, 0, false, false, m);
            return c.toDataURL('image/jpeg', 0.95).split(',')[1];
          },
          [mode, t + j / 8, a + ((b - a) * j) / (d * 8)],
        );
        fs.writeFileSync(file, Buffer.from(data, 'base64'));
        if (index % 40 === 0) console.log(index);
      }
  }
  if (process.env.PROFILE) {
    console.log(
      await p.evaluate(async (enabled) => {
        const { run, scene, path } = window.lab;
        const sound = enabled
          ? new (await import(path + 'audio/AudioEngine.ts')).AudioEngine(new AudioContext(), run)
          : null;
        const results = [];
        for (let i = -5; i < 25; i++) {
          await new Promise(requestAnimationFrame);
          const now = performance.now(),
            t = 290 + i / 4;
          scene.draw(run, t, 2, 0, 0, true, false, 420);
          const drawn = performance.now();
          sound?.update(t, 2, 0, 0, 1, 420);
          results.push([now, performance.now() - drawn]);
        }
        const gl = window.lab.c.getContext('webgl2');
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        return {
          fps: 25000 / (performance.now() - results[5][0]),
          updateMs: results.slice(5).reduce((s, r) => s + r[1], 0) / 25,
          stats: scene.stats(),
        };
      }, process.env.PROFILE === 'on'),
    );
  }
} finally {
  await browser.close();
}
