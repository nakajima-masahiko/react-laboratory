import { chromium } from '@playwright/test';
import fs from 'node:fs';
const b = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const page = await b.newPage();
const base = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5173/react-laboratory/';
await page.route(base, (route) =>
  route.fulfill({ contentType: 'text/html', body: '<body style="margin:0"></body>' }),
);
await page.route('**/scene.ts*', async (r) => {
  const res = await r.fetch();
  await r.fulfill({
    response: res,
    body: (await res.text()).replace(
      'if (mode === 4) {',
      'if(mode===6){camera.position.set(3932.8,2.55,-7.86);camera.lookAt(3936,2,-10.2)}else if(mode===7){camera.position.set(3892,10,-12);camera.lookAt(3930,2,-39)}else if (mode === 4) {',
    ),
  });
});
await page.goto(base);
await page.evaluate(async (film) => {
  const root = '/react-laboratory/src/experiments/railway-world/';
  const { createScene } = await import(root + 'scene.ts');
  const { simulate } = await import(root + 'engine.ts');
  const run = simulate();
  const canvas = document.createElement('canvas');
  canvas.style = film ? 'width:960px;height:540px' : 'width:800px;height:450px';
  document.body.append(canvas);
  const scene = createScene(canvas, 'Standard');
  window.take = (time, m) => {
    scene.draw(run, time, 2, m, 0, false);
    return canvas.toDataURL('image/jpeg', 0.94);
  };
}, !!process.env.FILM);
const [, , dir, ...views] = process.argv;
fs.mkdirSync(dir, { recursive: true });
page.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text());
});
if (process.env.FILM) {
  let i = 0;
  for (const [m, start, end, n] of [
    [0, 257, 263, 24],
    [4, 263, 274, 32],
    [6, 274, 285, 80],
    [5, 285, 289, 24],
    [0, 289, 300, 40],
    [0, 303, 316, 40],
    [2, 316, 330, 40],
    [1, 330, 340, 32],
    [7, 282, 290, 40],
    [3, 290, 300, 32],
  ]) {
    for (let j = 0; j < n; j++) {
      const data = await page.evaluate(([m, t]) => window.take(t, m), [m, start + (j * (end - start)) / n]);
      fs.writeFileSync(
        dir + '/' + String(i++).padStart(4, '0') + '.jpg',
        Buffer.from(data.split(',')[1], 'base64'),
      );
    }
    console.log(i);
  }
}
for (const view of views) {
  const [m, t] = view.split('-').map(Number);
  const data = await page.evaluate(([m, t]) => window.take(t, m), [m, t]);
  fs.writeFileSync(dir + '/' + view + '.jpg', Buffer.from(data.split(',')[1], 'base64'));
}
await b.close();
