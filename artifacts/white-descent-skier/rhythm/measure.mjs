// #153 (turn rhythm): one scripted pair of linked turns and one jump, as
// the scene would draw them. From the repo root:
//   node artifacts/white-descent-skier/rhythm/measure.mjs > artifacts/white-descent-skier/rhythm/motion.json
// Drawing settings for this skier, not human norms. Metres and degrees.
import { loadCore } from "../../../harness/white-descent/load-core.mjs";
const { Rhythm, solvePose } = loadCore();
const still = { lean: 0, heading: 0, speed: 14, grounded: true, height: 0, airTime: 0, fallen: false, tuck: false, brake: false, camber: 0, lowMotion: false };
const deg = (v) => Math.round(v * 573) / 10;
const play = (from, to, at) => {
  const r = new Rhythm(), rows = [];
  for (let i = 0; i <= to * 60; i++) {
    const t = i / 60, input = r.update({ ...still, ...at(t) }, i ? 1 / 60 : 0), p = solvePose(input);
    if (t >= from && i % 6 === 0)
      rows.push({ t: +t.toFixed(1), lean: deg(input.lean), pelvis: +p.pelvis.at[1].toFixed(3), knee: p.angles.knee.map(deg), plant: input.plant.map((v) => +v.toFixed(2)), chest: deg(p.angles.chestYaw), head: deg(p.angles.headYaw) });
  }
  return rows;
};
const w = Math.PI / 3;
console.log(JSON.stringify({
  turns: play(5.5, 9, (t) => ({ lean: 0.8 * Math.sin(w * t), heading: -0.6 * Math.cos(w * t) })),
  jump: play(0.8, 3, (t) => { const u = (t - 1) / 0.9; return u > 0 && u < 1 ? { grounded: false, height: 3.6 * u * (1 - u), airTime: t - 1 } : {}; }),
}).replace(/\{"t"/g, '\n{"t"'));
