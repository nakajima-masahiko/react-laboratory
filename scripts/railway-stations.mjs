import { chromium } from '@playwright/test';
import fs from 'node:fs';
const dir = process.argv[2] || '/tmp/stations';
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const base = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5252/react-laboratory/';
try {
  const p = await b.newPage();
  await p.route(base, (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await p.routeWebSocket('**/*', () => {});
  await p.goto(base);
  const times = await p.evaluate(async (quality) => {
    const path = '/react-laboratory/src/experiments/railway-world/';
    const { simulate } = await import(path + 'engine.ts');
    const { createScene } = await import(path + 'scene.ts');
    const run = simulate(),
      c = document.createElement('canvas');
    document.body.append(c);
    const scene = createScene(c, quality);
    window.capture = ([s, mode, time, m, w, h, image]) => {
      c.style.cssText = 'width:' + w + 'px;height:' + h + 'px';
      const start = performance.now();
      scene.draw(run, time, s, mode, 0, false, false, m);
      const gl = c.getContext('webgl2');
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return [
        Math.round(performance.now() - start),
        scene.stats(),
        scene.info().programs,
        image ? c.toDataURL('image/jpeg', 0.88).split(',')[1] : null,
      ];
    };
    return Array.from({ length: 6 }, (_, i) =>
      i ? run.events.find((e) => e.station === i && e.id === '101' && e.kind === '着').time + 3 : 12,
    );
  }, process.env.QUALITY ?? 'Low');
  async function take(id, s, mode, t = times[s], minute = 420, w = 640, h = 400) {
    const [ms, stats, programs, data] = await p.evaluate(
      (a) => window.capture(a),
      [s, mode, t, minute, w, h, !!id],
    );
    if (data) fs.writeFileSync(dir + '/' + id + '.jpg', Buffer.from(data, 'base64'));
    console.log([s, mode, t, minute, ms, ...stats, programs].join(','));
  }
  if (process.env.COMPARE) {
    for (const mode of [0, 4, 5])
      for (const t of [274, 294, 303, 306]) await take(mode + '-' + t, 2, mode, t);
  }
  if (process.env.PROFILE)
    for (let j = 0; j < Number(process.env.PROFILE); j++)
      for (let s = 0; s < 6; s++) for (const mode of [0, 4, 5]) await take(null, s, mode);
  if (process.env.EMPTY)
    for (let s = 0; s < 6; s++) await take('empty-' + s, s, 4, 90, 1065);
  if (process.env.SURVEY)
    for (let s = 0; s < 6; s++) for (const mode of [0, 4, 5]) await take(s + '-' + mode, s, mode);
} finally {
  await b.close();
}
