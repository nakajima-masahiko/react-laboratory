/** three.js の描画ループ。走りの計算 (Lab) を進めて、馬・騎手・荒野を描く */
import * as THREE from 'three';
import { strideLength } from '../motion/gait';
import type { Drift, Lab } from '../motion/lab';
import { smooth } from '../motion/vec';
import type { Horse } from '../race/horses';
import type { Rider } from '../riders';
import { BonesView } from './bones-view';
import { createDesert } from './desert';
import { COATS, HorseModel, RED_MESA } from './horse-model';
import { RiderModel } from './rider-model';
import { Links, saddleUp } from './tackle';
import { Viewport, pause } from './viewport';

/** 画面の状態。UI が書き、描画側が毎コマ読む */
export interface ViewState {
  playing: boolean;
  /** 時間の速さ。1 が実際の速さ */
  rate: number;
  skeleton: boolean;
  horse: Horse;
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

export function mountScene(
  host: HTMLElement, lab: Lab, view: ViewState,
  on: { ready: () => void; frame: (r: Readout) => void; error: (message: string) => void },
): SceneHandle {
  const stage = new Viewport(host, '荒野を走る馬と騎手', on.error);
  const { renderer, scene, camera } = stage;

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
    if (stage.gone) return;
    const horse = new HorseModel(RED_MESA);
    await pause();
    if (stage.gone) return;
    let shown = view.horse;
    saddleUp(horse, COATS[shown.id], shown.silk);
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
    if (stage.gone) return;
    mount(lab.rider);
    scene.add(horse.armature.group, links.group, bones.group);
    on.ready();

    let told = 0;
    stage.start((real, now) => {
      if (view.playing) lab.advance(Math.min(real, 0.05) * view.rate);
      const snap = lab.snapshot();
      const { state } = snap;
      const model = mount(lab.rider);
      if (view.horse !== shown) { shown = view.horse; horse.fit(COATS[shown.id], shown.silk); }
      riders.forEach((m) => { m.armature.group.visible = m === model; });
      horse.update(snap.horse, state);
      model.update(snap.rider, smooth(1, 14, state.v), state.phase);
      links.update(snap.horse, snap.rider);
      desert.update(state.x, state.y, state.t, [state.prints]);
      if (ghost !== view.skeleton) {
        ghost = view.skeleton;
        [horse.armature.group, links.group, ...[...riders.values()].map((m) => m.armature.group)].forEach((g) => setGhost(g, ghost));
      }
      bones.group.visible = ghost;
      bones.update(snap.horse, snap.rider);
      place(real);
      renderer.render(scene, camera);
      const drift = lab.drift(snap);
      if (now - told > 90) {
        told = now;
        on.frame({ speed: state.v, gait: state.g, phase: state.phase, planted: snap.horse.legs.map((l) => l.planted), stride: strideLength(state.v), drift, fps: stage.fps });
      }
    });
  };
  build().catch((e: unknown) => {
    console.error(e);
    if (!stage.gone) on.error('馬と騎手を用意できませんでした。');
  });
  return { dispose: () => stage.dispose() };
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
