import * as T from "three";
import { figure, leopard, poseLeopard, poseRabbit, rabbit, SIZE } from "./boarder-model";
import type { Descent } from "./engine";
import type { Who } from "./festival";
import type { BoardPose } from "./board-pose";
import { BINDING, leopardRide } from "./leopard-pose";
import { penguin, posePenguin, STANDS, type Wing } from "./penguin-model";
import { RABBIT_BINDING, rabbitRide, type RabbitPose } from "./rabbit-pose";
import { alpine as p } from "./palette";
import type { V } from "./bear-pose";
import { smooth } from "./traps";

// After the finish of AURORA PIPE: the skier runs out onto the level, and the
// animals come to share the joy. A hare claps both hands with the skier, a
// penguin slides past and sticks in a heap of snow, the leopard lowers its
// sunglasses and bumps fists, then all stand together under the northern
// lights. Whoever was run into makes up. With gold there are fireworks, and
// the skier gets the sunglasses. The result can be used all the while.
export type Party = {
  // Everyone is there after a run of any kind; gold brings the fireworks.
  gold: () => boolean;
  // The fireworks were sent away.
  hushed: () => boolean;
  onBurst: () => void;
};
/** Seconds after the finish: when the fireworks start, and how long they last. */
export const SHOW = { from: 8.4, long: 15 };
/** Metres past the finish where they meet. */
const MEET = 26;
const BACK = 8.6;
const ramp = (t: number, a: number, b: number) => smooth((t - a) / (b - a));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
/** Up and down again between a and b. */
const arc = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a)));

export type Skier = {
  group: T.Object3D;
  head: T.Object3D;
  poles: T.Object3D[];
  skis: T.Object3D[];
  cheer: (rise: number, fist?: number) => void;
};

export function partyScene(scene: T.Scene, r: Descent, skier: Skier, shadow: T.Object3D, party: Party, materials: T.Material[]) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const coat = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })),
    snow = own(new T.MeshLambertMaterial({ color: p.white, flatShading: true })),
    dusk = own(new T.MeshBasicMaterial({ color: p.lens, transparent: true, opacity: 0.4, depthWrite: false })),
    wood = own(new T.MeshLambertMaterial({ color: p.dark }));
  coat.color.setScalar(2.4);
  const stage = new T.Group();
  stage.visible = false;
  scene.add(stage);
  const cast = {
    hare: figure(rabbit(p.coral, p.white), coat),
    hare2: figure(rabbit(p.cerulean, p.gold), coat),
    diver: figure(penguin(p.coral), coat),
    bird: figure(penguin(p.amber), coat),
    chick: figure(penguin(p.coral), coat),
    champion: figure(leopard(), coat),
  };
  type Name = keyof typeof cast;
  const names = Object.keys(cast) as Name[];
  const who: Record<Name, Who> = { hare: "rabbit", hare2: "rabbit", diver: "penguin", bird: "penguin", chick: "penguin", champion: "leopard" };
  const size = (n: Name) => SIZE[who[n]] * (n === "chick" ? 0.62 : who[n] === "penguin" ? 0.84 : 1);
  const disc = new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  const shades = {} as Record<Name, T.Mesh>;
  for (const n of names) {
    stage.add(cast[n].whole);
    shades[n] = new T.Mesh(disc, dusk);
    stage.add(shades[n]);
  }
  // The heap the penguin ends in, and the poles, planted beside the skier.
  const lump = new T.IcosahedronGeometry(1, 2),
    heap = new T.Mesh(lump, snow),
    hat = new T.Mesh(lump, snow),
    box = new T.BoxGeometry(1, 1, 1);
  stage.add(heap, hat);
  const planted = [-1, 1].map((s) => {
    const o = new T.Mesh(box, wood);
    o.scale.set(0.035, 1.25, 0.035);
    o.rotation.z = s * 0.12;
    stage.add(o);
    return o;
  });
  // The sunglasses on their way to the skier.
  const gift = new T.Mesh((cast.champion.parts.shades as T.Mesh).geometry, coat);
  stage.add(gift);

  // Snow thrown up, sparks of a clap, and the fireworks: soft points.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const round = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  round.addColorStop(0, "#fff");
  round.addColorStop(0.35, "rgba(255,255,255,.8)");
  round.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = round;
  ctx.fillRect(0, 0, 64, 64);
  const dot = new T.CanvasTexture(canvas);
  const points = (many: number, wide: number) => {
    const g = new T.BufferGeometry(),
      m = own(new T.PointsMaterial({ map: dot, size: wide, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })),
      at = new T.BufferAttribute(new Float32Array(many * 3), 3),
      tint = new T.BufferAttribute(new Float32Array(many * 3), 3);
    g.setAttribute("position", at);
    g.setAttribute("color", tint);
    m.addEventListener("dispose", () => g.dispose());
    const o = new T.Points(g, m);
    o.frustumCulled = false;
    stage.add(o);
    return { o, at, tint };
  };
  const SPARKS = 26,
    sparks = points(SPARKS * 2, 0.16),
    EACH = 90,
    LIVE = 5,
    bursts = points(EACH * LIVE, 1.5);
  sparks.o.material.addEventListener("dispose", () => dot.dispose());
  const paints = [p.coral, p.gold, p.blossom, p.haze, p.white, p.lantern].map((c) => new T.Color(c)),
    // Deeper, as they shine over the lights of the sky.
    fires = [p.coral, p.amber, p.blossom, p.zenith, p.gold].map((c) => new T.Color(c)).map((c) => c.setRGB(c.r ** 1.5, c.g ** 1.5, c.b ** 1.5));
  // A heart for whoever makes up.
  const heartCanvas = document.createElement("canvas");
  heartCanvas.width = heartCanvas.height = 64;
  const pen = heartCanvas.getContext("2d")!;
  pen.fillStyle = p.blossom;
  pen.beginPath();
  pen.moveTo(32, 56);
  pen.bezierCurveTo(-6, 30, 8, 2, 32, 18);
  pen.bezierCurveTo(56, 2, 70, 30, 32, 56);
  pen.fill();
  const heartMap = new T.CanvasTexture(heartCanvas),
    heartMat = own(new T.SpriteMaterial({ map: heartMap, transparent: true, depthWrite: false, fog: false }));
  heartMat.addEventListener("dispose", () => heartMap.dispose());
  const heart = new T.Sprite(heartMat);
  stage.add(heart);

  const noise = (i: number, k: number) => {
    const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  let clock = -1,
    seen = -1,
    // Which kinds were run into on this run.
    sorry = new Set<Who>();
  const spot = new T.Vector3(),
    turn = new T.Quaternion(),
    scale = new T.Vector3(),
    to = new T.Matrix4();

  function end(camera: T.PerspectiveCamera) {
    if (clock < 0) return;
    clock = seen = -1;
    stage.visible = false;
    for (const o of skier.poles) o.visible = true;
    camera.clearViewOffset();
  }
  /** dt seconds on; false while there is no party. */
  function frame(dt: number, camera: T.PerspectiveCamera) {
    if (r.phase !== "finished") {
      end(camera);
      return false;
    }
    const low = r.options.lowMotion;
    if (clock < 0) {
      clock = 0;
      sorry = new Set((r.course.comers ?? []).flatMap((o) => (o.kind === "boarder" && r.touched.has(o) ? [o.who] : [])));
      stage.visible = true;
      for (const o of skier.poles) o.visible = false;
    }
    clock += Math.min(dt, 0.1);
    // Without motion they already stand there.
    const t = low ? 60 : clock,
      beat = low ? 0 : clock,
      z0 = r.length + MEET,
      floor = (x: number, z: number) => r.ground(x, z0 + z);
    const together = ramp(t, 7.2, 8);

    // The skier: runs out, turns round to those who come, and is glad.
    const run = 1 - (1 - Math.min(1, t / 1.3)) ** 2,
      sx = lerp(r.x * 0.25 + 2.2, 0, smooth(run)),
      sz = lerp(-15, 0, run),
      clap = Math.min(1, 1.8 * arc(t, 2, 3.4)),
      bump = arc(t, 5.7, 7),
      joy = arc(beat % 1.8, 0, 0.55) * together * 0.16;
    const g = skier.group;
    g.position.set(sx, floor(sx, sz) + 0.05 + 0.35 * arc(t, 1.1, 1.7) + 0.12 * clap + joy, z0 + sz);
    g.rotation.set(0, Math.PI * ramp(t, 1.1, 1.7) - 0.75 * clap + 0.35 * bump, 0, "YXZ");
    for (const s of skier.skis) s.rotation.set(0, 0, 0);
    skier.cheer(Math.max(0.85 * ramp(t, 1.5, 2) * (1 - 0.35 * clap) * (1 - ramp(t, 3.3, 3.8)), 0.45 * arc(t, 4, 5.4), (0.86 + 0.14 * Math.sin(beat * 5)) * together), bump);
    shadow.position.set(sx, floor(sx, sz) + 0.045, z0 + sz);
    shadow.rotation.set(0.05, 0, 0);
    shadow.visible = true;
    planted.forEach((o, i) => {
      const x = i ? 0.52 : -0.62;
      o.position.set(x, floor(x, 0.75) + 0.5, z0 + 0.75);
      o.visible = t > 1.4;
    });

    const put = (n: Name, x: number, z: number, up: number, yaw: number, shown = true) => {
      const { whole } = cast[n],
        y = floor(x, z);
      whole.visible = shades[n].visible = shown;
      whole.position.set(x, y + up, z0 + z);
      whole.rotation.set(0, yaw, 0);
      whole.scale.setScalar(size(n));
      shades[n].position.set(x, y + 0.03, z0 + z);
      shades[n].scale.setScalar((n === "champion" ? 0.95 : n === "chick" ? 0.4 : 0.6) * Math.max(0.5, 1 - up * 0.3));
      return cast[n].parts;
    };
    // One on two legs: seen from the camera as it looks to -z at yaw -90°.
    const OUT = -Math.PI / 2;
    const mixed = (a: V, b: V, k: number): V => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
    // Whoever was run into comes closer and nods: all is well again.
    const made = arc(t, 8.2, 10.4),
      one = sorry.has("rabbit") ? "hare" : sorry.has("penguin") ? "bird" : sorry.has("leopard") ? "champion" : null;
    // The hare with the ribbon: rides in, leaps, claps with both paws.
    const hares = (n: "hare" | "hare2", from: [number, number], home: [number, number], a: number, late: number) => {
      const u = ramp(t, a, a + 1.1),
        there = ramp(t, a + 0.9, a + 1.2),
        clapping = n === "hare" ? clap : 0,
        hop = n === "hare" ? 0.72 * arc(t, 2.3, 3.1) : 0,
        bob = together * 0.22 * arc((beat + late) % 0.9, 0, 0.5),
        // Towards the skier while they clap.
        face = n === "hare" ? lerp(0, OUT, ramp(t, 3.3, 3.8)) : OUT;
      const parts = put(n, lerp(from[0], home[0], u) - 0.2 * clapping, lerp(from[1], home[1], u), hop + bob, lerp(-0.9, face, there), t > a);
      parts.board.visible = there < 1;
      const step = (beat + late) % 0.9,
        wave = Math.sin(beat * 10 + late),
        first = n === "hare" ? 1 : 0,
        // It crouches before every leap, tucks its legs up, and gives after.
        crouch = Math.max(first * arc(t, 2.02, 2.42), 0.8 * first * arc(t, 3, 3.35), together * 0.7 * Math.max(arc(step, 0.62, 0.95), arc(step - 0.9, -0.28, 0.05), arc(step, 0.42, 0.72))),
        tuck = Math.max(first * arc(t, 2.4, 3.05), 0.8 * together * arc(step, 0.05, 0.45)),
        ride = rabbitRide({ carve: Math.sin(t * 3.4 + late), time: beat, sit: 0, greet: 0, look: 0.15 - Math.PI / 2, late });
      const hand = (s: number): V => {
        const rest = mixed([-0.1, -0.15, s * 0.19], [-0.02, 0.32, s * (0.34 + 0.05 * wave * s)], together);
        return mixed(rest, [-0.27, 0.29, s * 0.14], clapping);
      };
      const pose: RabbitPose = {
        ...ride,
        knee: lerp(ride.knee, 0.5 + 1.35 * crouch + 0.9 * tuck, there),
        fold: lerp(ride.fold, 0.02 + 0.5 * crouch + 0.012 * Math.sin(beat * 2.1 + late), there),
        side: lerp(ride.side, 0.05 * Math.sin(beat * 1.3 + late) + 0.4 * made * (one === n ? 1 : 0), there),
        twist: lerp(ride.twist, 0.1 * Math.sin(beat * 1.1 + late), there),
        shift: lerp(ride.shift, 0.015 * Math.sin(beat * 1.3 + late), there),
        feet: { wide: lerp(RABBIT_BINDING.wide, 0.13, there), high: lerp(RABBIT_BINDING.high, 0.095, there) },
        hands: [mixed(ride.hands[0], hand(-1), there), mixed(ride.hands[1], hand(1), there)],
        look: lerp(ride.look, 0, there),
        nod: 0,
        tilt: 0.13 * Math.sin(beat * 2.2 + late),
        // Apart, each to its own side; up as it comes down, back as it leaps.
        ears: (ear, k) => lerp(ride.ears(ear, k), (ear ? 1 : -1) * (k ? 0.1 + 0.35 * crouch : 0.12 + 0.3 * tuck) + (k ? 0.1 : 0.05) * wave, there),
        scarf: (k) => ride.scarf(k) * lerp(1, 0.4, there) - (k ? 0 : 0.6 * there),
      };
      poseRabbit(parts, pose);
    };
    hares("hare", [6, -12], [0.92, -0.2], 1.1, 0);
    hares("hare2", [7, -12], [1.5, 1.15], 5.6, 0.35);

    // Penguins: on the belly, or up on their feet (up 0..1).
    const waddle = (n: "diver" | "bird" | "chick", up: number, dive = 0) => {
      const parts = cast[n].parts,
        late = n === "bird" ? 0.5 : n === "chick" ? 1.1 : 0,
        rock = Math.sin(beat * 5.5 + late * 3);
      parts.trunk.rotation.set((up * Math.PI) / 2 - (dive * Math.PI) / 2, 0, 0);
      parts.trunk.rotateY(0.12 * rock * up);
      parts.trunk.position.set(0, up * STANDS, 0);
      // Flippers down its sides, then up with joy; stuck, they beat the air.
      const beats = Math.sin(beat * 11 + late),
        fuss = dive * Math.sin(beat * 24),
        kick = dive ? Math.sin(beat * 17) : 0;
      posePenguin(parts, {
        stand: up,
        arch: 0.1 * (1 - up) + 0.04 * up * Math.sin(beat * 1.9 + late),
        raise: 0.55 * (1 - dive),
        // A penguin looks with one eye, then with the other.
        turn: 0.62 * Math.tanh(2.5 * Math.sin(beat * 1.5 + late * 2 + 0.6)) * up,
        nod: 0.1 * up * Math.sin(beat * 1.3 + late) - (dive * Math.PI) / 2,
        tilt: -0.1 * rock * up,
        wings: [-1, 1].map((s) => ({
          lift: lerp(0.15, 0, up) + 0.6 * fuss,
          sweep: lerp(0.5, lerp(1.2 + 0.08 * s * rock, -0.25 + 0.3 * beats, together), up),
          bend: up * (0.12 - 0.25 * together * Math.cos(beat * 11 + late)) - 0.3 * fuss,
        })) as [Wing, Wing],
        feet: up ? [Math.max(0, rock) * up, Math.max(0, -rock) * up] : [0.7 * kick, -0.7 * kick],
      });
      return parts;
    };
    {
      // It means to stop, and does not: head first into the heap.
      const pile = [1.42, -1.1] as const,
        slide = Math.min(1, Math.max(0, (t - 3.5) / 1)),
        stuck = ramp(t, 4.35, 4.6) * (1 - ramp(t, 6.3, 6.6)),
        out = ramp(t, 6.3, 6.75);
      const x = lerp(-5.5, pile[0], slide),
        z = lerp(-4.2, pile[1], slide);
      const kick = stuck * Math.sin(beat * 17);
      put("diver", x, z - 0.55 * out, 0.5 * arc(t, 4.15, 4.6) + 0.85 * stuck + 0.55 * arc(t, 6.3, 6.9), lerp(Math.atan2(-(pile[0] + 5.5), -(pile[1] + 4.2)), 0, ramp(t, 6.3, 6.7)), t > 3.5);
      const parts = waddle("diver", out, stuck);
      parts.trunk.rotation.z += 0.16 * kick;
      heap.visible = true;
      heap.position.set(pile[0], floor(pile[0], pile[1]) + 0.02, z0 + pile[1]);
      const jolt = 0.12 * arc(t, 4.4, 4.8) + 0.04 * kick;
      heap.scale.set(0.62 + jolt, 0.42 - jolt * 0.5, 0.55 + jolt);
      // Some of it stays on its cap.
      hat.visible = out > 0.5;
      cast.diver.whole.updateMatrixWorld(true);
      parts.head.getWorldPosition(spot);
      hat.position.set(spot.x + 0.03, spot.y + 0.31, spot.z + 0.03);
      hat.scale.set(0.15, 0.08, 0.15);
    }
    {
      const u = ramp(t, 5.9, 7);
      put("bird", lerp(-7, -0.6, u), lerp(-9, -1.35, u), 0.1 * together * arc((beat + 0.4) % 1, 0, 0.5), lerp(-2.2, 0, ramp(t, 6.8, 7.2)), t > 5.9);
      waddle("bird", ramp(t, 6.8, 7.2));
      const v = ramp(t, 6.2, 7.3);
      put("chick", lerp(-8, -1.38, v), lerp(-9, -1.55, v), 0.2 * together * arc((beat + 0.1) % 0.7, 0, 0.4), lerp(-2.2, 0, ramp(t, 7.1, 7.5)), t > 6.2);
      waddle("chick", ramp(t, 7.1, 7.5));
    }

    // The champion: rides in last, lowers the sunglasses, holds out a fist.
    const gold = party.gold(),
      given = gold ? ramp(t, 7.2, 8.2) : 0;
    {
      const u = ramp(t, 4.4, 5.4),
        there = ramp(t, 5.2, 5.5);
      const parts = put("champion", lerp(-8, -1.32, u), lerp(-10, 0.1, u), 0, lerp(-2.4, lerp(-Math.PI, OUT, ramp(t, 7, 7.5)), there), t > 4.4);
      parts.board.visible = there < 1;
      const peek = ramp(t, 5.4, 5.7) * (1 - ramp(t, 6.9, 7.3));
      parts.shades.position.set(-0.03 * peek, -0.055 * peek, 0);
      parts.shades.visible = given === 0;
      const ride = leopardRide({ carve: Math.sin(t * 3.2), time: beat, sit: 0, greet: 0, look: 0.15 - Math.PI / 2 });
      // It stands easy, its weight from one foot to the other, and breathes.
      const ease = Math.sin(beat * 0.9),
        draw = arc(t, 5.45, 6.1) * (1 - bump),
        still: V = [-0.1, -0.24, -0.27];
      let front = mixed(still, [0.12, 0.02, -0.34], draw);
      // The arm that is nearer to the camera reaches out in front.
      front = mixed(front, [-0.56, 0.12, -0.24], Math.min(1, bump * 1.25));
      front = mixed(front, [-0.1, 0.74, -0.3 + 0.07 * Math.sin(beat * 3)], together);
      const pose: BoardPose = {
        ...ride,
        knee: lerp(ride.knee, 0.32 + 0.5 * bump + 0.05 * ease, there),
        fold: lerp(ride.fold, 0.03 + 0.2 * bump + 0.015 * Math.sin(beat * 1.7), there),
        side: lerp(ride.side, 0.05 * ease, there),
        twist: lerp(ride.twist, 0.3 * bump - 0.35 * draw + 0.05 * ease, there),
        shift: lerp(ride.shift, 0.035 * ease, there),
        feet: { wide: lerp(BINDING.wide, 0.17, there), high: lerp(BINDING.high, 0.125, there) },
        hands: [
          mixed(ride.hands[0], front, there),
          // At the sunglasses as it lowers them, then on its hip.
          mixed(ride.hands[1], mixed(mixed([-0.08, -0.24, 0.28], [-0.27, 0.47, 0.13], peek), [-0.05, -0.17, 0.25], together), there),
        ],
        look: lerp(ride.look, 0, there),
        nod: 0.12 * peek,
      };
      pose.tail = (k) => (low ? 0 : 0.13 * Math.sin(beat * 2 - k * 0.7));
      pose.scarf = (k) => (low ? 0 : 0.09 * Math.sin(beat * 2.4 - k * 0.9)) - (k ? 0 : 0.65);
      poseLeopard(parts, pose);
    }
    // From its face to the skier's.
    gift.visible = given > 0;
    if (given > 0) {
      cast.champion.whole.updateMatrixWorld(true);
      g.updateMatrixWorld(true);
      const from = cast.champion.parts.head.matrixWorld;
      const S = SIZE.leopard * 1.06;
      to.compose(spot.set(0, 0.17 - 0.19 * S, 0.31 - 0.155 * S), turn.setFromEuler(new T.Euler(0, Math.PI / 2, 0)), scale.setScalar(S)).premultiply(skier.head.matrixWorld);
      const a = new T.Vector3(),
        q = new T.Quaternion(),
        s = new T.Vector3();
      from.decompose(a, q, s);
      to.decompose(spot, turn, scale);
      gift.position.lerpVectors(a, spot, given).y += 0.5 * Math.sin(Math.PI * given);
      gift.quaternion.slerpQuaternions(q, turn, given);
      gift.scale.lerpVectors(s, scale, given);
    }

    heart.visible = one !== null && made > 0 && !low;
    if (one) {
      const o = cast[one].whole;
      o.position.x += -Math.sign(o.position.x) * 0.16 * made;
      o.rotation.x = 0;
      heart.position.set(o.position.x * 0.62, o.position.y + 1.75 + 0.5 * ramp(t, 8.2, 10.4), o.position.z - 0.35);
      heart.scale.setScalar(0.42 * Math.min(1, made * 2.5));
    }

    // A clap throws sparks; so do two fists.
    const spray = (from: number, start: number, x: number, y: number, z: number, wide: number) => {
      const age = t - start;
      for (let i = 0; i < SPARKS; i++) {
        const k = from + i,
          a = noise(i, 1) * Math.PI * 2,
          fast = wide * (0.5 + noise(i, 2)),
          on = age > 0 && age < 0.7 ? 1 - age / 0.7 : 0;
        sparks.at.setXYZ(k, x + Math.cos(a) * fast * age, y + Math.sin(a) * fast * age - 1.6 * age * age, z - 0.2 + (noise(i, 3) - 0.5) * age);
        const c = paints[i % paints.length];
        sparks.tint.setXYZ(k, c.r * on, c.g * on, c.b * on);
      }
    };
    const y0 = floor(0, 0);
    spray(0, 2.68, 0.42, y0 + 1.8, z0 - 0.35, 2);
    spray(SPARKS, 6.35, -0.85, y0 + 1.4, z0 - 0.2, 1.5);
    sparks.at.needsUpdate = sparks.tint.needsUpdate = true;

    // Fireworks over the ridge.
    const show = gold && !low && !party.hushed() ? t - SHOW.from : -1,
      every = 0.62,
      number = show < 0 || show > SHOW.long ? -1 : Math.floor(show / every);
    if (number > seen) {
      seen = number;
      party.onBurst();
    }
    bursts.o.visible = show >= 0 && show < SHOW.long + 3;
    if (bursts.o.visible)
      for (let k = 0; k < LIVE; k++) {
        // The k-th last one to go up that is still in its place in the ring.
        const latest = Math.floor(show / every),
          n = latest - ((((latest - k) % LIVE) + LIVE) % LIVE),
          age = show - n * every,
          on = n >= 0 && n * every <= SHOW.long && age < 2.6 ? (1 - age / 2.6) ** 1.4 : 0,
          spread = camera.aspect < 0.84 ? 13 : 34,
          x = (noise(n, 4) - 0.5) * 2 * spread,
          y = 17 + noise(n, 5) * 13,
          far = 62 + noise(n, 6) * 16,
          full = 5.5 + 3.5 * noise(n, 7),
          open = 1 - Math.exp(-3.2 * age),
          tint = fires[Math.floor(noise(n, 8) * fires.length)],
          other = fires[Math.floor(noise(n, 9) * fires.length)];
        for (let i = 0; i < EACH; i++) {
          const v = 1 - (2 * (i + 0.5)) / EACH,
            a = i * 2.39996,
            h = Math.sqrt(1 - v * v),
            j = k * EACH + i,
            c = i % 3 ? tint : other,
            wink = on * (age > 1.2 ? 0.5 + 0.5 * Math.sin(age * 30 + i * 7) : 1);
          bursts.at.setXYZ(j, x + full * open * h * Math.cos(a), y0 + y + full * open * v - 0.9 * age * age, z0 + far + full * open * h * Math.sin(a));
          bursts.tint.setXYZ(j, c.r * wink, c.g * wink, c.b * wink);
        }
      }
    bursts.at.needsUpdate = bursts.tint.needsUpdate = true;

    // The camera waits for them, low over the snow, so that the sky is wide.
    const tall = camera.aspect < 0.84,
      near = lerp(1.1, 1, ramp(t, 5.5, 8.5)),
      back = (tall ? BACK : 7.6) * near,
      drift = low ? 0 : 0.25 * Math.sin(clock * 0.3);
    camera.fov = tall ? 58 : 42;
    camera.updateProjectionMatrix();
    camera.position.set(drift, floor(0, -back) + 1.25, z0 - back);
    camera.lookAt(0, floor(0, 0) + (tall ? 0.55 : 1.75), z0);
    // The result covers the left when the phone lies on its side. The picture is
    // mirrored (+x is on the right looking down the hill), and so is its offset.
    if (tall) camera.clearViewOffset();
    else camera.setViewOffset(camera.aspect, 1, 0.2 * camera.aspect, 0, camera.aspect, 1);
    return true;
  }
  return frame;
}
