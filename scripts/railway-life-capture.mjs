// Vite dev server. Capture the same scene as 鑑賞, with explicit seconds.
// Each cue specifies camera, sky minutes, duration, city seconds, fps,
// operating seconds and optional scenery minutes per second.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const out = process.argv[2] ?? '/tmp/living-towns';
const origin = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5264/react-laboratory/';
const cues = [
  [41, 300, 5, 0, 6],
  [46, 315, 4, 0, 6],
  [43, 420, 6, 1, 8],
  [39, 420, 6, 3, 16],
  [11, 420, 6, 0, 16],
  [38, 420, 22, 2, 8],
  [48, 720, 3, 17.6, 20],
  [47, 720, 5, 0, 10],
  [45, 720, 6, 0, 8],
  [42, 990, 10, 3, 8, 421],
  [11, 990, 7, 3, 12],
  [40, 1065, 7, 1, 8],
  [44, 1065, 6, 0, 6],
  [43, 1260, 5, 1, 6],
  [39, 420, 10, 0, 6, 275, 84],
];
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const p = await browser.newPage();
  await p.route(origin, (r) => r.fulfill({ contentType: 'text/html', body: '<body/>' }));
  await p.goto(origin);
  await p.evaluate(async (base) => {
    const { simulate } = await import(base + 'engine.ts'),
      { createScene } = await import(base + 'scene.ts'),
      { vistas } = await import(base + 'views.ts');
    const c = document.createElement('canvas');
    document.body.appendChild(c);
    c.style.cssText = 'width:976px;height:550px';
    const scene = createScene(c, 'Low'),
      run = simulate();
    window.capture = async ([m, d, start, t, first]) => {
      const station = vistas.find((v) => v.id === m).station;
      const draw = () => scene.draw(run, start, station, m, 0, !first, false, d, t, 2);
      if (first) {
        draw();
        await scene.ready();
      }
      draw();
      const { people, updated, cars, bicycles, lifeMs, districtMs } = scene.info();
      return [
        c.toDataURL('image/jpeg', 0.95).split(',')[1],
        { people, updated, cars, bicycles, lifeMs, districtMs },
      ];
    };
  }, origin + 'src/experiments/railway-world/');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(out + '/cues.json', JSON.stringify(cues));
  for (const [j, [mode, minute, duration, time, fps, start = 294, rate = 0]] of cues.entries()) {
    if (process.argv[3] && !process.argv.slice(3).includes(String(j))) continue;
    const dir = out + '/' + j;
    fs.mkdirSync(dir, { recursive: true });
    const samples = [];
    for (let i = 0; i < duration * fps; i++) {
      const s = i / fps;
      const [image, stats] = await p.evaluate(
        (a) => window.capture(a),
        [mode, minute + s * rate, start + s, time + s, !i],
      );
      fs.writeFileSync(dir + '/' + String(i).padStart(4, '0') + '.jpg', Buffer.from(image, 'base64'));
      samples.push(stats);
    }
    fs.writeFileSync(dir + '/metrics.json', JSON.stringify(samples));
    console.log(j, mode, samples.length, samples[0]);
  }
} finally {
  await browser.close();
}
