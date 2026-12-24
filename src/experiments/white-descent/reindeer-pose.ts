import { limb, type V } from "./bear-pose";

// The joints of a running reindeer, for the drawing. It stands on its toes:
// what looks like a knee turned the wrong way is the wrist in front and the
// heel behind, over one long cannon bone. Metres; y up from the snow, -z
// where it is going.
export const deerBones = {
  fore: { upper: 0.27, lower: 0.31, cannon: 0.3 },
  hind: { upper: 0.3, lower: 0.35, cannon: 0.37 },
};
const SHOULDER: V = [0.15, 0.8, -0.44];
const HIP: V = [0.14, 0.9, 0.44];
// The share of a stride a hoof is on the snow, and when each one lands: the
// hind pair, then the fore pair, one just after the other.
const STANCE = 0.36;
const LANDS = { hind: [0, 0.13], fore: [0.5, 0.63] };
/** Strides are this long (m) before the model is scaled. */
export const STRIDE = 2.9;

export type DeerLeg = { root: V; bend: V; heel: V; hoof: V };
export type DeerPose = {
  // How the trunk is lifted and rocks: nose up (+).
  up: number;
  rock: number;
  fore: DeerLeg[];
  hind: DeerLeg[];
  // The neck's own nod, down (+).
  nod: number;
};

/** stride: how many strides it has run; run: 0 standing, 1 at full gallop. */
export function deerPose(stride: number, run: number): DeerPose {
  const beat = stride * 2 * Math.PI;
  const up = run * (0.05 + 0.05 * Math.sin(beat + 2.6)),
    rock = run * 0.09 * Math.sin(beat + 0.4);
  // The joints the legs hang from move with the trunk.
  const hang = ([x, y, z]: V, side: number): V => [side * x, y + up - z * rock, z];
  const leg = (kind: "fore" | "hind", k: number): DeerLeg => {
    const side = k ? 1 : -1,
      { upper, lower, cannon } = deerBones[kind],
      fore = kind === "fore",
      root = hang(fore ? SHOULDER : HIP, side),
      at = (((stride - LANDS[kind][k]) % 1) + 1) % 1;
    const reach = 0.46 * run,
      rest = fore ? root[2] + 0.02 : root[2] + 0.06;
    let z: number,
      y = 0.02,
      fold = 0;
    if (at < STANCE) z = rest + reach * (2 * (at / STANCE) - 1);
    else {
      // Carried forward again, folded under the belly.
      const u = (at - STANCE) / (1 - STANCE),
        e = u * u * (3 - 2 * u);
      z = rest + reach * (1 - 2 * e);
      fold = Math.sin(Math.PI * u) * run;
      y += (fore ? 0.3 : 0.24) * fold;
    }
    const hoof: V = [side * (fore ? 0.12 : 0.13), y, z];
    // The cannon leans with the leg, and folds back as it is lifted.
    const lean = ((z - rest) / 0.46) * 0.5 + (fore ? 1 : 0.75) * fold + (fore ? 0 : -0.12);
    const heel: V = [hoof[0], y + cannon * Math.cos(lean), z - cannon * Math.sin(lean)];
    // The elbow points back, the knee forward.
    const l = limb(root, heel, upper, lower, [side * 0.1, 0, fore ? 1 : -1]);
    const drift: V = [l.end[0] - heel[0], l.end[1] - heel[1], l.end[2] - heel[2]];
    return {
      root,
      bend: l.bend,
      heel: l.end,
      hoof: [hoof[0] + drift[0], hoof[1] + drift[1], hoof[2] + drift[2]],
    };
  };
  return {
    up,
    rock,
    fore: [leg("fore", 0), leg("fore", 1)],
    hind: [leg("hind", 0), leg("hind", 1)],
    nod: run * (0.16 + 0.1 * Math.sin(beat + 1.2)),
  };
}
