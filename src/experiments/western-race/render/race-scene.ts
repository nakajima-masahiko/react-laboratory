/** レースの画面。Runner を進めて、馬・騎手・コースを描き、カメラを馬に付ける */
import * as THREE from 'three';
import { frac, mix, place, at, smooth } from '../motion/vec';
import type { Snapshot } from '../motion/lab';
import { LENGTH, halfWidth } from '../race/course';
import { beatAt, inRhythm, progress } from '../race/race';
import type { RaceState } from '../race/race';
import type { Runner } from '../race/runner';
import { RIDERS } from '../riders';
import type { Rider } from '../riders';
import { createCourse } from './course-view';
import { createDesert } from './desert';
import { HorseModel, RED_MESA } from './horse-model';
import { RiderModel } from './rider-model';
import { Links, saddleUp } from './tackle';
import { Viewport, pause } from './viewport';

export type Eye = 'chase' | 'rider';
/** 画面の状態。UI が書き、描画側が毎コマ読む */
export interface RaceView {
  /** menu は走り出す前。馬を斜め前から見せる */
  mode: 'menu' | 'race' | 'pause';
  eye: Eye;
}
export interface FrameRate { mean: number; worst: number }
export interface RaceEvents {
  ready: () => void;
  /** 表示を直すための知らせ。毎秒 10 回ほど */
  tell: (s: RaceState, fps: number, rate: FrameRate | null) => void;
  /** 毎コマの、拍の輪の進み 0..1。刻んでいなければ null */
  beat: (u: number | null) => void;
  /** 毎コマの、蹄の音のもと */
  hooves: (s: RaceState) => void;
  error: (message: string) => void;
}

/** 走っている間のコマ数を、1 秒ごとに区切って覚える */
class Meter {
  private frames = 0;
  private time = 0;
  private all: number[] = [];
  clear(): void { this.frames = 0; this.time = 0; this.all = []; }
  add(real: number): void {
    this.frames++;
    this.time += real;
    if (this.time < 1) return;
    this.all.push(this.frames / this.time);
    this.frames = 0;
    this.time = 0;
  }
  read(): FrameRate | null {
    if (this.all.length === 0) return null;
    return { mean: this.all.reduce((a, b) => a + b, 0) / this.all.length, worst: Math.min(...this.all) };
  }
}

export function mountRace(host: HTMLElement, runner: Runner, view: RaceView, on: RaceEvents): { dispose: () => void } {
  const stage = new Viewport(host, '800mの直線コースを走る馬と騎手', on.error);
  const { renderer, scene, camera, sun } = stage;
  // 夕日は行く手の右。馬の影が左後ろへ伸びる
  sun.position.set(8.2, 7, -7.4);
  scene.fog = new THREE.Fog('#e3a67c', 60, 900);

  const mount = new THREE.Group();
  const cam = { yaw: 0.62, far: 5.4, up: 1.7, look: 0, fov: 34, bob: 1.9, eye: view.eye as Eye };
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();

  /** 馬の後ろから追う視点。走る前と後は、同じ輪の上を斜め前へ回る */
  const chase = (s: RaceState, dt: number) => {
    const { run } = s;
    const after = s.finish === null ? 0 : s.t - s.finish;
    const menu = view.mode === 'menu';
    const tall = Math.max(1, 1.15 / camera.aspect);
    const fast = smooth(9, 18, run.v);
    // yaw 0 が真正面、π が真後ろ
    const yaw = menu ? 0.72 : after > 0.7 ? Math.PI - 0.24 - 1.75 * smooth(0.7, 6, after) : Math.PI - 0.24;
    const far = (menu ? 6.6 : after > 0.7 ? mix(7.4, 6.4, smooth(0.7, 5, after)) : 7.1 + 0.7 * fast) * tall;
    const up = menu ? 1.65 : after > 0.7 ? mix(2.75, 1.7, smooth(0.7, 5, after)) : 2.75;
    const k = 1 - Math.exp(-dt * (menu || s.t < 0.4 ? 2.2 : 3.5));
    cam.yaw += (yaw - cam.yaw) * k;
    cam.far += (far - cam.far) * k;
    cam.up += (up - cam.up) * k;
    cam.fov += ((menu ? 36 : 44 + 8 * fast) - cam.fov) * k;
    cam.look += (run.heading * 0.55 - cam.look) * k;
    const a = cam.yaw - cam.look;
    P.set(Math.sin(a) * cam.far, cam.up * mix(1, tall, 0.5), -Math.cos(a) * cam.far);
    // 町では、店の柱の内側に収める
    const wall = halfWidth(run.x) + 0.1;
    P.x = Math.min(wall - run.y, Math.max(-wall - run.y, P.x));
    // 後ろから見るときは、行く手が見えるように馬を画面の下寄りに置く
    const ahead = smooth(1.6, 2.7, cam.yaw);
    T.set(Math.sin(cam.look) * 3.4 * ahead, mix(menu ? 0.8 : 1.2, 1.55, ahead), -3.4 * ahead * Math.cos(cam.look));
    camera.position.copy(P);
    camera.fov = cam.fov;
    camera.near = 0.25;
    camera.lookAt(T);
  };
  /** 騎手の目。頭の細かい揺れは半分ほどに抑える */
  const eyes = (snap: Snapshot, dt: number) => {
    const { heading, v } = snap.state;
    const eye = place(snap.rider.head, at(0.1, 0.1));
    cam.bob += (eye[1] - cam.bob) * (1 - Math.exp(-dt * 9));
    camera.position.set(eye[0], cam.bob, eye[2]).applyAxisAngle(camera.up.set(0, 1, 0), -heading);
    T.set(Math.sin(heading * 0.8) * 10, cam.bob - 2.2, -10 * Math.cos(heading * 0.8)).add(P.set(camera.position.x, 0, camera.position.z));
    camera.fov = mix(60, 68, smooth(9, 18, v)) * Math.min(1.25, Math.max(1, 1.1 / camera.aspect));
    camera.near = 0.06;
    camera.lookAt(T);
  };

  const build = async () => {
    const desert = createDesert(false);
    const course = createCourse(desert.soil);
    scene.add(desert.group, course.group, mount);
    course.update(runner.state.run.x, 0);
    chase(runner.state, 9);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    await pause();
    if (stage.gone) return;
    const horse = new HorseModel(RED_MESA, 0.0115);
    await pause();
    if (stage.gone) return;
    saddleUp(horse);
    const links = new Links();
    const riders = new Map<Rider['id'], RiderModel>();
    const seat = (r: Rider): RiderModel => {
      const known = riders.get(r.id);
      if (known) return known;
      const made = new RiderModel(r);
      riders.set(r.id, made);
      mount.add(made.armature.group);
      return made;
    };
    await pause();
    if (stage.gone) return;
    mount.add(horse.armature.group, links.group);
    // 走り出してから止まらないように、2 人とも先に用意する
    for (const r of RIDERS) {
      seat(r);
      await pause();
      if (stage.gone) return;
    }
    // 見えていない建物も、先に一度だけ準備しておく
    course.group.children.forEach((c) => { c.visible = true; });
    renderer.compile(scene, camera);
    on.ready();

    const meter = new Meter();
    let told = 0;
    let hidden = false;
    stage.start((real, now) => {
      const dt = Math.min(real, 0.05);
      if (view.mode === 'race') runner.advance(dt);
      else if (view.mode === 'menu') runner.wait(dt);
      const s = runner.state;
      if (view.mode === 'race') {
        if (s.t < 0) meter.clear();
        else if (s.finish === null) meter.add(real);
      }
      const snap = runner.snapshot();
      const { state: run } = snap;
      const model = seat(runner.rider);
      riders.forEach((m) => { m.armature.group.visible = m === model; });
      horse.update(snap.horse, run);
      model.update(snap.rider, smooth(1, 14, run.v), run.phase);
      links.update(snap.horse, snap.rider);
      mount.rotation.y = -run.heading;
      desert.update(run.x, run.y, run.t, run.prints);
      course.update(run.x, run.y);
      // 騎手目線は、走っている間だけ
      const own = view.eye === 'rider' && view.mode !== 'menu' && (s.finish === null || s.t - s.finish < 1);
      if (own !== hidden) { hidden = own; riders.forEach((m) => m.hideHead(own)); }
      if (own) eyes(snap, dt); else chase(s, dt);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      on.beat(inRhythm(s) ? frac(beatAt(run)) : null);
      on.hooves(s);
      if (now - told > 95) {
        told = now;
        on.tell(s, stage.fps, meter.read());
      }
    });
  };
  build().catch((e: unknown) => {
    console.error(e);
    if (!stage.gone) on.error('馬とコースを用意できませんでした。');
  });
  return { dispose: () => stage.dispose() };
}

/** 残りの距離（m） */
export const remaining = (s: RaceState): number => Math.max(0, LENGTH - progress(s));
