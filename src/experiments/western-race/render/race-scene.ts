/** レースの画面。Runner を進めて、馬・騎手・コースを描き、カメラを馬に付ける */
import * as THREE from 'three';
import { frac, mix, smooth } from '../motion/vec';
import { LENGTH } from '../race/course';
import { beatAt, inRhythm, progress } from '../race/race';
import { sinceWin } from '../race/rerun';
import type { Rerun, ShotId } from '../race/rerun';
import type { Field } from '../race/field';
import { surround } from '../race/field';
import type { RaceState } from '../race/race';
import type { Runner } from '../race/runner';
import type { JockeyId } from '../race/jockeys';
import { RIDERS, riderOf } from '../riders';
import { readCare } from '../stable/store';
import { CameraWork } from './camera-work';
import { createCourse } from './course-view';
import { createDesert } from './desert';
import { Contacts, Herd } from './herd';
import { COATS, HorseModel, LITE, RACING, RED_MESA } from './horse-model';
import { Judge, Starter, STARTER_AT } from './officials';
import { RiderModel } from './rider-model';
import { Links, saddleUp } from './tackle';
import { Viewport, pause } from './viewport';

export type Eye = 'chase' | 'rider';
/** 画面の状態。UI が書き、描画側が毎コマ読む */
export interface RaceView {
  /** menu は走り出す前。馬を斜め前から見せる。judge は判定人が着順を告げる間 */
  mode: 'menu' | 'race' | 'pause' | 'judge' | 'replay';
  /** リプレイの間だけ入る */
  rerun: Rerun | null;
  eye: Eye;
  /** 組を選ぶ画面で、下と右の札に隠れる割合 */
  coverBottom: number;
  coverSide: number;
}
export interface FrameRate { mean: number; worst: number }
export interface RaceEvents {
  ready: () => void;
  /** 表示を直すための知らせ。毎秒 10 回ほど */
  tell: (field: Field, fps: number, rate: FrameRate | null) => void;
  /** 毎コマの、拍の輪の進み 0..1。刻んでいなければ null */
  beat: (u: number | null) => void;
  /** 毎コマの、音のもと */
  hear: (field: Field) => void;
  /** リプレイの場面。終わったら null */
  shot: (id: ShotId | null) => void;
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
  const stage = new Viewport(host, '800mの直線コースを走る 8 頭の馬と騎手', on.error);
  const { renderer, scene, camera, sun } = stage;
  // 夕日は行く手の右。馬の影が左後ろへ伸びる
  sun.position.set(8.2, 7, -7.4);
  const fog = new THREE.Fog('#e3a67c', 60, 900);
  scene.fog = fog;
  // 影は、並んで走る馬まで届くように広く取る
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -11, near: 1, far: 46 });
  sun.position.multiplyScalar(1.7);
  sun.shadow.normalBias = 0.055;

  const mount = new THREE.Group();
  const work = new CameraWork(camera, view);
  scene.add(sun.target);
  const light = sun.position.clone();

  const build = async () => {
    const desert = createDesert(false);
    const course = createCourse(desert.soil);
    scene.add(desert.group, course.group, mount);
    course.lay(runner.field.ground);
    course.update(runner.state.run.x, runner.state.run.y);
    work.chase(runner.state, 9);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    await pause();
    if (stage.gone) return;
    const horse = new HorseModel(RED_MESA, RACING);
    await pause();
    if (stage.gone) return;
    let shown = runner.pair.horse;
    saddleUp(horse, COATS[shown.id], shown.silk, 1.3);
    // 厩舎で手入れした馬は、レースでも毛がつやめく
    horse.gloss(readCare(shown.id).shine);
    const links = new Links();
    mount.add(horse.armature.group, links.group);
    // --- 選べる騎手: 今の 1 人だけを先に作り、残りは選んでいる間に少しずつ作る ---
    const quiet = (o: THREE.Object3D) => o.traverse((m) => {
      if (m instanceof THREE.Mesh) m.castShadow = false;
      // 影を落とす粗い帽子と形がわずかに違うので、受けると薄いつばにまだらが出る
      if (m.name === 'hat') m.traverse((h) => { h.receiveShadow = false; });
    });
    quiet(mount);
    const riders = new Map<JockeyId, RiderModel>();
    const seat = (id: JockeyId, later = false): RiderModel => {
      const known = riders.get(id);
      if (known) { if (!later) { known.complete(); quiet(known.armature.group); } return known; }
      const made = new RiderModel(riderOf(id), 1.25, later);
      quiet(made.armature.group);
      made.armature.group.visible = false;
      riders.set(id, made);
      mount.add(made.armature.group);
      return made;
    };
    await pause();
    if (stage.gone) return;
    seat(runner.pair.jockey.id);
    const waiting = RIDERS.map((r) => r.id).filter((id) => id !== runner.pair.jockey.id);
    /** 残りの騎手の部品を 1 つだけ作る */
    const prepare = () => {
      if (judge.man.work()) return;
      const id = waiting[0];
      if (!id) return;
      const model = seat(id, true);
      if (!model.work()) waiting.shift();
      quiet(model.armature.group);
    };
    // --- 粗い形の馬と騎手。相手になるほか、プレイヤーの影も落とす ---
    const mold = new HorseModel(RED_MESA, LITE);
    const herd = new Herd();
    await herd.gather(mold, pause, () => stage.gone);
    if (stage.gone) return;
    runner.field.entries.forEach((e) => herd.of(e));
    scene.add(herd.group);
    const contacts = new Contacts();
    scene.add(contacts.mesh);
    // 号砲の人はすぐ要るので先に、判定人は選ぶ画面の合間に作る
    const [starter, judge] = [new Starter(), new Judge()];
    course.group.add(starter.group, judge.group);
    await pause();
    if (stage.gone) return;
    starter.man.complete();
    await pause();
    if (stage.gone) return;
    // 透かした姿も先に用意する
    herd.each((h) => h.dress('ghost'));
    renderer.compile(scene, camera);
    herd.each((h) => h.dress('solid'));
    // 見えていない建物も、先に一度だけ準備しておく
    course.group.children.forEach((c) => { c.visible = true; });
    renderer.compile(scene, camera);
    on.ready();

    const meter = new Meter();
    let told = 0;
    let hidden = false;
    let dusty = 0;
    let count = 0;
    let current: { id: JockeyId; model: RiderModel } | null = null;
    let calling = -1;
    let lastShot: ShotId | null = null;
    stage.start((real, now) => {
      const dt = Math.min(real, 0.05);
      const { mode, rerun } = view;
      if (mode === 'replay' && rerun) {
        rerun.advance(dt);
        const id = rerun.done ? null : rerun.id;
        if (id !== lastShot) { lastShot = id; on.shot(id); }
      } else {
        lastShot = null;
        if (mode === 'race' || mode === 'judge') runner.advance(dt);
        else if (mode === 'menu') runner.wait(dt);
      }
      // リプレイの間は、記録から走らせている方を描く
      const source = mode === 'replay' && rerun ? rerun : runner;
      const { field } = source;
      const s = field.entries[0].state;
      if (mode === 'race') {
        if (s.t < 0) meter.clear();
        else if (s.finish === null) meter.add(real);
      }
      const snap = source.snapshot();
      const { state: run } = snap;
      const { pair } = runner;
      if (pair.horse !== shown) { shown = pair.horse; horse.fit(COATS[shown.id], shown.silk); horse.gloss(readCare(shown.id).shine); }
      // 選ぶ画面の合間に、数コマおきに作り足す。すぐ走り出したときも、判定人だけは作り終える
      if (mode === 'menu') { if (++count % 4 === 0) prepare(); } else if (!judge.man.ready && ++count % 12 === 0) judge.man.work();
      const model = current?.id === pair.jockey.id ? current.model : seat(pair.jockey.id);
      current = { id: pair.jockey.id, model };
      riders.forEach((m) => { m.armature.group.visible = m === model; });
      horse.update(snap.horse, run);
      model.update(snap.rider, smooth(1, 14, run.v), run.phase);
      links.update(snap.horse, snap.rider);
      mount.rotation.y = -run.heading;
      const { entries, ground } = field;
      const won = sinceWin(field);
      calling = mode === 'judge' ? Math.max(0, calling) + dt : -1;

      // --- カメラ ---
      const fixed = mode === 'judge' || (mode === 'replay' && lastShot !== null);
      // 騎手目線は、走っている間だけ
      const own = view.eye === 'rider' && !fixed && mode !== 'menu' && (s.finish === null || s.t - s.finish < 1);
      if (own !== hidden) { hidden = own; riders.forEach((m) => m.hideHead(own)); }
      if (own) work.eyes(snap, dt); else work.chase(s, dt);
      const helper = Math.sign(starter.x) || 1;
      if (mode === 'judge') work.judge(s, calling);
      else if (fixed && lastShot) work.replay(lastShot, s, helper);
      // 影の真ん中。ふだんは自分の馬
      const [fx, fz] = fixed ? [work.focus[0] - run.y, run.x - work.focus[2]] : [0, 0];
      sun.target.position.set(fx, 0, fz);
      sun.position.set(light.x + fx, light.y, light.z + fz);

      // --- 景色と、町の人 ---
      desert.update(run.x, run.y, run.t, entries.map((e) => e.state.run.prints));
      course.lay(ground);
      course.update(run.x, run.y, fixed ? work.range : undefined);
      const lead = Math.max(...entries.map((e) => e.state.run.x));
      course.crowd.update(run.t, [run.y, mix(run.x, lead, 0.5)], won);
      const seen = fixed ? work.focus[2] : run.x;
      starter.group.visible = Math.abs(seen - STARTER_AT.s) < 45;
      if (starter.group.visible) {
        if (s.t < 0) starter.stand(entries.length > 1 && run.y < 0 ? -1 : 1);
        starter.update(s.t);
      }
      judge.group.visible = Math.abs(seen - LENGTH) < 170;
      if (judge.group.visible) judge.update(run.t, won, calling);

      // --- 相手の馬: 見える所にいるものだけを動かす ---
      herd.each((h) => { h.group.visible = false; });
      const twin = herd.of(entries[0]);
      twin.dress('shade');
      twin.shadow(true);
      twin.group.visible = true;
      twin.group.position.set(0, 0, 0);
      twin.group.rotation.y = -run.heading;
      twin.pose(run, snap.horse, snap.rider);
      contacts.begin();
      const chasing = !own && !fixed && s.finish === null && mode !== 'menu';
      for (const e of entries.slice(1)) {
        const r = e.state.run;
        const [ahead, aside] = [r.x - run.x, r.y - run.y];
        if (ahead > 130 || ahead < (chasing ? -15 : own ? -7 : -60)) continue;
        const h = herd.of(e);
        h.group.visible = true;
        h.group.position.set(aside, 0, -ahead);
        h.group.rotation.y = -r.heading;
        const off = Math.hypot(-ahead - fz, aside - fx);
        h.shadow((fixed || ahead > -9) && off < 17);
        // カメラとプレイヤーのあいだに入った馬は透かす
        const { x: cx, z: cz } = camera.position;
        const t = Math.max(0, (aside * cx - ahead * cz) / Math.max(1, cx * cx + cz * cz));
        const far = t > 1 ? Math.hypot(aside - cx, -ahead - cz) - 1.2 : Math.hypot(aside - cx * t, -ahead - cz * t);
        h.dress(!own && !fixed && mode !== 'menu' && t > 0.15 && far < 1.25 ? 'ghost' : 'solid');
        h.update(r);
        contacts.add(aside, -ahead, r.heading, smooth(9, 17, off));
      }
      contacts.end();
      // 前の馬の後ろに入ると、砂ぼこりで行く手がかすむ
      const veil = mode === 'race' && s.finish === null ? surround(field)[0].draft : 0;
      dusty += (veil - dusty) * (1 - Math.exp(-dt * 1.6));
      fog.near = mix(60, 4, dusty);
      fog.far = mix(900, 330, dusty);
      work.frame(host.clientWidth, host.clientHeight, own);
      renderer.render(scene, camera);
      on.beat(inRhythm(s) ? frac(beatAt(run)) : null);
      on.hear(field);
      if (now - told > 95) {
        told = now;
        on.tell(field, stage.fps, meter.read());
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
