import * as T from "three";
import type { V } from "./bear-pose";
import { blob, join, mix, rod, skin } from "./body-shapes";
import type { Body } from "./boarder-model";
import type { Boarder, Riding } from "./festival";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// The penguins of the snow festival, after the king penguin: a spindle of a
// body, widest low down, a slim bill with an orange plate, orange patches
// that run down into a golden breast, narrow flippers and webbed feet. The
// chest, the neck, both links of each flipper and the feet move by themselves.
const c = (s: string) => new T.Color(s);
const white = c(p.white),
  dark = c(p.dark);
/** An egg painted by the place on it (each -1..1). */
function painted([x, y, z]: V, [a, b, d]: V, paint: (x: number, y: number, z: number) => T.Color) {
  const g = new T.SphereGeometry(1, 26, 18);
  g.deleteAttribute("uv");
  const at = g.getAttribute("position"),
    tint: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const o = paint(at.getX(i), at.getY(i), at.getZ(i));
    tint.push(o.r, o.g, o.b);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  g.scale(a, b, d);
  g.translate(x, y, z);
  return g;
}
/** How high its middle is when it stands: the soles are on the snow then. */
export const STANDS = 0.51;
const NECK: V = [0, 0.285, -0.33];
const CHEST: V = [0, 0.25, -0.04];
const FEET: V = [0.095, 0.2, 0.44];
const FLIPPER = 0.19;

// On its belly, the head toward -z.
export function penguin(cap: string): Body {
  const back = c(p.penguin),
    edge = mix(back, dark, 0.65),
    sheen = mix(back, c(p.haze), 0.28),
    orange = c(p.amber),
    gold = c(p.gold),
    knit = c(cap);
  // Slate above, a dark edge down each flank, white below, gold at the throat.
  // y: metres toward the head; up: 1 at the spine, -1 at the belly.
  const plumage = (y: number, up: number) => {
    const line = 0.02 + 0.3 * smooth((y - 0.2) / 0.2) - 0.35 * smooth((-0.34 - y) / 0.12);
    const above = mix(edge, mix(back, sheen, smooth((up - 0.55) / 0.4)), smooth((up - line - 0.2) / 0.3)),
      below = mix(white, gold, 0.75 * smooth((y - 0.16) / 0.2));
    return mix(below, above, smooth((up - line + 0.12) / 0.26));
  };
  // Rings [toward the head, height of the middle, half width, half height].
  const body = (rings: [number, number, number, number][], from: V) => {
    const g = skin(
      rings.flatMap(([y, up, w, h], i) => {
        const n = rings[i + 1];
        const at = (u: number): [number, number, number, number, number] => [y + (n ? (n[0] - y) * u : 0), 0, up + (n ? (n[1] - up) * u : 0), w + (n ? (n[2] - w) * u : 0), h + (n ? (n[3] - h) * u : 0)];
        return n ? [at(0), at(0.5)] : [at(0)];
      }),
      (y, _x, up) => plumage(y, up),
      22,
    );
    g.rotateX(-Math.PI / 2);
    g.translate(-from[0], -from[1], -from[2]);
    return g;
  };
  const tail = skin([[0, 0, 0, 0.075, 0.03], [0.09, 0, 0, 0.06, 0.018], [0.19, 0, 0, 0.018, 0.008]], () => edge);
  tail.rotateX(Math.PI / 2 + 0.12);
  tail.translate(0, 0.235, 0.45);

  const skull = mix(back, dark, 0.7);
  const face: T.BufferGeometry[] = [
    // Black, with the orange patch behind the cheek that runs to the throat.
    painted([0, 0.03, -0.02], [0.137, 0.137, 0.155], (x, y, z) => {
      const wide = 0.34 - 0.1 * y,
        off = Math.hypot((z - 0.34) / wide, (y + 0.32) / 0.62);
      return Math.abs(x) < 0.45 ? skull : mix(mix(orange, gold, smooth((-0.2 - y) / 0.5)), skull, smooth((off - 0.75) / 0.35));
    }),
    // Narrower toward the bill.
    blob(skull, [0, 0.012, -0.125], [0.078, 0.07, 0.085]),
    // The bill, a little bent down at its tip.
    rod([0, 0.022, -0.17], [0, 0.012, -0.29], 0.032, 0.02, dark),
    rod([0, 0.012, -0.285], [0, -0.012, -0.365], 0.02, 0.006, dark),
    rod([0, -0.006, -0.165], [0, -0.012, -0.315], 0.026, 0.008, orange),
    // A woollen cap with a bobble, pulled down at the back.
    skin([[0.092, 0, -0.006, 0.143, 0.162], [0.128, 0, -0.004, 0.14, 0.158], [0.133, 0, -0.002, 0.126, 0.142], [0.195, 0, 0.01, 0.098, 0.11], [0.238, 0, 0.022, 0.045, 0.05]], (y) => (y < 0.131 ? white : knit), 18),
    blob(white, [0, 0.262, 0.028], [0.046, 0.046, 0.046]),
  ];
  for (const s of [-1, 1])
    face.push(
      // An eye at the side of the head, with a pale rim and a light in it.
      blob(mix(white, sheen, 0.35), [s * 0.106, 0.052, -0.092], [0.024, 0.032, 0.032]),
      blob(dark, [s * 0.117, 0.053, -0.099], [0.02, 0.0255, 0.0255]),
      blob(white, [s * 0.131, 0.064, -0.111], [0.0075, 0.0085, 0.0085]),
    );
  // A flat blade: dark above with a pale hind edge, pale below.
  const blade = (rings: [number, number, number, number][], s: number) => {
    const g = skin(rings.map(([y, z, w, d]) => [y, 0, z, w, d]), (_y, x, z) => (x > 0.35 || z > 0.88 ? mix(white, sheen, 0.25) : edge), 14);
    g.rotateZ((-s * Math.PI) / 2);
    // After that turn the pale side is below on one side only.
    if (s < 0) {
      g.scale(1, -1, 1);
      const index = g.getIndex()!;
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i);
        index.setX(i, index.getX(i + 1));
        index.setX(i + 1, a);
      }
      g.computeVertexNormals();
    }
    return g;
  };
  const inner: [number, number, number, number][] = [[-0.03, 0, 0.03, 0.05], [0.02, 0, 0.034, 0.068], [0.1, 0.004, 0.026, 0.07], [FLIPPER, 0.01, 0.02, 0.07], [FLIPPER + 0.025, 0.012, 0.012, 0.055]],
    outer: [number, number, number, number][] = [[-0.03, 0.008, 0.012, 0.055], [0, 0.01, 0.02, 0.07], [0.1, 0.024, 0.016, 0.062], [0.19, 0.046, 0.011, 0.042], [0.235, 0.064, 0.005, 0.014]];
  // Toes toward +z, the sole up: as it trails behind one on its belly.
  const foot = join([
    rod([0, 0, -0.04], [0, 0, 0.02], 0.045, 0.036, dark),
    blob(mix(dark, orange, 0.2), [0, 0.022, 0.065], [0.062, 0.014, 0.075]),
    ...[-1, 0, 1].flatMap((k) => [rod([k * 0.012, 0.018, 0.02], [k * 0.056, 0.024, 0.145 - 0.022 * Math.abs(k)], 0.021, 0.014, mix(dark, orange, 0.3)), blob(dark, [k * 0.059, 0.024, 0.155 - 0.022 * Math.abs(k)], [0.009, 0.009, 0.019])]),
  ]);
  return {
    trunk: { shape: join([body([[-0.5, 0.205, 0.05, 0.035], [-0.45, 0.21, 0.12, 0.09], [-0.36, 0.222, 0.198, 0.165], [-0.24, 0.238, 0.25, 0.218], [-0.1, 0.248, 0.27, 0.24], [0.04, 0.252, 0.262, 0.238], [0.14, 0.255, 0.222, 0.2], [0.2, 0.26, 0.15, 0.14]], [0, 0, 0]), tail]), on: "", at: [0, 0, 0] },
    chest: { shape: body([[-0.14, 0.25, 0.17, 0.15], [-0.08, 0.25, 0.248, 0.222], [0.04, 0.252, 0.266, 0.242], [0.16, 0.26, 0.25, 0.228], [0.26, 0.272, 0.212, 0.198], [0.34, 0.284, 0.168, 0.162], [0.41, 0.292, 0.118, 0.115]], CHEST), on: "trunk", at: CHEST },
    neck: { shape: body([[0.24, 0.28, 0.13, 0.125], [0.31, 0.285, 0.158, 0.152], [0.4, 0.29, 0.137, 0.134], [0.48, 0.292, 0.118, 0.118], [0.54, 0.292, 0.08, 0.08]], NECK), on: "chest", at: [0, NECK[1] - CHEST[1], NECK[2] - CHEST[2]] },
    head: { shape: join(face), on: "neck", at: [0, 0.007, -0.16] },
    armA: { shape: blade(inner, -1), on: "chest", at: [-0.215, 0.03, -0.2] },
    armB: { shape: blade(inner, 1), on: "chest", at: [0.215, 0.03, -0.2] },
    handA: { shape: blade(outer, -1), on: "armA", at: [-FLIPPER, 0, 0] },
    handB: { shape: blade(outer, 1), on: "armB", at: [FLIPPER, 0, 0] },
    footA: { shape: foot, on: "trunk", at: [-FEET[0], FEET[1], FEET[2]] },
    footB: { shape: foot, on: "trunk", at: FEET },
  };
}

export type Wing = { lift: number; sweep: number; bend: number };
export type PenguinPose = {
  // 0 on its belly, 1 on its feet.
  stand: number;
  // The back bent, the breast up; the head turned, nodding and to one side.
  arch: number;
  // How far the neck is up on its belly; as a rule it looks ahead.
  raise?: number;
  turn: number;
  nod: number;
  tilt: number;
  // Flippers: up and down, back along the body, and how far the tips lag.
  wings: [Wing, Wing];
  // How far each foot kicks (on the belly) or is lifted (on its feet).
  feet: [number, number];
};
/** Bends the joints; the trunk itself is placed by the caller. */
export function posePenguin(parts: Record<string, T.Object3D>, o: PenguinPose) {
  const { stand } = o;
  parts.chest.rotation.set(o.arch, 0, 0);
  // On its belly it holds its head up and looks ahead.
  const raise = (o.raise ?? 0.55) * (1 - stand);
  parts.neck.rotation.set(raise, 0, 0);
  parts.head.rotation.set(-raise - o.arch - (stand * Math.PI) / 2 + o.nod, o.turn, o.tilt);
  ["A", "B"].forEach((n, k) => {
    const s = k ? 1 : -1,
      w = o.wings[k],
      arm = parts[`arm${n}`],
      hand = parts[`hand${n}`],
      foot = parts[`foot${n}`];
    arm.rotation.order = hand.rotation.order = "YZX";
    arm.rotation.set(0.25 * w.bend, -s * w.sweep, s * w.lift);
    hand.rotation.set(0, -s * 0.18, s * w.bend);
    foot.rotation.set((stand * Math.PI) / 2 + o.feet[k] * (1 - stand), 0, 0);
    foot.position.z = FEET[2] - 0.07 * stand * Math.max(0, o.feet[k]);
  });
}

export type Mood = { time: number; number: number; sit: number; since: number | null; greet: number; calm: boolean };
/** Half a turn about the middle of its body, which lies this high. */
const MIDDLE = 0.24;
/** As it plays in the pipe. */
export function penguinRide(parts: Record<string, T.Object3D>, whole: T.Object3D, b: Boarder, here: Riding, m: Mood) {
  const { time, number, sit, calm, greet } = m,
    { trunk } = parts,
    sway = (rate: number, wide: number, late = number) => (calm ? 0 : wide * Math.sin(time * rate + late)),
    // On its feet, until it is run into.
    stand = b.play === "ring" || b.play === "surf" ? 1 - sit : 0,
    // A stroke: the tips follow the arms a quarter behind.
    flap = (rate: number, wide: number, lift: number, sweep: number, late = number): Wing => ({ lift: lift + sway(rate, wide, late), sweep, bend: -sway(rate, wide * 0.55, late + Math.PI / 2) });
  // Run into, all of them spin on their bellies like tops.
  const top = m.since !== null && sit && !calm ? smooth(m.since / 2.4) * 4 * Math.PI : 0;
  trunk.position.set(0, 0, 0);
  trunk.rotation.set(0, 0, sway(6.5, 0.1, number * 2));
  const kick = sway(9, 0.35);
  const pose: PenguinPose = { stand, arch: 0.1 + sway(6.5, 0.05), turn: sway(2, 0.3), nod: 0, tilt: 0, wings: [flap(7, 0.2, 0.1, 0.5), flap(7, 0.2, 0.1, 0.5)], feet: [kick, -kick] };
  if (stand) {
    // Round from where it slides to, as it gets up.
    if (here.face !== undefined) {
      const from = whole.rotation.y;
      whole.rotation.y = from + Math.atan2(Math.sin(here.face - from), Math.cos(here.face - from)) * stand;
    }
    // Up on its toes at every beat, and from one foot to the other.
    const ring = b.play === "ring",
      late = ring ? (b.place ?? 0) * 2 * Math.PI : 0,
      beat = calm ? 0 : Math.sin(time * 5.5 + late),
      hop = Math.abs(beat),
      lean = ring ? 0.13 * beat : sway(5.5, 0.22);
    trunk.position.y = stand * (STANDS + (ring ? 0.16 * hop : 0));
    trunk.rotation.set((stand * Math.PI) / 2, 0, 0);
    trunk.rotateY(lean);
    pose.arch = ring ? 0.06 - 0.1 * hop : 0.05;
    pose.turn = sway(3, 0.35);
    pose.tilt = -0.8 * lean;
    pose.feet = [Math.max(0, beat), Math.max(0, -beat)];
    // Flipper in flipper, or out like one who walks a rope.
    pose.wings = ring
      ? [0, 1].map(() => ({ lift: 0, sweep: 0.15 - 0.35 * hop, bend: 0 })) as [Wing, Wing]
      : [-1, 1].map((s) => ({ lift: 0, sweep: 0.05 + s * lean * 2.2, bend: sway(7, 0.2) })) as [Wing, Wing];
  } else if (b.play === "leap" && !sit) {
    // Nose up, over the top and down, or once head over heels.
    // Flat as it skips over the snow from one leap into the next.
    const clear = smooth(Math.min(here.air, 1 - here.air) / 0.16),
      turn = clear * (0.5 - here.air) * 1.3 + (calm ? 0 : (here.flip ?? 0) * 2 * Math.PI);
    trunk.rotation.set(turn, 0, 0);
    trunk.position.set(0, MIDDLE * (1 - Math.cos(turn)), MIDDLE * -Math.sin(turn));
    // Bent like a bow: hollow as it leaves the snow, round as it dives.
    pose.arch = 0.1 + clear * (0.36 * Math.cos(Math.PI * here.air) - 0.1);
    pose.turn = 0;
    pose.wings = [flap(20, 0.6, 0.2, 0.35, 0), flap(20, 0.6, 0.2, 0.35, 0)];
    pose.feet = [0.25, 0.25];
  } else if (b.play === "spin") {
    // On its back, flippers wide, round and round; run into, it rolls over.
    const over = Math.PI * (1 - sit);
    trunk.rotation.set(0, calm ? 0 : (here.spin ?? 0) * 2 * Math.PI, over);
    trunk.position.y = 0.5 * (1 - sit);
    pose.arch = -0.12;
    pose.nod = -0.35 * (1 - sit);
    pose.turn = sway(4, 0.4);
    pose.wings = [flap(8, 0.3, -0.15, 0.05), flap(8, 0.3, -0.15, 0.05)];
    pose.feet = [-0.7 + 1.3 * kick, -0.7 - 1.3 * kick];
  } else {
    // In a line, flippers up and down one after another; the rest greet.
    const row = b.play === "train";
    pose.wings = [0, 1].map(() => flap(7, row ? 0.5 : 0.15, 0.2 + 0.55 * greet, row ? 0.4 : 0.7 - 0.5 * greet, row ? -number * 0.9 : number)) as [Wing, Wing];
    trunk.rotation.x = sway(5, 0.06);
    pose.arch = 0.12 + sway(7, 0.08, -number * 0.9 + 1);
  }
  posePenguin(parts, pose);
  whole.rotateY(top);
}
