import { chromium } from '@playwright/test';
import fs from 'node:fs';
const dir = process.argv[2];
fs.mkdirSync(dir, { recursive: true });
const base = process.env.RAILWAY_ORIGIN ?? 'http://localhost:5173/react-laboratory/';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
});
const page = await browser.newPage();
await page.route(base, (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }));
// Diagnostic switches run only in the intercepted v0.3 development modules.
if (process.env.ISOLATE) {
  await page.route('**/platform.ts*', async (r) => {
    const response = await r.fetch();
    const body = (await response.text()).replace(
      'const people = commuters(kit, group);',
      'const people = window.skip==="people"?()=>{}:commuters(kit,window.skip==="station"?window.stage:group);',
    );
    await r.fulfill({ response, body });
  });
  await page.route('**/morning.ts*', async (r) => {
    const response = await r.fetch();
    const body = (await response.text()).replace(
      'water.position.set',
      'ranges.visible=window.skip!=="distance";water.visible=window.skip!=="sea";water.position.set',
    );
    await r.fulfill({ response, body });
  });
}
await page.route('**/scene.ts*', async (r) => {
  const response = await r.fetch();
  let body = (await response.text())
    .replace(
      'renderer.render(world, camera);',
      'window.submitted=performance.now();renderer.render(world,camera);window.programs=renderer.info.programs.length;',
    )
    .replace(
      'if (mode === 4) {',
      'if(mode===6){camera.position.set(3932.8,2.55,-7.86);camera.lookAt(3936,2,-10.2)}else if (mode === 4) {',
    );
  if (process.env.ISOLATE)
    body = body
      .replace('const shiomi =', 'window.stage=world;const shiomi =')
      .replace('world.add(shiomi.group);', 'if(window.skip!=="station")world.add(shiomi.group);')
      .replace('traffic(kit, world, coast)', 'window.skip==="traffic"?()=>{}:traffic(kit,world,coast)')
      .replace('shipping(kit, world)', 'window.skip==="boats"?()=>{}:shipping(kit,world)')
      .replace('const show = Math.abs', 'const show = window.skip!=="trains" && Math.abs')
      .replace(
        'renderer.shadowMap.enabled = quality',
        'renderer.shadowMap.enabled = window.skip!=="shadows" && quality',
      )
      .replace(
        'town(box, x, z, quality, leaves.box)',
        'town(window.skip==="town"?()=>{}:box,x,z,quality,window.skip==="trees"?()=>{}:leaves.box)',
      )
      .replace('if (gravel && heads && surface)', 'if (window.skip!=="track" && gravel && heads && surface)')
      .replace(
        'dummy.position.set(x, y, z);',
        'if(window.skip==="wire"&&y>=3.4&&y<8.2&&z>-16&&z<10)return;if(window.skip==="track"&&y>=-.32&&y<.1&&z>-16&&z<5)return;dummy.position.set(x,y,z);',
      );
  if (!body.includes('window.submitted')) throw Error('renderer hook');
  await r.fulfill({ response, body });
});
await page.goto(base);
await page.evaluate(async () => {
  const path = new URL('src/experiments/railway-world/', location.href);
  const { createScene } = await import(path + 'scene.ts');
  const { simulate } = await import(path + 'engine.ts');
  const run = simulate();
  window.profile = async (q, mode, start, count, warm) => {
    const canvas = document.createElement('canvas');
    canvas.style = 'width:1280px;height:760px';
    document.body.append(canvas);
    const init = performance.now();
    const scene = createScene(canvas, q);
    const gl = canvas.getContext('webgl2'),
      pixel = new Uint8Array(4);
    const rows = [];
    let first, switched;
    for (let i = -1; i < count + warm; i++) {
      const a = performance.now();
      scene.draw(run, i < 0 ? 290 : start + i * 0.4, 2, i < 0 ? 0 : mode, 0, true);
      const b = performance.now();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const c = performance.now();
      await new Promise(requestAnimationFrame);
      const end = performance.now();
      if (i === -1) first = end - init;
      if (i === 0) switched = end - a;
      if (i >= warm)
        rows.push([
          end - a,
          window.submitted - a,
          b - window.submitted,
          c - b,
          end - c,
          ...scene.stats(),
          window.programs,
          performance.memory?.usedJSHeapSize,
        ]);
    }
    const data = {
      q,
      mode,
      start,
      first,
      switched,
      dpr: devicePixelRatio,
      timer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
      rows,
    };
    scene.destroy();
    canvas.remove();
    return data;
  };
});
try {
  if (process.env.ISOLATE) {
    for (const part of [
      'all',
      'trees',
      'town',
      'people',
      'trains',
      'track',
      'wire',
      'station',
      'sea',
      'boats',
      'traffic',
      'shadows',
      'distance',
    ]) {
      const data = await page.evaluate((part) => {
        window.skip = part;
        return window.profile('Standard', 0, 292, 3, 1);
      }, part);
      fs.writeFileSync(dir + '/' + part + '.json', JSON.stringify(data));
      console.log(part, data.rows[0][0], data.rows[0][5], data.rows[0][6]);
    }
  } else {
    const shots = process.env.QUICK
      ? [[0, 292, 3, 1]]
      : [
          [0, 290, 10, 7],
          [6, 276, 3, 1],
          [0, 293, 3, 1],
          [2, 322, 3, 1],
          [1, 316, 3, 1],
          [3, 294, 3, 1],
        ];
    for (const q of process.argv.length > 3
      ? process.argv.slice(3)
      : ['Standard', 'Low', 'Auto', 'High', 'Ultra']) {
      for (const shot of q === 'Standard' ? shots : shots.slice(0, 1)) {
        const data = await page.evaluate((args) => window.profile(...args), [q, ...shot]);
        const name = q + '-' + shot[1];
        fs.writeFileSync(dir + '/' + name + '.json', JSON.stringify(data));
        console.log(name, data.rows[0].slice(0, 7));
      }
    }
  }
} finally {
  await browser.close();
}
