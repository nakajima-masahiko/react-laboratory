import * as T from "three";
import type { V } from "./bear-pose";
import { blob, bone, join, mix, rod, skin } from "./body-shapes";
import type { Descent } from "./engine";
import { boarderAt, type Boarder, type Riding, type Who } from "./festival";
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
  const ear = skin(
    [
      [0, 0, 0, 0.03, 0.045],
      [0.14, 0, 0, 0.036, 0.075],
      [0.34, 0, 0, 0.034, 0.078],
      [0.5, 0, 0, 0.026, 0.055],
      [0.58, 0, 0, 0.008, 0.012],
    ],
    (y, x, side) => (y > 0.5 ? dark : x < -0.35 && Math.abs(side) < 0.72 ? mix(white, blush, 0.6) : fur),
  );
  return {
    board: { shape: join([board(blush, 1.36, 0.3), blob(dark, [0, 0.07, 0.25], [0.12, 0.07, 0.07]), blob(dark, [0, 0.07, -0.25], [0.12, 0.07, 0.07])]), on: "", at: [0, 0.03, 0] },
    legs: { shape: join([rod([0, 0, -0.08], [0, -0.3, -0.25], 0.1, 0.075, shade), rod([0, 0, 0.08], [0, -0.3, 0.25], 0.1, 0.075, shade)]), on: "", at: [0, 0.42, 0] },
    trunk: {
      shape: join([
        skin(
          [
            [-0.06, 0, 0, 0.12, 0.14],
            [0.02, 0, 0, 0.175, 0.2],
            [0.16, 0, 0, 0.16, 0.18],
            [0.32, 0, 0, 0.115, 0.13],
            [0.38, 0, 0, 0.07, 0.08],
          ],
          (y) => (y < 0.03 ? white : coat),
        ),
        wool(warm, [0, 0.36, 0], 0.12, 0.065),
        rod([0.02, 0.35, 0.1], [0.06, 0.2, 0.38], 0.05, 0.065, warm),
        blob(white, [0.06, 0.18, 0.42], [0.06, 0.06, 0.06]),
        blob(white, [0.19, 0.02, 0], [0.09, 0.09, 0.09]),
      ]),
      on: "",
      at: [0, 0.44, 0],
    },
    head: { shape: join([...face, ...bow]), on: "trunk", at: [0, 0.38, 0] },
    earA: { shape: ear, on: "head", at: [0.02, 0.37, -0.1] },
    earB: { shape: ear, on: "head", at: [0.02, 0.37, 0.1] },
    armA: { shape: join([bone(0.3, [[0, 0.06, 0.06], [1, 0.045, 0.045]], () => coat), blob(white, [0, -0.33, 0], [0.06, 0.06, 0.06])]), on: "trunk", at: [0, 0.27, -0.12] },
    armB: { shape: join([bone(0.3, [[0, 0.06, 0.06], [1, 0.045, 0.045]], () => coat), blob(white, [0, -0.33, 0], [0.06, 0.06, 0.06])]), on: "trunk", at: [0, 0.27, 0.12] },
  };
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
  const limb = (long: number, wide: number) =>
    bone(long, [[0, wide * 1.2, wide * 1.2], [0.25, wide * 1.1, wide * 1.1], [0.5, wide * 0.9, wide * 0.9], [0.75, wide * 0.85, wide * 0.85], [1, wide * 0.9, wide * 0.9]], (v) =>
      Math.abs(((v * 4) % 1) - 0.5) < 0.2 ? spot : grey,
    );
  const arm = join([limb(0.52, 0.055), blob(pale, [0, -0.57, 0], [0.065, 0.075, 0.07])]);
  const tail = skin(
    Array.from({ length: 12 }, (_, i) => {
      const u = i / 11;
      return [-u * 1.15, 0, 0.16 * Math.sin(u * 2.6), 0.055 + 0.05 * Math.sin(u * 2.7), 0.055 + 0.05 * Math.sin(u * 2.7)] as [number, number, number, number, number];
    }),
    (y) => (y < -1 || Math.floor(-y * 9) % 2 ? spot : grey),
  );
  const leg = (s: number) => {
    const g = limb(0.7, 0.085);
    g.rotateX(s * 0.36);
    return g;
  };
  return {
    board: { shape: join([board(c(p.lens), 1.7, 0.33), blob(c(p.amber), [0, 0.03, 0], [0.11, 0.012, 0.3]), blob(dark, [0, 0.09, 0.3], [0.14, 0.08, 0.08]), blob(dark, [0, 0.09, -0.3], [0.14, 0.08, 0.08])]), on: "", at: [0, 0.03, 0] },
    legs: { shape: join([leg(-1), leg(1)]), on: "", at: [0, 0.76, 0] },
    trunk: {
      shape: join([
        skin(
          Array.from({ length: 13 }, (_, i) => {
            const v = i / 12;
            return [-0.08 + v * 0.78, 0, 0, 0.1 + 0.045 * Math.sin(v * 3.1) - (v > 0.9 ? 0.05 : 0), 0.115 + 0.075 * Math.sin(v * v * 3.1) - (v > 0.9 ? 0.05 : 0)] as [number, number, number, number, number];
          }),
          fur,
        ),
        wool(scarf, [0, 0.66, 0], 0.105, 0.05),
      ]),
      on: "",
      at: [0, 0.78, 0],
    },
    head: { shape: join(face), on: "trunk", at: [0, 0.7, 0] },
    shades: { shape: join(glasses), on: "head", at: [0, 0, 0] },
    scarf: { shape: skin([[0, 0, 0, 0.03, 0.07], [-0.4, 0, 0.03, 0.022, 0.085], [-0.95, 0, -0.03, 0.02, 0.1], [-1, 0, -0.03, 0.01, 0.09]], (y) => (y < -0.8 ? c(p.gold) : scarf)), on: "trunk", at: [0.08, 0.66, 0.06] },
    armA: { shape: arm, on: "trunk", at: [0, 0.56, -0.17] },
    armB: { shape: arm, on: "trunk", at: [0, 0.56, 0.17] },
    tail: { shape: tail, on: "trunk", at: [0.12, 0, 0.05] },
  };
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
  const drawn = names.map((n) => {
    const m = new T.InstancedMesh(body[n].shape, coat, many);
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
        drawn[k].setMatrixAt(i, parts[n].matrixWorld);
        drawn[k].instanceMatrix.needsUpdate = true;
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
          since = r.since(b.on ?? b),
          // Run into, it sits down with a bump, slides on and waves.
          sit = since === null ? 0 : smooth(since / 0.25) * (1 - smooth((since - 2.4) / 0.5)),
          // The skier is close: it holds up a paw.
          greet = sit || (here.z > r.z - 3 && here.z < r.z + 26 && Math.abs(here.x - r.x) < 9 ? smooth((26 - (here.z - r.z)) / 10) : 0);
        n.set(0, 1, 0);
        if (here.air < 0 || b.who === "penguin") n.copy(r.surface(here.x, here.z).normal as T.Vector3);
        // Nose first, down the hill a little more as it turns.
        const yaw = Math.atan2(-here.way * here.pace * 1.6, -(0.35 + (1 - here.pace) * 0.9));
        whole.position.set(here.x, y, here.z);
        whole.scale.setScalar(SIZE[b.who] * (b.chick ? 0.7 : 1));
        whole.rotation.set(0, yaw, 0);
        lean.setFromUnitVectors(up, n);
        whole.quaternion.premultiply(lean);
        const time = calm ? 0 : r.time;
        if (b.who === "penguin") {
          penguinPose(parts, whole, b, here, { time, number, sit, since, greet, calm });
        } else {
          const tall = b.who === "leopard",
            air = here.over ? here.air : here.air >= 0 ? 0.5 : -1,
            bend = air >= 0 ? 0.35 : 0.12 + 0.18 * (1 - here.pace),
            wave = calm ? 0 : Math.sin(time * 11 + number);
          const hip = tall ? 0.76 : 0.42,
            low = hip * (1 - bend * 0.55) * (1 - sit) + 0.2 * sit;
          parts.legs.position.y = low;
          parts.legs.scale.y = low / hip;
          parts.trunk.position.y = low + 0.02;
          parts.trunk.position.x = 0.12 * bend + 0.25 * sit;
          parts.trunk.rotation.set(0, 0, 0.3 * bend + 0.5 * bend * (tall ? 1 : 0.4) - 0.35 * sit);
          // The breast is square to the board: look where it goes, or, with
          // the skier near, back up the hill at the skier.
          const back = Math.atan2(here.x - r.x, Math.max(0.5, here.z - r.z)),
            ahead = Math.PI / 2 - 0.15,
            turn = yaw + Math.PI / 2,
            to = Math.atan2(Math.sin(back - turn + Math.PI), Math.cos(back - turn + Math.PI));
          parts.head.rotation.set(0, -ahead + (Math.max(-1.7, Math.min(1.7, to)) + ahead) * greet, -parts.trunk.rotation.z * 0.8);
          const out = air >= 0 ? 1.9 : 1.15;
          parts.armA.rotation.set(out + greet * (1.5 + 0.35 * wave), 0, -0.25);
          parts.armB.rotation.set(-out - sit * 1.2, 0, -0.25);
          if (tall) {
            // Two somersaults on its way over, and a twist.
            if (here.over && !calm) {
              const u = smooth(here.air);
              whole.translateY(0.95);
              whole.rotateX(-u * 4 * Math.PI);
              whole.translateY(-0.95);
              parts.armB.rotation.x = -0.5;
            }
            const fly = calm ? 0.8 : 1.05 + 0.18 * Math.sin(time * 9);
            parts.scarf.rotation.set(-fly, 0, 0);
            parts.tail.rotation.set(-0.9 + 0.25 * Math.sin(time * 3), 0, 0.5);
          } else {
            const flop = air >= 0 ? 0.15 : 0.5 + 0.12 * wave;
            parts.earA.rotation.set(flop, 0, 0.1);
            parts.earB.rotation.set(flop + 0.12, 0, 0.1);
          }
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
