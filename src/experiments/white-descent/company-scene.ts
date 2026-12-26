import * as T from "three";
import { bernardShapes } from "./alps-animals";
import { bearModel } from "./bear-model";
import { blob, join, mix as tint, rod, skin } from "./body-shapes";
import { figure, SIZE as BOARDERS } from "./boarder-model";
import { catchAt, clearOf, leadAt, mateAt, wayAt, type Fisher, type Mate } from "./company";
import { seaEagle } from "./eagle-model";
import type { Descent } from "./engine";
import { bendHare, hareFigures } from "./hare-model";
import { hoofed } from "./hoofed";
import { horseShapes } from "./horse-model";
import { troutShapes } from "./lake-scene";
import { alpine as p } from "./palette";
import { penguin, posePenguin } from "./penguin-model";
import { craneFigure } from "./crane-model";
import { deerShapes } from "./reindeer-model";
import { deerPose, STRIDE } from "./reindeer-pose";
import { sealFigure } from "./seal-model";
import { serowShapes } from "./serow-model";
import { FOX_SCALE, foxFigure, foxShapes, HIP } from "./skater-model";
import { snowmanShapes } from "./snowman-scene";
import { smooth } from "./traps";
import { mooseShapes } from "./moose-model";
import { tanukiShapes } from "./tanuki-model";
import { ballShape } from "./tumble-scene";
import { yakShapes } from "./yak-model";
import { yetiFigure } from "./yeti-model";

// The friends that run ahead of the skier (company.ts), in the bodies of the
// animals the courses know already. All but the reindeer, who wear a collar,
// have a red scarf or cap: whoever wears one is not in the way.
const c = (s: string) => new T.Color(s);
const CLODS = 160;

/** Where one is and what it does, for its body. */
type Now = {
  // Its place in the list, the clock (s), its way so far (m), and how much it
  // is under way: 0 waiting, 1 running.
  i: number;
  time: number;
  ran: number;
  run: number;
  // How much it curves to a side, and how glad it is of a skier close behind.
  lean: number;
  glad: number;
  calm: boolean;
};
type Body = {
  // Placed and turned by the scene: the nose toward -z.
  whole: T.Object3D;
  shade?: T.Object3D;
  // How it turns while it waits: to the skier, or not at all.
  faces: boolean;
  // Snow it throws up.
  kicks: number;
  // How far it has turned round its own middle as it slides (rad).
  spin?: (time: number) => number;
  // Returns how far it is off the snow (m).
  pose: (now: Now) => number;
};

/** A ring of red wool round a neck that leans this far forward, its ends
 *  flying behind. */
function scarfShape(wide: number, thick: number, tilt = 0) {
  const red = c(p.coral),
    ring = new T.TorusGeometry(wide, thick, 7, 16);
  ring.rotateX(Math.PI / 2 - tilt);
  ring.deleteAttribute("uv");
  const n = ring.getAttribute("position").count;
  ring.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: n }, () => [red.r, red.g, red.b]).flat(), 3));
  return join([
    ring,
    rod([wide * 0.5, wide * 0.6, wide * 0.7], [wide * 1.1, wide * 0.8, wide * 3], thick * 0.8, thick * 1.1, red),
    rod([wide * 0.2, wide * 0.6, wide * 0.8], [-wide * 0.3, wide * 1.1, wide * 2.7], thick * 0.8, thick, red),
  ]);
}
/** A box of one colour. */
function box([x, y, z]: number[], [a, b, d]: number[], colour: string) {
  const g = new T.BoxGeometry(a, b, d).translate(x, y, z),
    k = c(colour);
  g.deleteAttribute("uv");
  g.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: 24 }, () => [k.r, k.g, k.b]).flat(), 3));
  return g;
}

export function companyScenery(scene: T.Scene, r: Descent, mates: readonly Mate[], fishers: readonly Fisher[], materials: T.Material[]) {
  const coat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    powder = new T.MeshLambertMaterial({ color: p.white, flatShading: true }),
    dusk = new T.MeshBasicMaterial({
      color: p.ink,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
  materials.push(coat, powder, dusk);
  // Lit by the lanterns of the festival.
  if (r.course.pipe) coat.color.setScalar(2.4);
  const disc = new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  const mesh = (g: T.BufferGeometry, to?: T.Object3D, at: [number, number, number] = [0, 0, 0]) => {
    const m = new T.Mesh(g, coat);
    m.position.set(...at);
    (to ?? scene).add(m);
    return m;
  };
  const shadow = (a: number, b: number) => {
    const m = new T.Mesh(disc, dusk);
    m.scale.set(a, 1, b);
    scene.add(m);
    return m;
  };
  const once = <V,>(make: () => V) => {
    let v: V | undefined;
    return () => (v ??= make());
  };
  const hares = once(() => ({ make: hareFigures(scene, coat, dusk), scarf: scarfShape(0.078, 0.03, 1.1) })),
    bears = once(() => ({ make: bearModel(coat, true), scarf: scarfShape(0.27, 0.085) })),
    foxes = once(() => foxShapes(p.coral)),
    birds = once(() => penguin(p.coral)),
    heads = once(() => scarfShape(0.15, 0.045, 0.7)),
    snowballs = once(ballShape);

  // A fox on its seat, its paws ahead of it.
  const seated = (to: T.Object3D, at: [number, number, number]) => {
    const f = foxFigure(scene, foxes(), coat, dusk);
    scene.remove(f.shade);
    to.add(f.whole);
    f.whole.position.set(...at);
    for (const { thigh, shin, s } of f.legs) {
      thigh.rotation.set(1.35, 0, s * 0.16);
      shin.rotation.x = -0.35;
    }
    return f;
  };

  const make: Record<Mate["kind"], (m: Mate) => Body> = {
    hare() {
      const o = hares().make();
      mesh(hares().scarf, o.trunk, [0, 0.09, -0.385]);
      return {
        whole: o.whole,
        shade: o.shadow,
        faces: true,
        kicks: 1,
        pose({ i, time, ran, run, glad, calm }) {
          const running = run > 0.05,
            // Long bounds, and a leap for joy now and then.
            beat = (ran / 8.5) * 2 * Math.PI,
            high = (0.9 + 0.8 * glad * Math.max(0, Math.sin(ran / 14))) * run;
          bendHare(o, running, calm ? 0 : Math.sin(beat), (k) => (calm ? 0 : 0.12 * Math.max(0, Math.sin(time * 2.3 + i + k * 2) - 0.7)));
          return calm ? 0 : (high * (1 - Math.cos(beat))) / 2;
        },
      };
    },
    cub() {
      const o = bears().make(),
        size = 1.15,
        tie = mesh(bears().scarf, o.group);
      o.group.scale.setScalar(size);
      o.face.scale.setScalar(1.3);
      scene.add(o.group);
      return {
        whole: o.group,
        shade: shadow(0.75, 0.8),
        faces: true,
        kicks: 1.6,
        // Now and then it slides backwards, for a look at who follows.
        spin: (time) => Math.PI * (smooth((time - 2.6) / 0.7) + smooth((time - 5) / 0.7)),
        pose({ i, time, run, lean, glad, calm }) {
          o.slide({ time: calm ? 0 : time + i * 0.7, lean: lean * 1.4, glad: Math.max(glad, 0.35 + 0.65 * Math.sin(time * 0.9 + i * 2)) * run });
          tie.position.copy(o.face.position);
          tie.position.y -= 0.16;
          return calm ? 0 : 0.05 * run * Math.abs(Math.sin(time * 11 + i));
        },
      };
    },
    sled() {
      const whole = new T.Group(),
        wood = p.plank;
      whole.scale.setScalar(1.25);
      scene.add(whole);
      // Slats on two runners that turn up in front.
      mesh(
        join([
          ...[-0.3, -0.1, 0.1, 0.3].map((x) => box([x, 0.27, 0.1], [0.16, 0.05, 2], wood)),
          ...[-0.6, 0.85].map((z) => box([0, 0.22, z], [0.8, 0.05, 0.12], p.rope)),
          ...[-0.36, 0.36].flatMap((x) => [
            rod([x, 0.05, 1.1], [x, 0.05, -0.8], 0.035, 0.035, c(p.coral)),
            rod([x, 0.05, -0.8], [x, 0.42, -1.25], 0.035, 0.03, c(p.coral)),
          ]),
          rod([-0.36, 0.42, -1.25], [0.36, 0.42, -1.25], 0.03, 0.03, c(p.coral)),
        ]),
        whole,
      );
      const riders = [seated(whole, [0, 0.34 - HIP * FOX_SCALE + 0.1, -0.35]), seated(whole, [0, 0.34 - HIP * FOX_SCALE + 0.1, 0.55])];
      return {
        whole,
        shade: shadow(0.7, 1.7),
        faces: false,
        kicks: 1.8,
        pose({ time, run, lean, glad, calm }) {
          riders.forEach((f, k) => {
            const t = calm ? 0 : time * 6 + k;
            f.trunk.rotation.set(0.12 * run, 0, -lean * 0.9 + 0.05 * Math.sin(t) * run);
            f.head.rotation.set(-0.1, (k ? 0.5 : -0.2) * Math.sin(t * 0.17), 0.1 * Math.sin(t * 0.4));
            f.arms.forEach((arm, n) => {
              const s = n ? 1 : -1,
                // The one in front holds on, the one behind throws its paws up.
                up = k ? Math.max(glad, 0.5 + 0.5 * Math.sin(time * 0.8)) * run : 0;
              arm.rotation.set(1.1 + 1.7 * up, 0, s * (0.12 + 0.4 * up + 0.12 * Math.sin(t + n) * up));
            });
            f.brush.rotation.set(-1.45, 0, 0.25 * Math.sin(t * 0.7));
          });
          return 0;
        },
      };
    },
    skater() {
      const f = foxFigure(scene, foxes(), coat, dusk);
      let drop = 0;
      return {
        whole: f.whole,
        shade: f.shade,
        faces: true,
        kicks: 0.4,
        pose({ time, ran, run, glad, calm }) {
          const beat = calm ? 0 : (ran / 9) * Math.PI,
            // Upright for a turn on one skate when somebody comes close.
            bent = run * (1 - 0.75 * glad);
          drop = 0.1 * bent * FOX_SCALE;
          f.trunk.rotation.set(-(0.12 + 0.75 * bent), 0.18 * Math.sin(beat) * bent, 0);
          for (const { thigh, shin, s } of f.legs) {
            const push = Math.max(0, Math.sin(beat) * -s) * run;
            thigh.rotation.set((0.85 - 0.75 * push) * bent, 0, s * (0.06 + 0.75 * push));
            shin.rotation.x = -(1.25 - 0.75 * push) * bent;
          }
          f.arms.forEach((arm, n) => {
            const s = n ? 1 : -1,
              wave = calm || run > 0.4 ? 0 : 0.4 * Math.sin(time * 6);
            arm.rotation.set((0.87 + 0.95 * Math.sin(beat) * s) * bent + (n ? 2.4 + wave : 0.1) * (1 - run), 0, s * (0.12 + 1.2 * glad * run));
          });
          f.head.rotation.set(0.55 * bent, 0, 0);
          f.brush.rotation.set(-0.6 - 0.2 * Math.sin(beat), 0, 0.3 * Math.sin(beat) * run);
          return -drop;
        },
      };
    },
    sleigh,
    serow: () => herd(serowShapes(), 1.35, true),
    moose: () => herd(mooseShapes(), 1.62, false),
    tanuki: () => herd(tanukiShapes(), 0.92, false),
    horse: () => herd(horseShapes(p.bay, p.bayMane), 1.42, false),
    yak: (m) => herd(yakShapes(true), 1.3 * (m.size ?? 1), false),
    bernard: (m) => herd(bernardShapes(), 1.15 * (m.size ?? 1), false),
    seal() {
      const { whole, turned, pose } = sealFigure(coat);
      whole.scale.setScalar(1.3);
      scene.add(whole);
      return {
        whole,
        shade: shadow(0.55, 1.2),
        faces: true,
        kicks: 1.4,
        spin: (time) => 2 * Math.PI * smooth((time - 3.4) / 1.2),
        pose({ i, time, run, lean, glad, calm }) {
          const t = calm ? 0 : time + i * 1.3;
          turned.rotation.z = -lean * 0.9 + 0.08 * Math.sin(t * 4) * run;
          pose(t, { lift: 0.05 + 0.45 * glad, clap: glad * run, wag: run });
          // A small hop now and then.
          return calm ? 0 : 0.5 * run * Math.max(0, Math.sin(t * 2.1)) ** 3;
        },
      };
    },
    yeti() {
      const { whole, turned, pose } = yetiFigure(coat);
      whole.scale.setScalar(1.45);
      scene.add(whole);
      return {
        whole,
        shade: shadow(1, 1.1),
        faces: true,
        kicks: 2,
        // It turns right round for a look at who follows.
        spin: (time) => Math.PI * (smooth((time - 2.2) / 0.7) + smooth((time - 5.2) / 0.7)),
        pose({ time, run, lean, glad, calm }) {
          const t = calm ? 0 : time;
          turned.rotation.z = -lean * 0.8;
          pose(t, { sit: 1, wave: Math.max(glad, 0.55 + 0.45 * Math.sin(t * 0.9)) * run, look: 0.2 * Math.sin(t * 1.3) });
          return calm ? 0 : 0.06 * run * Math.abs(Math.sin(t * 9));
        },
      };
    },
    crane() {
      const { whole, pose } = craneFigure(coat);
      scene.add(whole);
      return { whole, shade: shadow(0.8, 0.7), faces: true, kicks: 0, pose };
    },
    eagle() {
      const { whole, pose } = seaEagle(coat);
      scene.add(whole);
      return { whole, shade: shadow(0.8, 0.6), faces: true, kicks: 0, pose };
    },
    ball(m) {
      const whole = new T.Group(),
        ball = mesh(snowballs(), whole),
        shade = shadow(1, 1),
        long = m.way[m.way.length - 1].z - m.way[0].z;
      scene.add(whole);
      return {
        whole,
        shade,
        faces: false,
        kicks: 3,
        pose({ ran }) {
          // It grows all the way down.
          const size = 0.5 + 1.7 * Math.min(1, ran / long);
          ball.scale.setScalar(size);
          ball.rotation.x = -ran / (size * 1.2);
          shade.scale.set(size, 1, size);
          return size * 0.92;
        },
      };
    },
    penguin() {
      const { whole, parts } = figure(birds(), coat);
      whole.scale.setScalar(BOARDERS.penguin);
      scene.add(whole);
      return {
        whole,
        shade: shadow(0.5, 0.9),
        faces: true,
        kicks: 1.2,
        spin: (time) => 2 * Math.PI * smooth((time - 4) / 1.1),
        pose({ i, time, run, lean, glad, calm }) {
          const t = calm ? 0 : time + i,
            kick = 0.35 * Math.sin(t * 9) * run,
            flap = 0.5 * Math.sin(t * 9) * (0.3 + glad);
          parts.trunk.rotation.z = -lean * 0.8 + 0.1 * Math.sin(t * 5) * run;
          posePenguin(parts, {
            stand: 0,
            arch: 0.12 + 0.05 * Math.sin(t * 6),
            turn: 0.25 * Math.sin(t * 1.7),
            nod: 0,
            tilt: 0,
            wings: [0, 1].map(() => ({ lift: 0.15 + flap, sweep: 0.45 - 0.35 * glad, bend: -flap * 0.5 })) as [{ lift: number; sweep: number; bend: number }, { lift: number; sweep: number; bend: number }],
            feet: [kick, -kick],
          });
          return 0;
        },
      };
    },
  };

  /** One on hooves; its matrix is written by hoofed(). */
  function herd(shape: ReturnType<typeof serowShapes>, scale: number, tie: boolean): Body {
    const { put, hide, done } = hoofed(scene, shape, 1, coat),
      whole = new T.Object3D(),
      scarf = tie ? mesh(heads()) : null;
    if (scarf) scarf.matrixAutoUpdate = false;
    const rest = new T.Matrix4().setPosition(0, 0.12, -0.09);
    return {
      whole,
      shade: shadow(0.45, 1),
      faces: true,
      kicks: 1,
      pose({ ran, run, calm }) {
        if (scarf) scarf.visible = whole.visible;
        if (!whole.visible) hide(0);
        else {
          const neck = put(0, {
            at: whole.position.toArray(),
            pitch: whole.rotation.x,
            yaw: whole.rotation.y,
            scale,
            pose: deerPose(ran / (STRIDE * scale * 1.5), calm ? 0 : run),
            look: 0,
          });
          scarf?.matrix.copy(neck).multiply(rest);
        }
        done();
        return 0;
      },
    };
  }

  // Two reindeer before a red sleigh, and in it a snowman with a sack.
  function sleigh(): Body {
    const whole = new T.Group(),
      red = c(p.coral),
      gold = c(p.amber),
      { put, hide, done } = hoofed(scene, deerShapes(), 2, coat),
      SCALE = 1.35,
      AHEAD = 4.1;
    whole.scale.setScalar(1.3);
    scene.add(whole);
    const side = (x: number) => [
      // The runner, turned up in front, and its struts.
      rod([x, 0.05, 1.3], [x, 0.05, -1.1], 0.04, 0.04, gold),
      rod([x, 0.05, -1.1], [x, 0.3, -1.55], 0.04, 0.035, gold),
      rod([x, 0.3, -1.55], [x, 0.62, -1.5], 0.035, 0.025, gold),
      rod([x, 0.05, -0.7], [x, 0.36, -0.6], 0.03, 0.03, gold),
      rod([x, 0.05, 0.8], [x, 0.36, 0.7], 0.03, 0.03, gold),
      // The board above it, high at the back.
      box([x, 0.62, 0.1], [0.07, 0.5, 1.7], p.coral),
      box([x, 0.95, 0.7], [0.07, 0.4, 0.5], p.coral),
      rod([x, 0.89, -0.75], [x, 0.89, 0.45], 0.035, 0.035, gold),
      rod([x, 1.16, 0.45], [x, 1.16, 0.95], 0.035, 0.035, gold),
    ];
    mesh(
      join([
        box([0, 0.38, 0.1], [1.2, 0.06, 1.8], p.plank),
        box([0, 0.75, 0.97], [1.2, 0.8, 0.07], p.coral),
        box([0, 0.6, -0.78], [1.2, 0.45, 0.07], p.coral),
        ...side(-0.6),
        ...side(0.6),
        // The sack and what looks out of it, seen from behind.
        blob(tint(c(p.antler), c(p.white), 0.15), [0.3, 0.95, 0.5], [0.36, 0.5, 0.36]),
        box([0.18, 1.45, 0.5], [0.26, 0.26, 0.26], p.cerulean),
        box([0.44, 1.42, 0.42], [0.22, 0.22, 0.22], p.amber),
        blob(gold, [0, 0.75, 1.02], [0.16, 0.16, 0.03]),
        blob(red, [0, 0.75, 1.04], [0.08, 0.08, 0.03]),
      ]),
      whole,
    );
    // It sits facing the skier and waves.
    const [low, middle, head] = snowmanShapes(),
      man = new T.Group();
    man.position.set(-0.28, 0.42, -0.05);
    man.scale.setScalar(0.62);
    man.rotation.y = Math.PI;
    whole.add(man);
    mesh(low, man, [0, 0.55, 0]);
    const chest = mesh(middle, man, [0, 1.35, 0]),
      top = mesh(head, man, [0, 1.9, 0]);
    // The shafts and the reins, from the deer to the sleigh.
    const reins = mesh(
      join([-0.62, 0.62].flatMap((x) => [rod([x * 0.75, 0.4, -0.8], [x, 0.95, -AHEAD / 1.3 + 0.2], 0.025, 0.02, c(p.rope)), rod([x * 0.4, 0.95, -0.5], [x, 1.15, -AHEAD / 1.3 - 0.3], 0.014, 0.014, c(p.rope))])),
      whole,
    );
    const nose = mesh(deerShapes().nose);
    nose.matrixAutoUpdate = false;
    return {
      whole,
      shade: shadow(0.95, 1.7),
      faces: false,
      kicks: 2.4,
      pose({ time, ran, run, lean, glad, calm }) {
        nose.visible = whole.visible;
        reins.visible = true;
        for (const k of [0, 1]) {
          if (!whole.visible) {
            hide(k);
            continue;
          }
          const yaw = whole.rotation.y,
            across = (k ? 1 : -1) * 0.8,
            x = whole.position.x - Math.sin(yaw) * AHEAD + Math.cos(yaw) * across,
            z = whole.position.z - Math.cos(yaw) * AHEAD - Math.sin(yaw) * across,
            up = r.ground(x - Math.sin(yaw), z - Math.cos(yaw)) - r.ground(x + Math.sin(yaw), z + Math.cos(yaw));
          const neck = put(k, {
            at: [x, r.ground(x, z), z],
            pitch: Math.atan(up / 2),
            yaw,
            scale: SCALE,
            pose: deerPose(ran / (STRIDE * SCALE * 1.5) + 0.12 * k, calm ? 0 : run),
            look: 0.15 * Math.sin(time + k * 2),
          });
          if (!k) nose.matrix.copy(neck);
        }
        done();
        const t = calm ? 0 : time * 5;
        chest.rotation.z = 0.16 * Math.sin(t) * (0.4 + glad);
        top.rotation.set(0, 0.25 * Math.sin(t * 0.3), 0.12 * Math.sin(t + 0.5) - lean * 0.4);
        return 0;
      },
    };
  }

  const crowd = mates.map((m) => ({ m, body: make[m.kind](m), z: m.way[0].z, x: m.way[0].x, lead: m.lead, ran: 0, run: 0, glad: 0, yaw: 0, burst: -1 }));
  const clods = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), powder, CLODS);
  clods.frustumCulled = false;
  scene.add(clods);
  const o = new T.Object3D(),
    turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  let used = 0;
  const clod = (x: number, y: number, z: number, size: number, k: number) => {
    if (used >= CLODS || size < 0.02) return;
    o.position.set(x, y, z);
    o.rotation.set(k, k * 2, 0);
    o.scale.setScalar(size);
    o.updateMatrix();
    clods.setMatrixAt(used++, o.matrix);
  };
  const fish = fishing();
  let clock = -1;
  return () => {
    const calm = r.options.lowMotion,
      dt = r.time - clock,
      // After a retry or a jump in a replay they are where they belong.
      fresh = clock < 0 || dt < 0 || dt > 0.4,
      soft = (rate: number) => (fresh ? 1 : 1 - Math.exp(-Math.max(0, dt) * rate));
    clock = r.time;
    used = 0;
    const done = r.phase === "finished";
    crowd.forEach((s, i) => {
      const { m, body } = s,
        { whole, shade } = body,
        last = m.way[m.way.length - 1].z;
      s.lead += (leadAt(m, r.z, (done && r.exitSpeed) || r.speed) - s.lead) * soft(2.5);
      const z = mateAt(m, r.z, s.lead),
        // How far the skier has come since a ball was at its end.
        over = m.kind === "ball" ? r.z + s.lead - last - 6 : -1,
        seen = z > r.z - 22 && z < r.z + 150 && over < 0;
      whole.visible = seen;
      if (shade) shade.visible = seen;
      if (m.kind === "ball" && over >= 0 && over < 34 && !calm) burst(wayAt(m, last - 4), last - 4, over / 24);
      const now: Now = { i, time: r.time, ran: z - m.way[0].z, run: 0, lean: 0, glad: 0, calm };
      if (!seen) {
        s.z = z;
        body.pose(now);
        return;
      }
      const moved = Math.abs(z - s.z);
      s.z = z;
      // As much under way as it moves; it stops when the skier does.
      s.run += ((dt > 0 && !fresh && !done ? Math.min(1, moved / dt / 6) : 0) - s.run) * soft(6);
      const goal = clearOf(wayAt(m, z), z, r);
      s.x += (goal - s.x) * soft(4);
      const x = s.x,
        dx = (wayAt(m, z + 2) - wayAt(m, z - 2)) / 4,
        bend = (wayAt(m, z + 4) - 2 * wayAt(m, z) + wayAt(m, z - 4)) / 16;
      s.glad += ((Math.abs(x - r.x) < 5 && z - r.z < 24 ? 1 : 0) - s.glad) * soft(2.5);
      // Down its way; as it waits it looks up at the skier.
      const down = Math.atan2(-dx, -1),
        back = body.faces ? turned(Math.atan2(x - r.x, z - r.z) - down) : 0;
      const about = calm ? 0 : (body.spin?.((r.time + i * 2.3) % 7) ?? 0) * smooth(s.run * 2 - 1),
        yaw = down + back * (1 - smooth(s.run * 2)),
        ahead = { x: -Math.sin(yaw), z: -Math.cos(yaw) },
        climb = (r.ground(x + ahead.x, z + ahead.z) - r.ground(x - ahead.x, z - ahead.z)) / 2,
        tip = (r.ground(x - ahead.z, z + ahead.x) - r.ground(x + ahead.z, z - ahead.x)) / 2,
        y = r.ground(x, z);
      whole.rotation.order = "YXZ";
      whole.position.set(x, y, z);
      whole.rotation.set(Math.atan(climb), yaw, Math.atan(tip));
      if (about) whole.rotateY(about);
      now.run = s.run;
      now.lean = Math.max(-0.4, Math.min(0.4, bend * 22)) * s.run;
      now.glad = s.glad;
      const up = body.pose(now);
      whole.position.y = y + up;
      if (shade) {
        shade.position.set(x, y + 0.06, z);
        shade.rotation.order = "YXZ";
        shade.rotation.set(Math.atan(climb), yaw, Math.atan(tip));
      }
      if (calm || s.run < 0.1) return;
      // Snow thrown up behind it.
      const n = Math.round(9 * Math.min(2, body.kicks));
      for (let k = 0; k < n; k++) {
        const u = (((r.time * 1.7 + k * 0.381) % 1) + 1) % 1,
          off = Math.sin(k * 2.4) * (0.35 + 0.35 * body.kicks),
          far = 0.6 + (2.4 + body.kicks) * u;
        clod(
          x - ahead.x * far - ahead.z * off,
          y + 0.1 + (1.4 + body.kicks) * 1.3 * u * (1 - u),
          z - ahead.z * far + ahead.x * off,
          (0.07 + 0.035 * body.kicks + 0.03 * (k % 3)) * (1 - 0.7 * u) * s.run,
          k,
        );
      }
    });
    fish();
    clods.count = used;
    clods.instanceMatrix.needsUpdate = true;
  };

  /** A ball at the end of its way flies to pieces. */
  function burst(x: number, z: number, t: number) {
    const y = r.ground(x, z);
    for (let k = 0; k < 46; k++) {
      const a = k * 2.4,
        out = 3 + (k % 7);
      clod(x + Math.cos(a) * out * t, y + Math.max(0, 1 + (4 + ((k * 5) % 8)) * t - 4.9 * t * t), z + (3 + Math.sin(a) * out) * t, (0.3 + 0.13 * (k % 5)) * (1 - t / 1.42), k);
    }
  }

  // The foxes that fish: on a crate by a round hole, a rod in their paws.
  function fishing() {
    if (!fishers.length) return () => {};
    const water = new T.MeshBasicMaterial({ color: p.zenith, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      line = new T.LineBasicMaterial({ color: p.dark }),
      scale = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    materials.push(water, line, scale);
    const trout = troutShapes(),
      crate = join([box([0, 0.3, 0], [0.7, 0.5, 0.6], p.plank), box([0, 0.57, 0], [0.8, 0.08, 0.7], p.rope)]),
      pole = skin([[0, 0, 0, 0.03, 0.03], [2.3, 0, 0, 0.012, 0.012]], () => c(p.antler));
    pole.rotateX(-Math.PI / 2);
    const all = fishers.map((f, i) => {
      const side = Math.sign(r.course.routes!.safe[0].x - f.x) || 1,
        place = new T.Group(),
        y = r.ground(f.x, f.z);
      place.position.set(f.x, y, f.z);
      // Side-on to the skier, a little up the hill: its face can be seen.
      place.rotation.y = -side * 1.0;
      place.scale.setScalar(1.2);
      scene.add(place);
      mesh(crate, place);
      const fox = seated(place, [0, 0.62 - HIP * FOX_SCALE + 0.12, 0]),
        rodAt = new T.Group();
      rodAt.position.set(0, 1.05, -0.5);
      place.add(rodAt);
      mesh(pole, rodAt);
      const hole = new T.Mesh(disc, water);
      const far = -2.6;
      hole.position.set(0, 0.05, far);
      hole.scale.setScalar(0.62);
      place.add(hole);
      // The heap of ice cut out of it.
      const rim = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), powder, 9);
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * 2 * Math.PI;
        o.position.set(0.78 * Math.cos(a), 0.04, far + 0.78 * Math.sin(a));
        o.rotation.set(k, k * 2, 0);
        o.scale.setScalar(0.14 + 0.05 * (k % 3));
        o.updateMatrix();
        rim.setMatrixAt(k, o.matrix);
      }
      place.add(rim);
      const body = new T.Group();
      body.add(new T.Mesh(trout.body, scale), new T.Mesh(trout.fins, scale));
      const tail = new T.Mesh(trout.tail, scale);
      tail.position.z = -0.6;
      body.add(tail);
      body.rotation.order = "YXZ";
      place.add(body);
      const thread = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]), line);
      thread.frustumCulled = false;
      place.add(thread);
      return { f, i, place, fox, rodAt, body, tail, thread, far };
    });
    return () => {
      const calm = r.options.lowMotion;
      for (const { f, i, place, fox, rodAt, body, tail, thread, far } of all) {
        place.visible = f.z > r.z - 20 && f.z < r.z + 170;
        if (!place.visible) continue;
        const got = catchAt(f, r.z),
          t = calm ? 0 : r.time + i,
          tug = smooth(got / 0.25) * (1 - smooth((got - 0.35) / 0.15)),
          out = smooth((got - 0.35) / 0.4),
          lift = 0.12 + 0.1 * tug * Math.sin(t * 24) + 0.62 * out;
        rodAt.rotation.x = lift;
        // The tip of the rod, and what hangs from it.
        const y = rodAt.position.y + 2.3 * Math.sin(lift),
          z = rodAt.position.z - 2.3 * Math.cos(lift),
          swingBy = out * 0.22 * Math.sin(t * 5),
          low = 0.05 * (1 - out) + (y - 0.75) * out,
          fz = far * (1 - out) + z * out;
        const at = thread.geometry.getAttribute("position") as T.BufferAttribute;
        at.setXYZ(0, 0, y, z);
        at.setXYZ(1, swingBy, low, fz);
        at.needsUpdate = true;
        body.visible = out > 0.02;
        body.position.set(swingBy * 1.4, low - 0.55, fz);
        // Head up on the hook, wriggling.
        body.rotation.set(-Math.PI / 2, 0.8 * Math.sin(t * 3), 0);
        tail.rotation.y = 0.7 * Math.sin(t * 16);
        fox.trunk.rotation.x = -0.12 * (1 - out) + 0.2 * out + 0.05 * tug * Math.sin(t * 20);
        fox.head.rotation.set(-0.15 * (1 - out) + 0.15 * out, 0.25 * Math.sin(t * 0.8) * (1 - got), 0.12 * Math.sin(t * 6) * out);
        fox.arms.forEach((arm, k) => arm.rotation.set(1.2 + lift * 0.9, 0, (k ? -1 : 1) * 0.2));
        fox.brush.rotation.set(-1.4, 0, (0.15 + 0.4 * out) * Math.sin(t * (2 + 8 * out)));
      }
    };
  }
}
