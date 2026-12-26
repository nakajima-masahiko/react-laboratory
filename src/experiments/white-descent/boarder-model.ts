import * as T from "three";
import type { V } from "./bear-pose";
import { blob, bone, join, mix, rod, skin } from "./body-shapes";
import type { Descent } from "./engine";
import { boarderAt, FLIGHT_EDGE as EDGE, type Boarder, type Riding, type Who } from "./festival";
import { boardJoints, type BoardPose, type Joints } from "./board-pose";
import { BINDING, LEOPARD, leopardJoints, leopardRide, SCARF, TAIL } from "./leopard-pose";
import { RABBIT, RABBIT_BINDING, RABBIT_HOP, rabbitRide, type RabbitPose } from "./rabbit-pose";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// The animals that ride the half-pipe (festival.ts): mountain hares in
// ribbons and fluffy scarves, penguins that slide, leap and dance, and the
// champion, a snow leopard in sunglasses. There are many, so each part of a
// kind is one instanced mesh, posed by a skeleton that is never drawn.
const c = (s: string) => new T.Color(s);
const white = c(p.white),
  dark = c(p.dark);

type Part = { shape: T.BufferGeometry; on: string; at: V };
/** Which parts hang from which: "" is the board, or the belly. */
export type Body = Record<string, Part>;

/** A ring of wool round a neck. */
function wool(color: T.Color, at: V, wide: number, thick: number) {
  const g = new T.TorusGeometry(wide, thick, 7, 14);
  g.rotateX(Math.PI / 2 - 0.12);
  g.translate(...at);
  g.deleteAttribute("uv");
  const n = g.getAttribute("position").count;
  g.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: n }, () => [color.r, color.g, color.b]).flat(), 3));
  return g;
}
/** A board that lies along z, turned up at both ends. */
function board(top: T.Color, long: number, wide: number) {
  const g = skin(
    [
      [-long / 2, 0, -0.1, wide * 0.3, 0.018],
      [-long * 0.42, 0, -0.03, wide * 0.46, 0.022],
      [-long * 0.3, 0, 0, wide * 0.5, 0.024],
      [long * 0.3, 0, 0, wide * 0.5, 0.024],
      [long * 0.42, 0, -0.03, wide * 0.46, 0.022],
      [long / 2, 0, -0.1, wide * 0.3, 0.018],
    ],
    (y, x) => (Math.abs(x) > 0.92 || Math.abs(Math.abs(y) - long * 0.36) < 0.05 ? white : top),
  );
  g.rotateX(Math.PI / 2);
  return g;
}

// Sideways on the board: the breast toward -x, the way it goes toward -z.
export function rabbit(jacket: string, scarf: string): Body {
  const fur = white,
    shade = mix(c(p.trail), white, 0.55),
    blush = c(p.blossom),
    coat = c(jacket),
    warm = c(scarf);
  const face: T.BufferGeometry[] = [
    blob(fur, [0, 0.2, 0], [0.235, 0.215, 0.24]),
    // Full cheeks, a small nose, great eyes with a light in them.
    blob(fur, [-0.12, 0.13, 0], [0.13, 0.1, 0.17]),
    blob(blush, [-0.248, 0.165, 0], [0.018, 0.016, 0.024]),
  ];
  for (const s of [-1, 1]) {
    face.push(
      blob(dark, [-0.196, 0.22, s * 0.105], [0.034, 0.062, 0.042]),
      blob(white, [-0.226, 0.246, s * 0.108 - 0.012], [0.01, 0.019, 0.015]),
      // A lash at the outer corner.
      rod([-0.196, 0.262, s * 0.135], [-0.168, 0.27, s * 0.182], 0.01, 0.004, dark),
      blob(mix(blush, white, 0.25), [-0.187, 0.13, s * 0.165], [0.018, 0.026, 0.036]),
    );
  }
  // The ribbon, at the root of one ear.
  const bow: T.BufferGeometry[] = [blob(blush, [-0.05, 0.42, -0.1], [0.035, 0.038, 0.035])];
  for (const s of [-1, 1]) bow.push(blob(blush, [-0.05, 0.42 + s * 0.035, -0.1 + s * 0.085], [0.03, 0.06, 0.078], 0));
  const lining = (y: number, x: number, side: number) => (y > 0.5 ? dark : x < -0.35 && Math.abs(side) < 0.72 ? mix(white, blush, 0.6) : fur),
    root = skin([[-0.02, 0, 0, 0.026, 0.036], [0, 0, 0, 0.03, 0.045], [0.14, 0, 0, 0.036, 0.075], [0.29, 0, 0, 0.035, 0.078], [0.32, 0, 0, 0.022, 0.05]], lining),
    tip = skin([[-0.03, 0, 0, 0.022, 0.05], [0, 0, 0, 0.034, 0.077], [0.1, 0, 0, 0.032, 0.072], [0.22, 0, 0, 0.026, 0.055], [0.3, 0, 0, 0.008, 0.012]], (y, x, side) => lining(y + 0.28, x, side));
  const { thigh, shin, upper, fore } = RABBIT;
  // Knickerbockers of fur over long feet in boots; mittens on the paws.
  const leg = {
      top: join([bone(thigh, [[-0.2, 0.07, 0.07], [0.1, 0.112, 0.108], [0.6, 0.098, 0.094], [1, 0.082, 0.08]], () => shade), blob(shade, [0, -thigh, 0], [0.084, 0.082, 0.08])]),
      low: bone(shin, [[0, 0.08, 0.078], [0.4, 0.078, 0.074], [1, 0.064, 0.062]], () => shade),
      boot: join([blob(dark, [-0.035, -0.035, 0], [0.125, 0.06, 0.072]), blob(dark, [0.005, 0.02, 0], [0.076, 0.062, 0.074])]),
    },
    arm = {
      top: join([bone(upper, [[-0.15, 0.045, 0.045], [0.1, 0.066, 0.064], [1, 0.054, 0.054]], () => coat), blob(coat, [0, -upper, 0], [0.056, 0.055, 0.055])]),
      low: bone(fore, [[0, 0.054, 0.054], [0.85, 0.05, 0.05], [1, 0.042, 0.042]], (v) => (v > 0.8 ? warm : coat)),
      paw: join([blob(white, [0, -0.035, 0], [0.06, 0.06, 0.06]), blob(white, [-0.04, -0.015, -0.03], [0.025, 0.03, 0.025])]),
    };
  const loin = RABBIT.loin[1],
    chest = loin + RABBIT.chest[1];
  const body: Body = {
    board: { shape: board(blush, 1.36, 0.3), on: "", at: [0, 0.03, 0] },
    hips: {
      shape: join([
        skin([[-0.085, 0, 0, 0.07, 0.085], [-0.05, 0, 0, 0.13, 0.15], [0.02, 0, 0, 0.17, 0.193], [0.09, 0, 0, 0.165, 0.185], [0.14, 0, 0, 0.13, 0.145]], (y) => (y < 0.01 ? white : coat)),
        blob(white, [0.18, 0.01, 0], [0.09, 0.09, 0.09]),
      ]),
      on: "",
      at: [0, 0.44, 0],
    },
    loin: { shape: skin([[-0.07, 0, 0, 0.12, 0.14], [-0.02, 0, 0, 0.17, 0.19], [0.06, 0, 0, 0.162, 0.182], [0.13, 0, 0, 0.146, 0.164], [0.19, 0, 0, 0.1, 0.115]], () => coat), on: "", at: [0, 0.44 + loin, 0] },
    chest: {
      shape: join([
        skin([[-0.09, 0, 0, 0.11, 0.12], [-0.05, 0, 0, 0.158, 0.178], [0.03, 0, 0, 0.142, 0.16], [0.11, 0, 0, 0.115, 0.13], [0.17, 0, 0, 0.07, 0.08]], () => coat),
        wool(warm, [0, 0.15, 0], 0.12, 0.065),
      ]),
      on: "",
      at: [0, 0.44 + chest, 0],
    },
    head: { shape: join([...face, ...bow]), on: "chest", at: [0, 0.17, 0] },
  };
  ["A", "B"].forEach((s, k) => {
    body[`ear${s}0`] = { shape: root, on: "head", at: [0.02, 0.37, k ? 0.1 : -0.1] };
    body[`ear${s}1`] = { shape: tip, on: `ear${s}0`, at: [0, 0.28, 0] };
    body[`thigh${s}`] = { shape: leg.top, on: "", at: [0, 0.42, 0] };
    body[`shin${s}`] = { shape: leg.low, on: "", at: [0, 0.27, 0] };
    body[`boot${s}`] = { shape: leg.boot, on: "", at: [0, RABBIT_BINDING.high, 0] };
    body[`upper${s}`] = { shape: arm.top, on: "", at: [0, 0.7, 0] };
    body[`fore${s}`] = { shape: arm.low, on: `upper${s}`, at: [0, -upper, 0] };
    body[`paw${s}`] = { shape: arm.paw, on: `fore${s}`, at: [0, -fore, 0] };
  });
  body.scarf0 = { shape: skin([[0.03, 0, 0, 0.04, 0.05], [-0.08, 0, 0, 0.046, 0.058], [-0.18, 0, 0, 0.044, 0.056]], () => warm), on: "chest", at: [0.05, 0.14, 0.09] };
  body.scarf1 = { shape: join([skin([[0.02, 0, 0, 0.04, 0.052], [-0.08, 0, 0, 0.05, 0.062], [-0.17, 0, 0, 0.05, 0.064]], () => warm), blob(white, [0, -0.2, 0], [0.062, 0.062, 0.062])]), on: "scarf0", at: [0, -0.17, 0] };
  return body;
}

// On its belly, the head toward -z.
export function penguin(cap: string): Body {
  const back = c(p.penguin),
    beak = c(p.amber),
    knit = c(cap);
  const body = skin(
    [
      [-0.5, 0, 0.18, 0.05, 0.04],
      [-0.42, 0, 0.21, 0.17, 0.14],
      [-0.2, 0, 0.24, 0.27, 0.23],
      [0.08, 0, 0.25, 0.28, 0.24],
      [0.3, 0, 0.27, 0.2, 0.19],
      [0.4, 0, 0.3, 0.13, 0.13],
    ],
    (_y, _x, up) => (up < 0.1 ? white : back),
  );
  body.rotateX(-Math.PI / 2);
  const face: T.BufferGeometry[] = [
    blob(back, [0, 0.1, -0.1], [0.19, 0.18, 0.18]),
    blob(beak, [0, 0.06, -0.31], [0.055, 0.032, 0.1]),
    // A woollen cap with a bobble.
    skin([[0.16, 0, -0.08, 0.19, 0.18], [0.25, 0, -0.07, 0.15, 0.14], [0.31, 0, -0.06, 0.06, 0.06]], (y) => (y < 0.17 ? white : knit)),
    blob(white, [0, 0.34, -0.06], [0.055, 0.055, 0.055]),
  ];
  for (const s of [-1, 1])
    face.push(
      blob(white, [s * 0.095, 0.1, -0.2], [0.075, 0.085, 0.08]),
      blob(dark, [s * 0.1, 0.115, -0.272], [0.024, 0.034, 0.018]),
    );
  const flipper = skin(
    [
      [0, 0, 0, 0.05, 0.09],
      [0.2, 0, 0.03, 0.035, 0.1],
      [0.4, 0, 0.1, 0.012, 0.03],
    ],
    () => back,
  );
  const wing = (s: number) => {
    const g = flipper.clone();
    g.rotateZ((-s * Math.PI) / 2);
    return g;
  };
  return {
    trunk: { shape: join([body, blob(beak, [-0.1, 0.16, 0.56], [0.06, 0.03, 0.11]), blob(beak, [0.1, 0.16, 0.56], [0.06, 0.03, 0.11])]), on: "", at: [0, 0, 0] },
    head: { shape: join(face), on: "trunk", at: [0, 0.27, -0.36] },
    armA: { shape: wing(-1), on: "trunk", at: [-0.22, 0.28, -0.12] },
    armB: { shape: wing(1), on: "trunk", at: [0.22, 0.28, -0.12] },
  };
}

// Tall, long in the leg, a long scarf and a longer tail. Sideways like a hare.
export function leopard(): Body {
  const grey = c(p.leopard),
    pale = c(p.leopardPale),
    spot = c(p.leopardDark),
    lens = c(p.lens),
    scarf = c(p.coral),
    shine = c(p.haze);
  // Dark rosettes on the grey, none on the pale breast.
  const fur = (y: number, x: number, z: number) =>
    x < -0.55 ? pale : Math.sin(y * 34 + x * 5) * Math.cos(z * 9 + y * 21) > 0.42 ? spot : grey;
  const face: T.BufferGeometry[] = [
    blob(grey, [0, 0.15, 0], [0.17, 0.165, 0.165]),
    blob(pale, [-0.13, 0.09, 0], [0.085, 0.065, 0.1]),
    blob(dark, [-0.21, 0.118, 0], [0.02, 0.018, 0.03]),
    // A grin, one corner higher than the other.
    rod([-0.212, 0.066, 0], [-0.192, 0.084, 0.055], 0.009, 0.006, spot),
    rod([-0.212, 0.066, 0], [-0.196, 0.075, -0.045], 0.009, 0.006, spot),
  ];
  // Sunglasses, with the sky in them: they come off (party-scene.ts).
  const glasses: T.BufferGeometry[] = [
    rod([-0.155, 0.19, -0.16], [-0.155, 0.19, 0.16], 0.024, 0.024, lens),
    rod([-0.12, 0.19, -0.165], [0.06, 0.19, -0.165], 0.014, 0.014, lens),
    rod([-0.12, 0.19, 0.165], [0.06, 0.19, 0.165], 0.014, 0.014, lens),
  ];
  for (const s of [-1, 1]) {
    glasses.push(
      blob(lens, [-0.16, 0.172, s * 0.078], [0.034, 0.052, 0.07]),
      blob(shine, [-0.19, 0.19, s * 0.078 - 0.02], [0.008, 0.012, 0.026]),
    );
    face.push(
      blob(white, [-0.145, 0.175, s * 0.075], [0.026, 0.036, 0.042]),
      blob(dark, [-0.166, 0.175, s * 0.07], [0.012, 0.026, 0.02]),
      blob(grey, [0.02, 0.29, s * 0.12], [0.03, 0.055, 0.055]),
      blob(spot, [0.045, 0.295, s * 0.125], [0.02, 0.045, 0.04]),
      blob(spot, [-0.05, 0.28, s * 0.04], [0.03, 0.015, 0.02]),
    );
  }
  // Limbs hang from their joints: full at the top, slim at the next joint.
  const limb = (long: number, rings: [number, number, number][]) =>
    skin(
      // Finer rings than it is drawn with, to carry its spots.
      rings.flatMap((a, i) => {
        const b = rings[i + 1] ?? a;
        return (b === a ? [0] : [0, 0.25, 0.5, 0.75]).map((u): [number, number, number, number, number] => [-(a[0] + (b[0] - a[0]) * u) * long, 0, 0, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]);
      }),
      (y, x, z) => (Math.sin(y * 46 + 1) * Math.cos(2 * Math.atan2(z, x) + Math.round(y * 14) * 1.9) > 0.5 ? spot : grey),
    );
  const { thigh, shin, upper, fore } = LEOPARD;
  const leg = {
      top: join([limb(thigh, [[-0.12, 0.07, 0.065], [0.05, 0.108, 0.1], [0.35, 0.1, 0.094], [0.75, 0.076, 0.072], [1, 0.07, 0.068]]), blob(grey, [0, -thigh, 0], [0.073, 0.073, 0.07])]),
      low: limb(shin, [[0, 0.069, 0.066], [0.28, 0.079, 0.071], [0.65, 0.058, 0.055], [1, 0.054, 0.052]]),
      boot: join([blob(dark, [-0.045, -0.055, 0], [0.135, 0.07, 0.078]), blob(dark, [0.01, 0.01, 0], [0.078, 0.075, 0.075])]),
    },
    arm = {
      top: join([limb(upper, [[-0.1, 0.045, 0.045], [0.05, 0.075, 0.07], [0.4, 0.064, 0.06], [1, 0.05, 0.05]]), blob(grey, [0, -upper, 0], [0.052, 0.052, 0.052])]),
      low: limb(fore, [[0, 0.05, 0.05], [0.25, 0.056, 0.054], [1, 0.043, 0.043]]),
      paw: join([blob(pale, [0, -0.045, 0], [0.062, 0.07, 0.068]), blob(pale, [-0.045, -0.03, -0.035], [0.028, 0.034, 0.026])]),
    };
  // The trunk in three, one inside the other, so that it bends without a gap.
  const wide = (y: number) => 0.1 + 0.045 * Math.sin(Math.max(0, Math.min(1, (y + 0.08) / 0.78)) * 3.1),
    deep = (y: number) => {
      const v = Math.max(0, Math.min(1, (y + 0.08) / 0.78));
      return 0.115 + 0.075 * Math.sin(v * v * 3.1);
    };
  const piece = (from: number, to: number, at: number, neck = false) =>
    skin(
      Array.from({ length: 9 }, (_, i) => {
        const u = i / 8,
          y = from + u * (to - from),
          // Rounded where it goes into the next one, or into the neck.
          end = Math.min(1, 0.55 + 3 * Math.min(u, neck ? 1 : 1 - u)) * (neck && u > 0.8 ? 1 - 1.6 * (u - 0.8) : 1);
        return [y - at, 0, 0, wide(y) * end, deep(y) * end] as [number, number, number, number, number];
      }),
      (y, x, z) => fur(y + at, x, z),
    );
  const loin = LEOPARD.loin[1],
    chest = loin + LEOPARD.chest[1];
  const body: Body = {
    board: { shape: join([board(c(p.lens), 1.7, 0.33), blob(c(p.amber), [0, 0.03, 0], [0.11, 0.012, 0.3])]), on: "", at: [0, 0.03, 0] },
    hips: { shape: piece(-0.13, 0.24, 0), on: "", at: [0, 0.78, 0] },
    loin: { shape: piece(0.02, 0.44, loin), on: "", at: [0, 0.78 + loin, 0] },
    chest: { shape: join([piece(0.2, 0.71, chest, true), wool(scarf, [0, 0.67 - chest, 0], 0.105, 0.05)]), on: "", at: [0, 0.78 + chest, 0] },
    head: { shape: join(face), on: "chest", at: [0, 0.7 - chest, 0] },
    shades: { shape: join(glasses), on: "head", at: [0, 0, 0] },
  };
  for (const s of ["A", "B"]) {
    body[`thigh${s}`] = { shape: leg.top, on: "", at: [0, 0.7, 0] };
    body[`shin${s}`] = { shape: leg.low, on: "", at: [0, 0.4, 0] };
    body[`boot${s}`] = { shape: leg.boot, on: "", at: [0, BINDING.high, 0] };
    body[`upper${s}`] = { shape: arm.top, on: "", at: [0, 1.3, 0] };
    body[`fore${s}`] = { shape: arm.low, on: `upper${s}`, at: [0, -upper, 0] };
    body[`paw${s}`] = { shape: arm.paw, on: `fore${s}`, at: [0, -fore, 0] };
  }
  // Links of the tail and of the scarf, each hung from the one before.
  const thick = (u: number) => 0.055 + 0.05 * Math.sin(u * 2.7);
  for (let k = 0; k < TAIL; k++)
    body[`tail${k}`] = {
      shape: skin([[0.03, 0, 0, thick(k / TAIL) * 0.75, thick(k / TAIL) * 0.75], [0, 0, 0, thick(k / TAIL), thick(k / TAIL)], [-0.1, 0, 0, thick((k + 0.5) / TAIL), thick((k + 0.5) / TAIL)], [-0.2, 0, 0, thick((k + 1) / TAIL), thick((k + 1) / TAIL)], [-0.235, 0, 0, thick((k + 1) / TAIL) * 0.6, thick((k + 1) / TAIL) * 0.6]], (y) => (k === TAIL - 1 || y < -0.09 ? spot : grey)),
      on: k ? `tail${k - 1}` : "hips",
      at: k ? [0, -0.2, 0] : [0.09, -0.02, 0],
    };
  for (let k = 0; k < SCARF; k++) {
    const w = 0.07 + 0.01 * k;
    body[`scarf${k}`] = {
      shape: skin([[0.01, 0, 0, 0.024, w], [-0.12, 0, 0, 0.022, w + 0.004], [-0.255, 0, 0, 0.02, w + 0.008]], () => (k === SCARF - 1 ? c(p.gold) : scarf)),
      on: k ? `scarf${k - 1}` : "chest",
      at: k ? [0, -0.25, 0] : [0.08, 0.66 - chest, 0.06],
    };
  }
  return body;
}
const DOWN = new T.Vector3(0, -1, 0);
/** Puts the parts of one with limbs where its joints are. */
function poseBody(parts: Record<string, T.Object3D>, j: Joints) {
  const 
    way = new T.Vector3(),
    turn = new T.Quaternion();
  for (const n of ["hips", "loin", "chest"] as const) {
    parts[n].position.set(...j[n].at);
    parts[n].quaternion.copy(j[n].turn);
  }
  parts.head.quaternion.copy(j.head);
  const hang = (o: T.Object3D, a: V, b: V) => o.quaternion.setFromUnitVectors(DOWN, way.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize());
  ["A", "B"].forEach((s, k) => {
    const leg = j.legs[k],
      arm = j.arms[k];
    parts[`thigh${s}`].position.set(...leg.root);
    hang(parts[`thigh${s}`], leg.root, leg.bend);
    parts[`shin${s}`].position.set(...leg.bend);
    hang(parts[`shin${s}`], leg.bend, leg.end);
    parts[`boot${s}`].position.set(...leg.end);
    parts[`upper${s}`].position.set(...arm.root);
    hang(parts[`upper${s}`], arm.root, arm.bend);
    // The forearm hangs from the upper arm: its turn against that.
    hang(parts[`fore${s}`], arm.bend, arm.end);
    parts[`fore${s}`].quaternion.premultiply(turn.copy(parts[`upper${s}`].quaternion).invert());
  });
}
export function poseLeopard(parts: Record<string, T.Object3D>, pose: BoardPose) {
  poseBody(parts, leopardJoints(pose));
  // Out behind it whichever way the hips lean, curling up toward the tip.
  for (let k = 0; k < TAIL; k++) parts[`tail${k}`].rotation.set(pose.tail(k), 0, k ? 0.04 + 0.06 * k : 1.25 - 0.3 * pose.fold + 0.2 * pose.sit);
  for (let k = 0; k < SCARF; k++) parts[`scarf${k}`].rotation.set((k ? 0.02 : -1.15) - pose.scarf(k), 0, k ? 0 : 0.15 - 0.5 * pose.fold);
}
export function poseRabbit(parts: Record<string, T.Object3D>, pose: RabbitPose) {
  poseBody(parts, boardJoints(RABBIT, pose));
  ["A", "B"].forEach((s, ear) => {
    for (let k = 0; k < 2; k++) parts[`ear${s}${k}`].rotation.set(pose.ears(ear, k), 0, k ? -0.08 : 0.1);
  });
  for (let k = 0; k < 2; k++) parts[`scarf${k}`].rotation.set((k ? 0.1 : -1.05) - pose.scarf(k), 0, k ? 0 : 0.2 - 0.5 * pose.fold);
}
export const SIZE: Record<Who, number> = { rabbit: 1.25, penguin: 1.35, leopard: 1.7 };

/** One animal of its own, to be posed freely. */
export function figure(body: Body, coat: T.Material) {
  const whole = new T.Group(),
    parts: Record<string, T.Object3D> = {};
  whole.rotation.order = "YXZ";
  for (const n in body) parts[n] = new T.Mesh(body[n].shape, coat);
  for (const n in body) {
    (body[n].on ? parts[body[n].on] : whole).add(parts[n]);
    parts[n].position.set(...body[n].at);
  }
  return { whole, parts };
}

/** A kind of animal: many bodies, one mesh a part. */
function troupe(scene: T.Scene, body: Body, many: number, coat: T.Material) {
  const names = Object.keys(body);
  // Parts of one shape, such as both thighs, share a mesh.
  const shapes = [...new Set(names.map((n) => body[n].shape))];
  const place = names.map((n, k) => ({ of: shapes.indexOf(body[n].shape), nth: names.slice(0, k).filter((o) => body[o].shape === body[n].shape).length }));
  const drawn = shapes.map((shape) => {
    const m = new T.InstancedMesh(shape, coat, many * names.filter((n) => body[n].shape === shape).length);
    m.frustumCulled = false;
    m.userData.keep = true;
    scene.add(m);
    return m;
  });
  const all = Array.from({ length: many }, () => {
    const whole = new T.Group();
    whole.rotation.order = "YXZ";
    const parts: Record<string, T.Object3D> = {};
    for (const n of names) parts[n] = new T.Object3D();
    for (const n of names) {
      (body[n].on ? parts[body[n].on] : whole).add(parts[n]);
      parts[n].position.set(...body[n].at);
    }
    return { whole, parts };
  });
  return {
    all,
    /** Writes one after it was posed; hidden: out of sight. */
    draw(i: number, shown: boolean) {
      const { whole, parts } = all[i];
      if (!shown) whole.scale.setScalar(0);
      whole.updateMatrixWorld(true);
      names.forEach((n, k) => {
        const { of, nth } = place[k];
        drawn[of].setMatrixAt(nth * many + i, parts[n].matrixWorld);
        drawn[of].instanceMatrix.needsUpdate = true;
      });
    },
  };
}

type Mood = { time: number; number: number; sit: number; since: number | null; greet: number; calm: boolean };
/** Half a turn about the middle of its body, which lies this high. */
const MIDDLE = 0.24;
function penguinPose(parts: Record<string, T.Object3D>, whole: T.Object3D, b: Boarder, here: Riding, m: Mood) {
  const { time, number, sit, calm } = m,
    { trunk, head, armA, armB } = parts,
    sway = (rate: number, wide: number, late = number) => (calm ? 0 : wide * Math.sin(time * rate + late)),
    // On its feet, until it is run into.
    stands = b.play === "ring" || b.play === "surf" ? 1 - sit : 0,
    flap = (v: number) => {
      armA.rotation.set(0, 0, -v);
      armB.rotation.set(0, 0, v);
    };
  // Run into, all of them spin on their bellies like tops.
  const top = m.since !== null && sit && !calm ? smooth(m.since / 2.4) * 4 * Math.PI : 0;
  trunk.position.set(0, 0, 0);
  trunk.rotation.set(0, top, sway(6.5, 0.1, number * 2));
  head.rotation.set(-0.12, sway(2, 0.3), 0);
  if (stands) {
    if (here.face !== undefined) whole.rotation.y = here.face;
    // Up on its toes at every beat, and from one foot to the other.
    const hop = calm ? 0 : Math.abs(Math.sin(time * 5.5 + (b.play === "ring" ? (b.place ?? 0) * 2 * Math.PI : 0)));
    trunk.position.y = stands * (0.62 + (b.play === "ring" ? 0.16 * hop : 0));
    trunk.rotation.set((stands * Math.PI) / 2, 0, 0);
    trunk.rotateY(sway(5.5, b.play === "ring" ? 0.14 : 0.24));
    head.rotation.set((-stands * Math.PI) / 2, sway(3, 0.35), 0);
    // Flipper in flipper, or out like one who walks a rope.
    if (b.play === "ring") flap(0.1 + 0.25 * hop);
    else {
      armA.rotation.set(0, 0, sway(7, 0.5));
      armB.rotation.set(0, 0, sway(7, 0.5));
    }
  } else if (b.play === "leap" && !sit) {
    // Nose up, over the top and down, or once head over heels.
    const turn = (0.5 - here.air) * 1.1 + (calm ? 0 : (here.flip ?? 0) * 2 * Math.PI);
    trunk.rotation.set(turn, 0, 0);
    trunk.position.set(0, MIDDLE * (1 - Math.cos(turn)), MIDDLE * -Math.sin(turn));
    flap(0.35 + sway(20, 0.7));
  } else if (b.play === "spin") {
    // On its back, flippers wide, round and round; run into, it rolls over.
    const over = Math.PI * (1 - sit);
    trunk.rotation.set(0, calm ? 0 : (here.spin ?? 0) * 2 * Math.PI + top, over);
    trunk.position.y = 0.52 * (1 - sit);
    head.rotation.set(0.25, sway(4, 0.4), 0);
    flap(-0.2 + sway(8, 0.35));
  } else {
    // In a line, flippers up and down one after another; the rest greet.
    flap(b.play === "train" ? 0.35 + sway(7, 0.6, -number * 0.9) + 0.5 * m.greet : 0.25 + 0.9 * m.greet);
    trunk.rotation.x = sway(5, 0.12);
  }
}

// Where the wall is measured for one that comes to its lip (x): nearer to it
// the snow already bends over to the bank.
const STEEP = 15;

// How far back the track of each is drawn, in metres the skier comes.
const TRAIL = 14,
  STEP = 1.6;

export function boarderScenery(scene: T.Scene, r: Descent, boarders: readonly Boarder[], materials: T.Material[]) {
  if (!boarders.length) return () => {};
  const coat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    dusk = new T.MeshBasicMaterial({ color: p.lens, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    line = new T.MeshBasicMaterial({ color: p.zenith, transparent: true, opacity: 0.34, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  // The lanterns light them well over the night round them.
  coat.color.setScalar(2.4);
  materials.push(coat, dusk, line);
  // Each kind in its colours: a few looks, so that no two neighbours match.
  const looks: { who: Who; body: Body }[] = [
    { who: "rabbit", body: rabbit(p.coral, p.white) },
    { who: "rabbit", body: rabbit(p.cerulean, p.gold) },
    { who: "penguin", body: penguin(p.coral) },
    { who: "penguin", body: penguin(p.amber) },
    { who: "leopard", body: leopard() },
  ];
  const seen = new Map<Who, number>();
  const cast = boarders.map((b) => {
    const n = seen.get(b.who) ?? 0;
    seen.set(b.who, n + 1);
    const own = looks.filter((l) => l.who === b.who);
    return { b, look: own[n % own.length], n };
  });
  const troupes = looks.map((look) => {
    const mine = cast.filter((o) => o.look === look);
    return { mine, crew: troupe(scene, look.body, mine.length, coat) };
  });
  const disc = new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2),
    shades = new T.InstancedMesh(disc, dusk, boarders.length);
  shades.frustumCulled = false;
  shades.userData.keep = true;
  scene.add(shades);
  // The tracks: a ribbon behind each, over the snow it has come across.
  const COUNT = Math.round(TRAIL / STEP),
    at = new Float32Array(boarders.length * COUNT * 18),
    ribbon = new T.BufferGeometry();
  ribbon.setAttribute("position", new T.BufferAttribute(at, 3));
  const tracks = new T.Mesh(ribbon, line);
  tracks.frustumCulled = false;
  tracks.userData.keep = true;
  scene.add(tracks);
  const spot = new T.Object3D(),
    n = new T.Vector3(),
    lean = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0);
  const index = new Map(boarders.map((b, i) => [b, i]));

  function trail(b: Boarder, i: number, p: number | null) {
    const from = i * COUNT * 18;
    at.fill(0, from, from + COUNT * 18);
    if (p === null) return;
    const wide = b.who === "penguin" ? 0.3 : 0.16;
    const edge = (q: number) => {
      const o = boarderAt(b, q),
        y = r.ground(o.x, o.z) + 0.05;
      return { ...o, y };
    };
    let last = edge(p);
    for (let k = 0; k < COUNT; k++) {
      const next = edge(p - (k + 1) * STEP);
      if (next.air < 0 && last.air < 0) {
        const dx = last.x - next.x,
          dz = last.z - next.z,
          far = Math.hypot(dx, dz) || 1,
          // Thinner the older it is.
          w = (wide * (1 - k / COUNT)) / far,
          v = (wide * (1 - (k + 1) / COUNT)) / far;
        const a = [last.x - dz * w, last.y, last.z + dx * w],
          c = [last.x + dz * w, last.y, last.z - dx * w],
          d = [next.x - dz * v, next.y, next.z + dx * v],
          e = [next.x + dz * v, next.y, next.z - dx * v];
        at.set([...a, ...c, ...d, ...c, ...e, ...d], from + k * 18);
      }
      last = next;
    }
  }

  return () => {
    const calm = r.options.lowMotion;
    for (const { mine, crew } of troupes)
      mine.forEach(({ b, n: number }, k) => {
        const { whole, parts } = crew.all[k],
          i = index.get(b)!,
          // One on another's belly goes where that one goes.
          p = r.come(b.on ?? b),
          here = boarderAt(b, p),
          near = p !== null && here.z > r.z - 22 && here.z < r.z + 190;
        spot.scale.setScalar(0);
        if (!near) {
          crew.draw(k, false);
          spot.updateMatrix();
          shades.setMatrixAt(i, spot.matrix);
          trail(b, i, null);
          return;
        }
        const ground = r.ground(here.x, here.z),
          y = here.over ? r.ground(0, here.z) + (r.course.pipe?.tall(here.z) ?? 0) + here.up : ground + here.up,
          since = r.since(b.on ?? b) ?? r.sinceJostled(b.on ?? b),
          // Run into, it sits down with a bump, slides on and waves.
          sit = since === null ? 0 : smooth(since / 0.25) * (1 - smooth((since - 2.4) / 0.5)),
          // The skier is close: it holds up a paw.
          greet = Math.max(sit, smooth((r.z + 26 - here.z) / 10) * smooth((here.z - r.z + 4) / 4) * smooth((11 - Math.abs(here.x - r.x)) / 4));
        n.set(0, 1, 0);
        if (!here.over) n.copy(r.surface(b.who === "penguin" || b.mid !== undefined ? here.x : Math.max(-STEEP, Math.min(STEEP, here.x)), here.z).normal as T.Vector3);
        // Over the lip it rights itself, the higher the more.
        if (b.who === "rabbit" && here.up > 0) n.lerp(up, 0.75 * smooth(here.up / 1.1)).normalize();
        // Nose first, down the hill a little more as it turns.
        const yaw = Math.atan2(-here.way * here.pace * 1.6, -(0.35 + (1 - here.pace) * 0.9));
        whole.position.set(here.x, y, here.z);
        whole.scale.setScalar(SIZE[b.who] * (b.chick ? 0.7 : 1));
        whole.rotation.set(0, yaw, 0);
        lean.setFromUnitVectors(up, n);
        whole.quaternion.premultiply(lean);
        const time = calm ? 0 : r.time;
        // Its breast is square to the board: where the skier is from there.
        const back = Math.atan2(here.x - r.x, Math.max(0.5, here.z - r.z));
        const ahead = 0.15 - Math.PI / 2,
          square = back - yaw + Math.PI / 2,
          to = Math.atan2(Math.sin(square), Math.cos(square)),
          // As far round as a neck goes; not at one right behind its back.
          look = ahead + (Math.max(-1.7, Math.min(1.7, to)) - ahead) * greet * (1 - smooth((Math.abs(to) - 1.9) / 1));
        if (b.who === "penguin") {
          penguinPose(parts, whole, b, here, { time, number, sit, since, greet, calm });
        } else if (b.who === "leopard") {
          const free = b.mid !== undefined;
          const pose = leopardRide({
            crossing: free ? undefined : here.over ? 1 + here.air : here.swing,
            carve: free ? (here.x - b.mid!) / b.reach : 0,
            time,
            sit,
            greet: here.over ? 0 : greet,
            look: here.over ? ahead : look,
          });
          if (here.over) {
            // It leaves one wall and comes down on the other square to the
            // snow, and in between turns once round: on over the pipe, and
            // on again to ride back down.
            const wall = (side: number) => new T.Vector3().copy(r.surface(side * STEEP, here.z).normal as T.Vector3),
              off = 1 - smooth(here.air / 0.3),
              on = smooth((here.air - 0.7) / 0.3),
              // The wall ends a little below the lip its flight is over.
              low = (side: number) => r.ground(side * EDGE, here.z) + here.up - y;
            whole.position.y += low(-here.way) * off + low(here.way) * on;
            n.set(0, 1, 0).lerp(wall(-here.way), off).lerp(wall(here.way), on).normalize();
            const heading = (way: number) => Math.atan2(-way * 1.6, -0.35),
              first = heading(-here.way),
              round = Math.atan2(Math.sin(yaw - first), Math.cos(yaw - first)),
              rest = calm ? -round : Math.sign(round) * 2 * Math.PI - round;
            whole.rotation.set(0, first + round * smooth(here.air / 0.45) + rest * smooth((here.air - 0.55) / 0.45), 0);
            whole.quaternion.premultiply(lean.setFromUnitVectors(up, n));
            // Two somersaults about its middle, quickest while it is small.
            if (!calm) {
              const middle = leopardJoints(pose).loin.at[1];
              whole.translateY(middle * SIZE.leopard);
              whole.rotateX(-smooth((here.air - 0.08) / 0.82) * 4 * Math.PI);
              whole.translateY(-middle * SIZE.leopard);
            }
          }
          if (calm) pose.tail = pose.scarf = () => 0;
          poseLeopard(parts, pose);
        } else {
          const free = b.mid !== undefined,
            // How far through its hop over the lip, 0..1.
            hop = free ? 0 : Math.max(0, Math.min(1, ((((here.swing ?? 0) + 0.5) % 1) - 0.5 + RABBIT_HOP) / (2 * RABBIT_HOP)));
          const pose = rabbitRide({
            crossing: free ? undefined : here.swing,
            carve: free ? (here.x - b.mid!) / b.reach : 0,
            time,
            sit,
            greet,
            look,
            star: number % 2 === 1,
            late: number * 1.7,
          });
          // Some spin once round in the air.
          if (!calm && number % 3 === 1 && hop > 0 && hop < 1) whole.rotateY(2 * Math.PI * smooth(hop));
          poseRabbit(parts, pose);
        }
        crew.draw(k, true);
        spot.position.set(here.x, ground + 0.05, here.z);
        spot.quaternion.setFromUnitVectors(up, r.surface(here.x, here.z).normal as T.Vector3);
        spot.scale.setScalar((b.who === "leopard" ? 1.25 : 0.72) * (here.over ? 0.95 : 1 - 0.2 * Math.min(1, here.up)));
        spot.updateMatrix();
        shades.setMatrixAt(i, spot.matrix);
        trail(b, i, p);
      });
    shades.instanceMatrix.needsUpdate = true;
    ribbon.getAttribute("position").needsUpdate = true;
  };
}
