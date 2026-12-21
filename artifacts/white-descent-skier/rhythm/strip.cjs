// Film strips: chase/action view, manual clock, one drawn frame per 2 ticks.
const { chromium } = require("playwright");
const out = process.argv[2];
(async () => {
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  const run = async (name, script) => {
    const p = await b.newPage({ viewport: { width: 640, height: 480 } }); const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("http://127.0.0.1:4197/react-laboratory/?wdSeed=147#/experiments/white-descent");
    await p.getByRole("button", { name: "滑走をはじめる" }).waitFor();
    await p.evaluate(() => window.__WHITE_DESCENT__.clock("manual"));
    await p.getByRole("button", { name: "滑走をはじめる" }).click();
    await p.keyboard.press("KeyV");
    let n = 0;
    for (const [ticks, input, shots] of script) {
      const every = shots ? ticks / shots : ticks;
      for (let done = 0; done < ticks; done += every) {
        const s = await p.evaluate(({ input, every, big }) => new Promise((ok) => {
          const api = window.__WHITE_DESCENT__; api.setInput(input); let left = every;
          const f = () => { if (left <= 0) return requestAnimationFrame(() => { const s = api.snapshot(); ok([s.time.toFixed(2), s.speed.toFixed(1), s.grounded]); }); api.stepTicks(Math.min(big, left)); left -= big; requestAnimationFrame(f); };
          f();
        }), { input, every, big: shots ? 4 : 60 });
        if (shots) { await p.screenshot({ path: `${out}/${name}-${n++}.png`, clip: { x: 170, y: 100, width: 300, height: 340 } }); console.log(name, n, ...s); }
      }
    }
    console.log(name, errs.length, "errors"); await p.close();
  };
  const go = { steer: 0, tuck: false, brake: false };
  await Promise.all([
    run("turn", [[900, { ...go, tuck: true }], [150, { ...go, steer: 1 }], [160, { ...go, steer: -1 }, 8]]),
    run("jump", [[900, { ...go, tuck: true }], [1, { ...go, jump: true }], [104, go], [64, go, 8]]),
  ]);
  await b.close();
})();
