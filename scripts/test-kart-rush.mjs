/** Compile the DOM-free simulation in isolation and exercise actual race rules. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
const output = mkdtempSync(join(tmpdir(), "abyss-tests-"));
writeFileSync(join(output, "package.json"), '{"type":"commonjs"}');
execFileSync(
  process.execPath,
  [
    resolve("node_modules/typescript/bin/tsc"),
    "src/experiments/kart-rush/engine.ts",
    "src/experiments/kart-rush/pad-input.ts",
    "src/experiments/kart-rush/track.ts",
    "--ignoreConfig",
    "--target",
    "ES2022",
    "--module",
    "commonjs",
    "--skipLibCheck",
    "--outDir",
    output,
  ],
  { stdio: "inherit" },
);
const require = createRequire(import.meta.url);
const { Race, STEP, emptyInput } = require(join(output, "engine.js"));
const { LENGTH, LAPS, position, curvature, roadFrame, bankAt, FORK_START, FORK_END, BOOST_PADS } = require(join(output, "track.js"));
after(() => rmSync(output, { recursive: true, force: true }));
function started(difficulty = "normal") {
  const race = new Race();
  race.start(difficulty);
  for (let i = 0; i < 181; i++) race.step(STEP, emptyInput());
  return race;
}
function advance(race, seconds, input = emptyInput()) {
  for (let i = 0; i < seconds / STEP; i++) race.step(STEP, input);
}
test("closed track is continuous and has finite geometry throughout", () => {
  const a = position(0),
    b = position(LENGTH);
  assert.deepEqual(a, b);
  for (let s = 0; s < LENGTH; s += 2) {
    const p = position(s);
    assert.ok(Number.isFinite(p.x + p.y + p.z + curvature(s)));
    const n = position(s + 1);
    assert.ok(Math.hypot(n.x - p.x, n.y - p.y, n.z - p.z) < roadFrame(s).metric * 1.2 + 0.1);
  }
});
test("countdown holds all cars; start, pause and resume keep race time consistent", () => {
  const r = new Race();
  r.start("normal");
  const s = r.cars[0].s;
  advance(r, 2);
  assert.equal(r.cars[0].s, s);
  advance(r, 2);
  assert.equal(r.phase, "racing");
  r.pause();
  const before = JSON.stringify([r.cars, r.time]);
  advance(r, 5);
  assert.equal(JSON.stringify([r.cars, r.time]), before);
  r.resume();
  advance(r, 1);
  assert.ok(r.cars[0].s > s);
});
test("brake stops the car and cannot reverse across the finish for extra laps", () => {
  const r = started();
  advance(r, 6);
  const forward = r.cars[0].s;
  advance(r, 6, { ...emptyInput(), brake: true });
  assert.equal(r.cars[0].speed, 0);
  assert.ok(r.cars[0].s >= forward);
  const stopped = r.cars[0].s;
  advance(r, 3, { ...emptyInput(), brake: true });
  assert.equal(r.cars[0].s, stopped);
});
test("drift release awards boost and rails prevent leaving the course", () => {
  const r = started();
  advance(r, 3);
  advance(r, 1.3, { ...emptyInput(), steer: 1, drift: true });
  assert.ok(r.cars[0].drift > 0.45);
  r.step(STEP, emptyInput());
  assert.ok(r.cars[0].boost > 0);
  advance(r, 30, { ...emptyInput(), steer: 1 });
  assert.ok(Math.abs(r.cars[0].lane) <= 7.5);
  assert.ok(r.cars[0].s > 0);
});
test("item gates grant items; turbo is consumed once", () => {
  const r = started();
  const c = r.cars[0];
  c.s = 89.8;
  c.lane = 0;
  c.speed = 30;
  c.heading = 0;
  r.step(STEP, emptyInput());
  assert.ok(c.item);
  c.item = "turbo";
  r.useItem(c);
  assert.equal(c.item, null);
  assert.ok(c.boost > 0);
  const boost = c.boost;
  r.useItem(c);
  assert.equal(c.boost, boost);
});
test("a shield absorbs one hit, then a later hit slows the car", () => {
  const r = started();
  const c = r.cars[0];
  c.item = "shield";
  c.speed = 30;
  r.useItem(c);
  r.hit(c);
  assert.equal(c.shield, 0);
  assert.equal(c.speed, 30);
  r.hit(c);
  assert.ok(c.speed < 30);
  assert.ok(c.stun > 0);
});
test("sonar pulse hits a car across the lap seam", () => {
  const r = started();
  r.cars[0].s = LENGTH - 6;
  r.cars[0].lane = 0;
  r.cars[0].item = "pulse";
  r.cars[1].s = LENGTH + 1;
  r.cars[1].lane = 0;
  r.cars[1].speed = 0;
  r.useItem(r.cars[0]);
  advance(r, 0.08);
  assert.ok(r.cars[1].stun > 0);
});
test("all six cars can finish three laps; reset clears every race effect", () => {
  const r = started();
  advance(r, 450);
  assert.equal(r.phase, "finished");
  assert.ok(r.cars.every((c) => c.finish !== null && c.s === LENGTH * LAPS));
  assert.equal(r.order().length, 6);
  r.reset();
  assert.equal(r.phase, "ready");
  assert.equal(r.time, 0);
  assert.equal(r.pulses.length, 0);
  assert.ok(
    r.cars.every((c) => c.finish === null && c.item === null && c.boost === 0),
  );
});
test("seeded AI is repeatable and difficulty changes opponents pace", () => {
  const a = started(),
    b = started(),
    easy = started("easy"),
    hard = started("hard");
  for (const r of [a, b, easy, hard]) advance(r, 40);
  assert.deepEqual(a.cars, b.cars);
  assert.ok(
    hard.cars.slice(1).reduce((n, c) => n + c.s, 0) >
      easy.cars.slice(1).reduce((n, c) => n + c.s, 0),
  );
});

test("fork routes are continuous and the safe route is physically longer", () => {
  const lengths = [-4, 4].map(lane => {
    let length = 0;
    for (let s = FORK_START; s < FORK_END; s += .5) {
      const a = position(s, lane), b = position(s + .5, lane);
      const step = Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
      assert.ok(step < 1.5);
      length += step;
    }
    return length;
  });
  assert.ok(lengths[1] > lengths[0] + 5, JSON.stringify(lengths));
  for (const s of [FORK_START, FORK_END]) for (const lane of [-4, 4]) {
    const a = position(s - .001, lane), b = position(s + .001, lane);
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.01);
  }
});
test("boost panels trigger only on crossing within their lane", () => {
  const pad = BOOST_PADS[0];
  for (const onPanel of [true, false]) {
    const r = started(); r.cars = [r.cars[0]];
    Object.assign(r.cars[0], {s: pad.s-.1, lane: onPanel ? pad.lane : 4, speed: 30});
    r.step(STEP, emptyInput());
    assert.equal(r.cars[0].boost > 1, onPanel);
    r.cars[0].boost=0; r.step(STEP, emptyInput());
    assert.equal(r.cars[0].boost, 0);
  }
});
test("route locks prevent crossing the gap and reset after merge", () => {
  for(const sign of [-1,1]) {
    const r=started(); r.cars=[r.cars[0]];
    Object.assign(r.cars[0],{s:(FORK_START+FORK_END)/2,lane:sign*4,speed:25});
    advance(r,1,{...emptyInput(),steer:-sign});
    assert.equal(r.cars[0].route,sign);
    assert.ok(r.cars[0].lane*sign>1);
    r.cars[0].s=FORK_END+1;r.step(STEP,emptyInput());assert.equal(r.cars[0].route,0);
  }
});
test("elevation and banking stay finite and affect coasting",()=>{
  let low=Infinity, high=-Infinity;
  for(let s=0;s<LENGTH;s+=5){low=Math.min(low,position(s).y);high=Math.max(high,position(s).y);assert.ok(Math.abs(bankAt(s))<=.22);}
  assert.ok(high-low>25);
  const speeds=[];
  for(const descending of [true,false]){
    let s=0;while(s<LENGTH && (descending ? roadFrame(s,-4).slope>-.05 : roadFrame(s,-4).slope<.05))s++;
    assert.ok(s<LENGTH);const r=started();r.cars=[r.cars[0]];Object.assign(r.cars[0],{s,lane:-4,speed:20});
    advance(r,.2,{...emptyInput(),throttle:false});speeds.push(r.cars[0].speed);
  }
  assert.ok(speeds[0]>speeds[1]);
});

test("separated routes do not collide and merge preserves ranking progress", () => {
  const r=started(); r.cars=r.cars.slice(0,2);
  const s=(FORK_START+FORK_END)/2;
  Object.assign(r.cars[0],{s,lane:-2,route:-1,speed:20});
  Object.assign(r.cars[1],{s,lane:1.2,route:1,speed:20});
  const before=r.cars.map(c=>c.s);
  r.step(STEP,emptyInput());
  for(let i=0;i<2;i++)assert.ok(r.cars[i].s>before[i]);
  assert.ok(Math.abs(position(s,-2).x-position(s,1.2).x)+Math.abs(position(s,-2).z-position(s,1.2).z)>30);
  Object.assign(r.cars[0],{s:FORK_END-.1,lane:-4,speed:30});
  Object.assign(r.cars[1],{s:FORK_END-5,lane:4,speed:20});
  advance(r,.1);
  assert.equal(r.order()[0].id,0);
  assert.ok(r.cars[0].s>FORK_END);
  assert.equal(r.cars[0].route,0);
});

const {padInput}=require(join(output,"pad-input.js"));
test("360 degree pad preserves angles, reverses steering and scales strength",()=>{
  for(let degrees=0;degrees<360;degrees++){
    const a=degrees*Math.PI/180,x=Math.cos(a)*.7,y=Math.sin(a)*.7;
    const v=padInput({x,y,drift:false});
    assert.ok(Math.abs(v.steer/(-x || 1) - (.7-.08)/.92/.7)<1e-8 || Math.abs(x)<1e-8);
    assert.equal(v.drift,false);
    assert.ok(v.throttle>=0 && v.brake>=0 && !(v.throttle>0 && v.brake>0));
  }
  const rightUp=padInput({x:.6,y:-.8,drift:false});
  assert.ok(rightUp.steer<0 && rightUp.throttle>0 && rightUp.brake===0);
  assert.ok(padInput({x:-1,y:0,drift:false}).steer>0);
  assert.ok(Math.abs(padInput({x:.3,y:0,drift:false}).steer)<Math.abs(padInput({x:.8,y:0,drift:false}).steer));
  assert.ok(Math.abs(padInput({x:.01,y:.01,drift:false}).steer)===0);
});
test("analog throttle and brake reach the actual simulation",()=>{
  const speed=(throttle,brake)=>{const r=started();r.cars=[r.cars[0]];r.cars[0].speed=15;advance(r,.5,{...emptyInput(),throttle,brake});return r.cars[0].speed;};
  assert.ok(speed(1,0)>speed(.5,0));assert.ok(speed(.5,0)>speed(0,0));
  assert.ok(speed(0,.3)>speed(0,1));
});
