import { chromium } from '@playwright/test';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const base = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5173/react-laboratory/';
  await page.route(base, (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await page.goto(base);
  page.on('pageerror', (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  page.on('console', (m) => {
    if (['error', 'log'].includes(m.type())) console.log(m.text());
  });
  await page.evaluate(async () => {
    const path = '/react-laboratory/src/experiments/railway-world/';
    const { simulate, frame } = await import(path + 'engine.ts');
    const { createScene } = await import(path + 'scene.ts');
    const { commuters } = await import(path + 'commuters.ts');
    const { toolkit } = await import(path + 'detail.ts');
    const canvas = document.createElement('canvas');
    canvas.style = 'width:256px;height:144px';
    document.body.append(canvas);
    const scene = createScene(canvas, 'Low');
    const run = simulate();
    // Passenger shadows contain one world-space matrix per visible person.
    const meshes = [];
    const actors = commuters(toolkit(1), { add: (m) => meshes.push(m) });
    for (const variant of [run, simulate(undefined, 900), simulate(undefined, 900, true)]) {
      const a = variant.events.find((e) => e.id === '101' && e.station === 2 && e.kind === '着').time;
      let crossed = 0;
      for (let tick = -20; tick <= 360; tick++) {
        const t = a + tick * 0.1;
        actors(variant, t);
        const shade = meshes.at(-1);
        const f = frame(variant.trains[0], t);
        for (let i = 0; i < shade.count; i++) {
          const x = shade.instanceMatrix.array[i * 16 + 12],
            z = shade.instanceMatrix.array[i * 16 + 14];
          if (Math.abs(z + 10.56) < 0.31) {
            crossed++;
            if (!f.door || f.x !== 4000 || Math.abs(x - 3936) > 0.38) throw Error([x, z, t, f.door]);
          }
        }
      }
      if (!crossed) throw Error('no crossing');
      console.log('arrival ' + a + ' threshold samples ' + crossed);
    }
    let baseline;
    for (let cycle = 0; cycle < 5; cycle++) {
      for (let i = 0; i <= 18; i++) {
        scene.draw(run, i * 240, i % 6, 0, 0, true);
        await new Promise(requestAnimationFrame);
      }
      scene.draw(run, 294, 2, 0, 0, true);
      const stats = scene.stats();
      console.log(JSON.stringify(stats));
      const counts = stats.slice(2, 4).join();
      if (cycle === 1) baseline = counts;
      if (cycle > 1 && counts !== baseline) throw Error('Unstable geometry/texture counts');
    }
    scene.destroy();
  });
} finally {
  await browser.close();
}
