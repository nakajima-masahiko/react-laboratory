import { chromium } from '@playwright/test';
import fs from 'node:fs';
const dir = process.argv[2];
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text());
      process.exitCode = 1;
    }
  });
  page.on('pageerror', (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  const base = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5173/react-laboratory/';
  await page.route(base, (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await page.goto(base);
  await page.evaluate(
    async ({ width, q }) => {
      const path = '/react-laboratory/src/experiments/railway-world/';
      const { createScene } = await import(path + 'scene.ts');
      const { simulate } = await import(path + 'engine.ts');
      const c = document.createElement('canvas');
      document.body.append(c);
      c.style.width = width + 'px';
      c.style.height = (width * 9) / 16 + 'px';
      const scene = createScene(c, q),
        run = simulate();
      window.take = ([mode, t, m]) => {
        scene.draw(run, t, 2, mode, 0, false, false, m);
        return [c.toDataURL('image/jpeg', 0.94), scene.stats(), scene.info().programs];
      };
    },
    { width: Number(process.env.WIDTH ?? 800), q: process.env.QUALITY ?? 'Standard' },
  );
  async function take(name, ...a) {
    const [jpg, stats, programs] = await page.evaluate((a) => window.take(a), a);
    fs.writeFileSync(dir + '/' + name + '.jpg', Buffer.from(jpg.split(',')[1], 'base64'));
    console.log(name, stats.join(','), programs);
  }
  const shots = process.argv.slice(3);
  if (process.env.FILM) {
    // Camera, operation from/to (seconds), scenery from/to (minutes), edited duration.
    let index = 0;
    for (const [mode, start, end, from, to, seconds] of [
      [2, 316, 324, 278, 342, 6],
      [0, 261, 275, 350, 420, 6],
      [6, 275, 283, 420, 420, 6],
      [1, 330, 340, 650, 764, 6],
      [3, 300, 311, 780, 990, 5],
      [0, 279, 289, 995, 1065, 6],
      [0, 289, 298, 1065, 1065, 8],
      [3, 287, 297, 1065, 1190, 6],
      [0, 259, 275, 1190, 1260, 6],
      [6, 276, 282, 1260, 1260, 4],
      [1, 330, 340, 1260, 1340, 6],
      [2, 320, 326, 1390, 1740, 6],
    ]) {
      for (let j = 0; j < seconds * 6; j++) {
        const k = j / (seconds * 6 - 1);
        await take(
          String(index++).padStart(4, '0'),
          mode,
          start + (end - start) * k,
          (from + (to - from) * k) % 1440,
        );
      }
    }
  } else if (shots.length) for (const shot of shots) await take(shot, ...shot.split('-').map(Number));
  else
    for (const [mode, t] of [
      [0, 294],
      [2, 322],
      [1, 338],
      [3, 294],
    ])
      for (const m of [300, 420, 720, 990, 1065, 1110, 1260]) await take([mode, t, m].join('-'), mode, t, m);
} finally {
  await browser.close();
}
