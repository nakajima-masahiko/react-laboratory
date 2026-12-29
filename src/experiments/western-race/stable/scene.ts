/** 厩舎の画面。指の動きを馬に伝え、気持ちを姿に映す */
import * as THREE from 'three';
import { carry, headOf, poseHorse } from '../motion/horse';
import { advance, settled, standing } from '../motion/gait';
import { clamp, mix, smooth } from '../motion/vec';
import type { Vec3 } from '../motion/vec';
import type { Horse } from '../race/horses';
import { COATS, FINE, HorseModel, RED_MESA, noise, onHead } from '../render/horse-model';
import type { Detail } from '../render/horse-model';
import { Viewport, pause } from '../render/viewport';
import { HAZE } from '../render/desert';
import { Barn, SUN, dot, surroundings } from './barn';
import { bearing } from './condition';
import type { Shape } from './condition';
import { Eyes } from './eyes';
import { Hide } from './hide';
import type { Hit } from './hide';
import { call, feel, lookOf, meet, signOf } from './mind';
import type { Look, Mind, Sign, Tool, Touch } from './mind';
import type { StableSound } from './sound';
import { readCare, saveCare } from './store';
import { Yard } from './yard';
import { onFace, zoneOf } from './zones';

export type Spot = 'body' | 'face';
/** 画面の状態。UI が書き、描画側が毎コマ読む */
export interface StableView {
  horse: Horse; tool: Tool; spot: Spot;
  yaw: number; pitch: number; zoom: number;
  /** 増えるたびに、馬を呼ぶ */
  calls: number;
  /** 手入れ中は手に応え、見守る間は体調だけを姿に出す */
  mode: 'care' | 'watch';
  shape: Shape;
  /** 外の牧場を歩く速さ（毎秒 m）。0 なら馬房にいる */
  outing: number;
  /** 上下の札に隠れる割合 */
  coverTop: number; coverBottom: number;
  /** 右わきの札に隠れる割合 */
  coverSide: number;
}
export interface Report { sign: Sign; shine: number; sides: [left: number, right: number]; found: boolean; fps: number }

/** 近くで眺める馬。毛を細く、多くする */
const GROOMED: Detail = { ...FINE, cell: 0.0105, mane: 200, lock: 15, tail: 84, wide: 0.72 };
/** 1 回なでる間の、画面の上での細かさ（px） */
const STEP = 26;
const RADIUS: Record<Tool, number> = { brush: 0.105, hand: 0.075 };

function brushModel(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), new THREE.MeshStandardMaterial({ color: '#a57a4c', roughness: 0.42 }));
  wood.scale.set(0.086, 0.037, 0.016);
  wood.position.z = 0.034;
  const hairs = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.94, 1, 28), new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 1 }));
  hairs.rotation.x = Math.PI / 2;
  hairs.scale.set(0.079, 0.026, 0.032);
  hairs.position.z = 0.014;
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.0035, 5, 22, Math.PI), new THREE.MeshStandardMaterial({ color: '#5a3018', roughness: 0.6 }));
  strap.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  strap.position.z = 0.032;
  strap.scale.z = 5;
  g.add(wood, hairs, strap);
  g.traverse((o) => { o.castShadow = true; });
  g.scale.setScalar(1.2);
  g.visible = false;
  return g;
}

/** ブラシから舞い上がるほこり */
class Puffs {
  readonly points: THREE.Points;
  private readonly speed: Float32Array;
  private readonly life: Float32Array;
  private next = 0;
  private readonly count: number;
  constructor(count = 90) {
    this.count = count;
    this.speed = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ map: dot(), size: 0.075, vertexColors: true, transparent: true, depthWrite: false, fog: false }));
    this.points.frustumCulled = false;
  }
  puff(at: THREE.Vector3, face: THREE.Vector3): void {
    const i = this.next++ % this.count;
    const [a, b, c] = [noise(this.next), noise(this.next + 0.5), noise(this.next + 0.25)];
    this.points.geometry.attributes.position.setXYZ(i, at.x + (a - 0.5) * 0.1, at.y + (b - 0.5) * 0.07, at.z + (c - 0.5) * 0.1);
    this.speed.set([face.x * 0.2 + (a - 0.5) * 0.2, 0.05 + 0.12 * b, face.z * 0.2 + (c - 0.5) * 0.2], i * 3);
    this.life[i] = 1;
  }
  update(dt: number): void {
    const { position: p, color: k } = this.points.geometry.attributes;
    for (let i = 0; i < this.count; i++) {
      this.life[i] = Math.max(0, this.life[i] - dt * 0.8);
      const s = 1 - dt * 1.4;
      for (const n of [0, 1, 2]) this.speed[i * 3 + n] *= s;
      p.setXYZ(i, p.getX(i) + this.speed[i * 3] * dt, p.getY(i) + this.speed[i * 3 + 1] * dt, p.getZ(i) + this.speed[i * 3 + 2] * dt);
      k.setXYZW(i, 0.86, 0.66, 0.42, 0.34 * this.life[i] ** 2);
    }
    p.needsUpdate = true;
    k.needsUpdate = true;
  }
}

export function mountStable(
  host: HTMLElement, view: StableView, sound: StableSound,
  on: { ready: () => void; tell: (r: Report) => void; error: (message: string) => void },
): { dispose: () => void } {
  const stage = new Viewport(host, '夕方の厩舎に立つ馬。指でさわると反応する', on.error);
  const { renderer, scene, camera, sun } = stage;
  const dim = new THREE.Color('#24150e');
  const haze = new THREE.Color(HAZE);
  scene.background = dim;
  const fog = new THREE.Fog(dim, 8, 20);
  scene.fog = fog;
  // 扉から低く差しこむ夕日。右ななめ前から毛並みをなでる
  sun.position.copy(SUN).multiplyScalar(9);
  sun.color.set('#ffc98c');
  sun.intensity = 3.1;
  Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.2, bottom: -1.9, near: 1, far: 16 });
  scene.traverse((o) => {
    if (o instanceof THREE.HemisphereLight) { o.color.set('#a9aec6'); o.groundColor.set('#7d5c42'); o.intensity = 0.8; }
    // 日の当たらない側も、窓からの照り返しで見えるようにする
    if (o instanceof THREE.DirectionalLight && o !== sun) o.intensity = 1.5;
  });
  const env = surroundings(renderer);
  scene.environment = env;
  scene.environmentIntensity = 0.75;

  const fingers = new Map<number, { x: number; y: number }>();
  /** 馬に触れている指 */
  let stroke: { id: number; done: { x: number; y: number }; last: THREE.Vector3 | null } | null = null;
  /** 描画の用意ができた後に入る */
  let probe: ((x: number, y: number) => Hit | null) | null = null;
  const caster = new THREE.Raycaster();

  const spread = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const zoom = (k: number) => { view.zoom = clamp(view.zoom * k, 0.45, 1.5); };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const spot = { x: e.clientX, y: e.clientY };
    fingers.set(e.pointerId, spot);
    host.setPointerCapture(e.pointerId);
    // 2 本目の指が付いたら、なでるのをやめて寄り引きにする
    stroke = view.mode === 'care' && fingers.size === 1 && probe?.(spot.x, spot.y) ? { id: e.pointerId, done: spot, last: null } : null;
  };
  const move = (e: PointerEvent) => {
    const old = fingers.get(e.pointerId);
    if (!old) return;
    const before = spread();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size > 1) { if (before > 0) zoom(before / Math.max(1, spread())); return; }
    if (stroke) return;
    view.yaw -= (e.clientX - old.x) * 0.0075;
    view.pitch = clamp(view.pitch + (e.clientY - old.y) * 0.004, -0.06, 0.75);
  };
  const up = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (stroke?.id === e.pointerId) { stroke = null; keep(); }
  };
  const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); };
  const listen: [string, (e: never) => void][] = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['wheel', wheel]];
  listen.forEach(([name, f]) => host.addEventListener(name, f as EventListener, { passive: false }));

  /** 今の具合を残す。馬の用意ができるまでは何もしない */
  let keep = () => {};

  const build = async () => {
    const barn = new Barn();
    scene.add(barn.group);
    await pause();
    if (stage.gone) return;
    const horse = new HorseModel(RED_MESA, GROOMED);
    await pause();
    if (stage.gone) return;
    const hide = new Hide(horse);
    const eyes = new Eyes(horse);
    const body = new THREE.Group();
    const brush = brushModel();
    const puffs = new Puffs();
    body.add(horse.armature.group);
    scene.add(body, brush, puffs.points);

    let shown = view.horse;
    let mind: Mind = meet(0, false);
    let touch: Touch | null = null;
    let sides: [number, number] = [0, 0];
    let calls = view.calls;
    const shine = () => (sides[0] + sides[1]) / 2;
    keep = () => {
      sides = hide.shine();
      saveCare(shown.id, { shine: shine(), trust: mind.trust, found: mind.found });
    };
    const enter = (h: Horse) => {
      shown = h;
      const care = readCare(h.id);
      const coat = COATS[h.id];
      horse.fit(coat, h.silk);
      hide.dress(coat.girth ?? 1, care.shine);
      eyes.tint(coat.body, coat.dark);
      sides = hide.shine();
      mind = meet(care.trust, care.found);
      touch = null;
      stroke = null;
    };
    enter(shown);

    // --- 外の牧場。初めて出るときに作る ---
    let yard: Yard | null = null;
    let run = standing();
    let outing = 0;
    let stepped = 0;
    let shape: Shape | null = null;
    /** 馬房と牧場を入れ替える */
    const move = (speed: number) => {
      const out = speed > 0;
      if (out && !yard) { yard = new Yard(); scene.add(yard.group); }
      // 出てきたときには、もうその歩きになっている
      if (out) run = { ...settled(speed), prints: [] };
      stepped = run.t;
      outing = speed;
      barn.group.visible = !out;
      if (yard) yard.group.visible = out;
      scene.background = out ? haze : dim;
      fog.color.copy(out ? haze : dim);
      if (out) [fog.near, fog.far] = [40, 950];
      eye.set(0, 1.3, -1.4);
    };

    const rest = standing();
    const cam = { yaw: view.yaw, pitch: view.pitch, zoom: view.zoom, face: view.spot === 'face' ? 1 : 0 };
    const eye = new THREE.Vector3(0, 1.3, -1.4);
    const look = { ...lookOf(mind, 0, false) };
    const place = (dt: number, head: Vec3) => {
      const k = 1 - Math.exp(-dt * 6);
      cam.yaw += (view.yaw - cam.yaw) * k;
      cam.pitch += (view.pitch - cam.pitch) * k;
      cam.zoom += (view.zoom - cam.zoom) * k;
      cam.face += ((view.spot === 'face' ? 1 : 0) - cam.face) * (1 - Math.exp(-dt * 3.2));
      eye.lerp(new THREE.Vector3(...head), 1 - Math.exp(-dt * 2.5));
      const [w, h] = [host.clientWidth, host.clientHeight];
      const free = 1 - view.coverTop - view.coverBottom;
      const t = Math.tan((camera.fov * Math.PI) / 360);
      const fit = (across: number, tall: number) => Math.max(tall / (2 * t * free), across / (2 * t * camera.aspect * (1 - view.coverSide)));
      const near = smooth(0, 1, cam.face);
      // 外では、伸びた脚と揺れる尾まで入れる
      const wide = outing > 0 ? 2.5 : 1.75;
      const d = mix(fit(1.5 + wide * Math.abs(Math.sin(cam.yaw)), 2.35), fit(0.8, 0.86), near) * cam.zoom;
      const c = new THREE.Vector3(0, 1.02, 0.12 - 0.3 * Math.abs(Math.sin(cam.yaw))).lerp(eye, near);
      camera.position.set(c.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * d, Math.max(0.2, c.y + Math.sin(cam.pitch) * d), c.z - Math.cos(cam.yaw) * Math.cos(cam.pitch) * d);
      camera.setViewOffset(w, h, (view.coverSide * w) / 2, ((view.coverBottom - view.coverTop) * h) / 2, w, h);
      camera.updateProjectionMatrix();
      camera.lookAt(c);
      camera.updateMatrixWorld();
      if (outing === 0) [fog.near, fog.far] = [d + 3.5, d + 13];
    };
    const pointer = new THREE.Vector2();
    probe = (x, y) => {
      const r = host.getBoundingClientRect();
      caster.setFromCamera(pointer.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
      caster.ray.origin.sub(body.position);
      const hit = hide.touch(caster.ray);
      hit?.at.add(body.position);
      return hit;
    };

    /** 指の通った所を順に調べ、毛並みを整える */
    const work = (dt: number): Touch | null => {
      const now = stroke && fingers.get(stroke.id);
      if (!stroke || !now || !probe) return null;
      const { tool } = view;
      const { done } = stroke;
      const far = Math.hypot(now.x - done.x, now.y - done.y);
      const n = Math.min(5, Math.max(1, Math.ceil(far / STEP)));
      let hit: Hit | null = null;
      let gone = 0;
      for (let i = 1; i <= n; i++) {
        const h = probe(mix(done.x, now.x, i / n), mix(done.y, now.y, i / n));
        if (!h) continue;
        const step = stroke.last ? Math.min(0.3, stroke.last.distanceTo(h.at)) : 0;
        gone += step;
        stroke.last = h.at;
        hide.stroke(h.bind, RADIUS[tool], clamp(step * (tool === 'brush' ? 4.2 : 1.1), 0, 0.3));
        hit = h;
      }
      stroke.done = now;
      if (!hit) { brush.visible = false; return null; }
      brush.visible = tool === 'brush';
      if (brush.visible) {
        // 毛の面に沿わせ、柄を画面の横に向ける
        const z = hit.face;
        const x = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        x.addScaledVector(z, -x.dot(z)).normalize();
        const m = new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z);
        const q = new THREE.Quaternion().setFromRotationMatrix(m);
        if (touch) brush.quaternion.slerp(q, 1 - Math.exp(-dt * 14)); else brush.quaternion.copy(q);
        brush.position.copy(hit.at).addScaledVector(z, 0.004);
        const dusty = 1 - shine();
        if (gone > 0.012 && noise(performance.now()) < 0.25 + 0.6 * dusty) puffs.puff(hit.at, z);
      }
      return { tool, zone: zoneOf(hit.bind, onHead(hit.bind)), speed: gone / Math.max(dt, 1 / 120), side: hit.bind[0] < 0 ? -1 : 1 };
    };

    place(1, [0, 1.3, -1.4]);
    renderer.compile(scene, camera);
    on.ready();
    let told = 0;
    let measured = 0;
    let snorted = 0;
    stage.start((real, now) => {
      const dt = Math.min(real, 0.05);
      if (view.horse !== shown) { keep(); enter(view.horse); }
      if (view.outing !== outing) move(view.outing);
      if (view.shape !== shape) { shape = view.shape; hide.condition(shape); }
      const watching = view.mode === 'watch';
      if (watching) stroke = null;
      if (view.calls !== calls) {
        calls = view.calls;
        mind = call(mind);
        if (mind.trust > 0.12 && mind.irk < 0.4) sound.nicker(0.45 + 0.4 * mind.trust, shown.marks[0]);
      }
      touch = work(dt);
      if (!touch) brush.visible = false;
      const before = mind;
      mind = feel(mind, shown, touch, dt);
      sound.rub(touch ? touch.tool : null, touch ? mind.pace : 0);
      // うっとりしたとき、いやがったときは、鼻を鳴らす
      if (mind.t - snorted > 7 && ((mind.bliss > 0.6 && before.bliss <= 0.6) || (mind.irk > 0.5 && before.irk <= 0.5))) { snorted = mind.t; sound.snort(mind.irk > 0.5 ? 0.7 : 0.4); }

      // --- 姿 ---
      const from = Math.atan2(camera.position.x - eye.x, -(camera.position.z + 0.75));
      const want = watching ? bearing(view.shape, mind.t) : lookOf(mind, from, view.spot === 'face');
      const ease = (rate: number) => 1 - Math.exp(-rate * dt);
      // 顔をさわられている間は、手から逃げないように頭をほとんど動かさない
      const still = touch !== null && onFace(touch.zone) && mind.irk < 0.3;
      const [slow, quick] = [ease(still ? 0.25 : 2.4), ease(11)];
      look.rise += (want.rise - look.rise) * slow;
      look.nose += (want.nose - look.nose) * slow;
      look.yaw += (want.yaw - look.yaw) * slow;
      look.tilt += (want.tilt - look.tilt) * slow;
      look.lean += (want.lean - look.lean) * slow;
      look.swish += (want.swish - look.swish) * slow;
      const ear = (i: 0 | 1) => ({ back: mix(look.ears[i].back, want.ears[i].back, quick), out: mix(look.ears[i].out, want.ears[i].out, quick), turn: mix(look.ears[i].turn, want.ears[i].turn, quick) });
      look.ears = [ear(0), ear(1)];
      look.upper = want.upper;
      look.lower += (want.lower - look.lower) * slow;
      look.lid = want.lid;
      // 蹄はそのままで、体だけを寄せる
      let state = { ...rest, t: mind.t, x: 0.006 * Math.sin(mind.t * 0.31), y: look.lean, lean: look.lean * 0.5 };
      let held: Look = look;
      if (outing > 0) {
        run = advance(run, dt, outing);
        state = run;
        // 首は、歩く拍で上下しながら、体調の分だけ高さが変わる
        const [now, still] = [headOf(run), headOf(rest, true)];
        held = { ...look, rise: look.rise + now.rise - still.rise, nose: look.nose + now.nose - still.nose };
        for (const p of run.prints) if (p.t > stepped) sound.hoof(p.v);
        stepped = run.t;
      }
      const pose = carry(poseHorse(state), held);
      if (outing > 0) body.position.set(0, 0, 0); else body.position.set(state.y, 0, -state.x);
      horse.ruffle = 0.5 * (1 - smooth(0.3, 0.85, shine()));
      horse.swish = look.swish;
      horse.update(pose, state);
      eyes.close(look.lid);
      hide.inhale = 0.0055 * Math.sin(mind.t * 1.5) * (1 + 0.5 * mind.irk);
      hide.moved();
      puffs.update(dt);
      const h = pose.head;
      place(real, [h.o[0] - h.y[0] * 0.24 + body.position.x, h.o[1] - h.y[1] * 0.24, h.o[2] - h.y[2] * 0.24]);
      if (outing > 0) yard?.update(run, camera.position); else barn.update(mind.t, camera.position);
      renderer.render(scene, camera);
      if (touch && now - measured > 400) { measured = now; sides = hide.shine(); }
      if (now - told > 120) {
        told = now;
        on.tell({ sign: signOf(mind, shown, touch), shine: shine(), sides, found: mind.found, fps: stage.fps });
      }
    });
    dropped = () => { hide.dispose(); };
  };
  let dropped = () => {};
  build().catch((e: unknown) => {
    console.error(e);
    if (!stage.gone) on.error('厩舎を用意できませんでした。');
  });
  return {
    dispose: () => {
      keep();
      listen.forEach(([name, f]) => host.removeEventListener(name, f as EventListener));
      sound.rub(null, 0);
      dropped();
      env.dispose();
      stage.dispose();
    },
  };
}
