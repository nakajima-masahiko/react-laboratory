/** three.js の描画ループ。走りの計算 (Lab) を進めて、馬・騎手・荒野を描く */
import * as THREE from 'three';
import { strideLength } from '../motion/gait';
import type { Drift, Lab } from '../motion/lab';
import { smooth } from '../motion/vec';
import { RIDERS } from '../riders';
import type { Rider } from '../riders';
import { BonesView } from './bones-view';
import { HAZE, createDesert } from './desert';
import { HorseModel, RED_MESA } from './horse-model';
import { RiderModel } from './rider-model';
import { Links, saddleUp } from './tackle';

/** 画面の状態。UI が書き、描画側が毎コマ読む */
export interface ViewState {
  playing: boolean;
  /** 時間の速さ。1 が実際の速さ */
  rate: number;
  skeleton: boolean;
  yaw: number;
  pitch: number;
  zoom: number;
  /** 下と右の操作パネルに隠れる割合 */
  coverBottom: number;
  coverSide: number;
}
export interface Readout {
  speed: number; gait: number; phase: number; planted: boolean[];
  stride: number; drift: Drift; fps: number;
}
export interface SceneHandle { dispose: () => void }

export const VIEWS = {
  side: { yaw: Math.PI / 2, pitch: 0.05, zoom: 1 },
  front: { yaw: 0.0, pitch: 0.06, zoom: 1.12 },
  rear: { yaw: 2.62, pitch: 0.2, zoom: 1.05 },
} as const;
export type ViewName = keyof typeof VIEWS;

const pause = () => new Promise<void>((r) => { setTimeout(r, 0); });

export function mountScene(
  host: HTMLElement, lab: Lab, view: ViewState,
  on: { ready: () => void; frame: (r: Readout) => void; error: (message: string) => void },
): SceneHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '荒野を走る馬と騎手');
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HAZE, 40, 950);
  scene.add(new THREE.HemisphereLight('#cdbfe0', '#b0603a', 1.35));
  const sun = new THREE.DirectionalLight('#ffd3a1', 3.5);
  sun.position.set(9.5, 7, -5.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 1, far: 32 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.018;
  const rim = new THREE.DirectionalLight('#ff9e6b', 0.8);
  rim.position.set(-6, 3, 7);
  scene.add(sun, rim);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 1500);

  let scaleDown = 1;
  const resize = () => {
    const [w, h] = [Math.max(1, host.clientWidth), Math.max(1, host.clientHeight)];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * scaleDown);
    renderer.setSize(w, h);
    camera.aspect = w / h;
  };
  // 大きさを変えると画面が消えるので、必ず次に描く直前に行う
  let stale = false;
  const observer = new ResizeObserver(() => { stale = true; });
  observer.observe(host);
  resize();

  let gone = false;
  let frame = 0;
  const loose: (() => void)[] = [];
  const dispose = () => {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    loose.forEach((f) => f());
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m instanceof THREE.MeshStandardMaterial) m.map?.dispose();
        m.dispose();
      }
      if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
    });
    sun.dispose();
    renderer.dispose();
    canvas.remove();
  };
  const lost = (e: Event) => { e.preventDefault(); if (!gone) on.error('3D 表示が止まりました。もう一度表示してください。'); };
  canvas.addEventListener('webglcontextlost', lost);
  loose.push(() => canvas.removeEventListener('webglcontextlost', lost));

  const place = (dt: number) => {
    // 選んだ視点へなめらかに回り込む
    const k = 1 - Math.exp(-dt * 7);
    shown.yaw += Math.atan2(Math.sin(view.yaw - shown.yaw), Math.cos(view.yaw - shown.yaw)) * k;
    shown.pitch += (view.pitch - shown.pitch) * k;
    shown.zoom += (view.zoom - shown.zoom) * k;
    const [w, h] = [host.clientWidth, host.clientHeight];
    const free = { w: w * (1 - view.coverSide), h: h * (1 - view.coverBottom) };
    // 見えている広さに、横からは鼻先から尾まで、正面からは帽子から蹄までが入る距離
    const across = 1.5 + 3.3 * Math.abs(Math.sin(shown.yaw));
    const t = Math.tan((camera.fov * Math.PI) / 360);
    const d = Math.max(2.95 / (2 * t * (free.h / h)), across / (2 * t * camera.aspect * (free.w / w))) * shown.zoom;
    const c = new THREE.Vector3(0, 1.1, 0.05 * Math.abs(Math.sin(shown.yaw)));
    camera.position.set(
      c.x + Math.sin(shown.yaw) * Math.cos(shown.pitch) * d,
      Math.max(0.12, c.y + Math.sin(shown.pitch) * d),
      c.z - Math.cos(shown.yaw) * Math.cos(shown.pitch) * d,
    );
    camera.setViewOffset(w, h, (w - free.w) / 2, (h - free.h) / 2, w, h);
    camera.updateProjectionMatrix();
    camera.lookAt(c);
  };
  const shown = { yaw: view.yaw, pitch: view.pitch, zoom: view.zoom };

  const build = async () => {
    const desert = createDesert();
    scene.add(desert.group);
    place(1);
    renderer.render(scene, camera);
    await pause();
    if (gone) return;
    const horse = new HorseModel(RED_MESA, 0.0115);
    await pause();
    if (gone) return;
    saddleUp(horse);
    const links = new Links();
    const bones = new BonesView();
    const riders = new Map<Rider['id'], RiderModel>();
    const mount = (r: Rider): RiderModel => {
      const known = riders.get(r.id);
      if (known) return known;
      const made = new RiderModel(r);
      riders.set(r.id, made);
      scene.add(made.armature.group);
      if (ghost) setGhost(made.armature.group, true);
      return made;
    };
    let ghost = false;
    await pause();
    if (gone) return;
    mount(lab.rider);
    scene.add(horse.armature.group, links.group, bones.group);
    on.ready();

    let last = performance.now();
    let slow = 0;
    let fps = 60;
    let told = 0;
    let idle = 0;
    const loop = (now: number) => {
      if (gone) return;
      frame = requestAnimationFrame(loop);
      const real = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (real > 0) fps += (1 / real - fps) * 0.06;
      if (view.playing) lab.advance(Math.min(real, 0.05) * view.rate);
      const snap = lab.snapshot();
      const { state } = snap;
      const model = mount(lab.rider);
      riders.forEach((m) => { m.armature.group.visible = m === model; });
      horse.update(snap.horse, state);
      model.update(snap.rider, smooth(1, 14, state.v), state.phase);
      links.update(snap.horse, snap.rider);
      desert.update(state.x, state.t, state.prints);
      if (ghost !== view.skeleton) {
        ghost = view.skeleton;
        [horse.armature.group, links.group, ...[...riders.values()].map((m) => m.armature.group)].forEach((g) => setGhost(g, ghost));
      }
      bones.group.visible = ghost;
      bones.update(snap.horse, snap.rider);
      if (stale) { stale = false; resize(); }
      place(real);
      renderer.render(scene, camera);
      const drift = lab.drift(snap);
      if (now - told > 90) {
        told = now;
        on.frame({ speed: state.v, gait: state.g, phase: state.phase, planted: snap.horse.legs.map((l) => l.planted), stride: strideLength(state.v), drift, fps });
      }
      // 遅い端末では、細かさを落として滑らかさを守る
      slow = fps < 42 ? slow + real : 0;
      if (slow > 2 && scaleDown > 0.55) { scaleDown *= 0.82; slow = 0; stale = true; }
      // もう 1 人の騎手は、走り始めてから用意しておく
      if (++idle === 45) RIDERS.forEach((r) => { mount(r); });
    };
    frame = requestAnimationFrame(loop);
  };
  build().catch((e: unknown) => {
    console.error(e);
    if (!gone) on.error('馬と騎手を用意できませんでした。');
  });
  return { dispose };
}

/** 骨格を見せる間、体を半透明にする */
function setGhost(group: THREE.Object3D, on: boolean): void {
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.Material;
    m.transparent = on;
    m.opacity = on ? 0.3 : 1;
    m.depthWrite = !on;
    m.needsUpdate = true;
  });
}
