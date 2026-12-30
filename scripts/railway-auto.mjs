import { governor } from '../src/experiments/railway-world/performance.ts';
import assert from 'node:assert/strict';
globalThis.document = { hidden: false };
let now = 10000;
const g = governor();
function step(n, dt, playing = true) {
  let factor;
  while (n--) factor = g.step((now += dt), playing);
  return factor;
}
assert.equal(step(300, 16), 1);
step(1, 550);
assert.equal(step(60, 16), 1);
assert.equal(step(240, 48), 0.72);
document.hidden = true;
assert.equal(step(200, 16), 0.72);
document.hidden = false;
assert.equal(step(600, 16), 1);
g.restart();
assert.equal(step(11, 350), 1);
assert.equal(step(1, 350), 0.89);
assert.equal(step(40, 16, false), 0.89);
assert.equal(step(1, 7000), 0.89);
assert.equal(step(200, 16), 1);
console.log('Auto resolution recovery, warm-up and isolated stalls passed');
