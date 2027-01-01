// Vite dev server. Rapid jumps before imports settle, then warm traversals.
import { chromium, expect } from '@playwright/test';
const root = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5263/react-laboratory/';
const b = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
});
try {
  const p = await b.newPage();
  await p.route(root, (r) => r.fulfill({ contentType: 'text/html', body: '<body/>' }));
  await p.goto(root);
  const result = await p.evaluate(async (base) => {
    const { stream, nearby } = await import(base + 'streaming.ts');
    const ids = [],
      removed = [];
    const loader = stream(
      (d) => {
        ids.push(d.id);
        return d.id;
      },
      (id) => removed.push(id),
      () => {},
    );
    for (const id of [1, 5, 0, 3, 4]) loader.update([id]);
    await loader.ready();
    loader.update([]);
    for (let x = 0; x <= 10000; x += 5) {
      const a = nearby(x, false);
      if (a.length > 2 || !a.includes(Math.round(x / 2000))) throw Error('bounds');
    }
    const { simulate } = await import(base + 'engine.ts'),
      { createScene } = await import(base + 'scene.ts');
    const run = simulate(),
      c = document.createElement('canvas');
    document.body.appendChild(c);
    c.style.cssText = 'width:320px;height:190px';
    const scene = createScene(c, 'Low'),
      gl = c.getContext('webgl2'),
      cycles = [],
      loads = [];
    const draw = (i) => scene.draw(run, 294, i, [14, 20, 7, 25, 30, 36][i], 0, true);
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 6; i++) {
        draw(i);
        await scene.ready();
        draw(i);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        if (!j) loads.push(Math.round(performance.getEntriesByName('railway-district-' + i).at(-1).duration));
      }
      cycles.push([...scene.stats().slice(2, 4), scene.info().programs, performance.memory.usedJSHeapSize]);
    }
    scene.destroy();
    return { ids, removed, cycles, loads };
  }, root + 'src/experiments/railway-world/');
  console.log(JSON.stringify(result));
  expect(result.ids).toEqual([4]);
  expect(result.removed).toEqual([4]);
  expect(result.cycles[2].slice(0, 3)).toEqual(result.cycles[1].slice(0, 3));
} finally {
  await b.close();
}
