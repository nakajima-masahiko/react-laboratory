/** three.js の描画ループ。試合 (Tennis) の状態を読むだけで、書き換えない */
import * as THREE from 'three';
import { IDEAL_LEAD, FIRST_LEAD, CUE_SPAN, shotDepth } from '../game/engine';
import type { GameEvent, Tennis } from '../game/engine';
import { BALL_RADIUS } from '../game/court';
import { indexAtTime, timeAtIndex } from '../motion/skeleton';
import type { StrokeMotion } from '../motion/types';
import { FRAME_COUNT } from '../motion/types';
import { BUILDS, FACE_IDS, FEATURES, rivalLook } from '../players';
import type { Look } from '../players';
import { Athlete } from './athlete';
import type { Kit } from './athlete';
import { loadFaces } from './faces/load';
import type { FaceData } from './faces/load';
import { gnmHeadGroup } from './gnm-head';
import { headGroup } from './head';
import { Rig } from './rig';
import { createStadium } from './stadium';

const PLAYER_KIT: Kit = { skin: '#d9a27c', hair: '#40291c', shirt: '#f4f6f8', trim: '#ff7a3d', shorts: '#22354d', shoes: '#fafafa', racket: '#ff6a2b', band: '#ff7a3d', stubble: 0.35 };
const RIVAL_KIT: Kit = { skin: '#b9805a', hair: '#1f1814', shirt: '#d8f04a', trim: '#1b2b3a', shorts: '#f3f4f6', shoes: '#1f2d3a', racket: '#1f6fd6', band: '#f4f6f8', stubble: 0.8 };

/** faces が読み込めるまでは、手作りの顔で代わりに表示する */
function createAthlete(base: Kit, look: Look, faces: FaceData | null): Athlete {
  if (look.face === 'origin' || !faces) return new Athlete(base, BUILDS[look.build], headGroup(base));
  const features = FEATURES[look.face];
  const kit = { ...base, skin: features.skin, hair: features.hair, stubble: features.stubble };
  return new Athlete(kit, BUILDS[look.build], gnmHeadGroup(faces, FACE_IDS.indexOf(look.face) - 1, features, kit.band));
}

/** フォーム研究の表示状態。UI が書き、描画側が進める */
export interface LabState {
  active: boolean;
  motion: StrokeMotion;
  /** 比べるフォーム。並べて表示する */
  compare: StrokeMotion | null;
  /** インパクトを 0 とした秒 */
  time: number;
  playing: boolean;
  speed: number;
  skeleton: boolean;
  yaw: number;
  pitch: number;
  distance: number;
}

export interface SceneOptions {
  light: boolean;
  reducedMotion: boolean;
}

/** 試合を止めずに切り替えられる表示。UI が書き、描画側が毎フレーム読む */
export interface ViewState {
  /** 球の後ろの尾と、打点までの道筋の点 */
  path: boolean;
  /** 自分の選手の見た目 */
  look: Look;
  /** 選手を選ぶ画面を開いている間、選手を正面から大きく写す */
  picking: boolean;
}

export interface SceneHandle {
  dispose: () => void;
}

const TRAIL = 22;
/** 軌跡の 1 粒ごとの間隔（秒）。画面の更新が遅い端末でも、同じ長さに見せる */
const TRAIL_GAP = 0.016;
/** 打ち方が球筋の色で分かるようにする */
const TRAIL_COLORS = { drive: '#f1ff7a', serve: '#f1ff7a', slice: '#8fe3ff', drop: '#ffffff', lob: '#ffc48a' } as const;
const SPARKS = 12;
/** 打った手応えの光が消えるまでの秒 */
const FLASH = 0.26;

export function mountScene(
  host: HTMLElement,
  game: Tennis,
  lab: LabState,
  options: SceneOptions,
  view: ViewState,
  onEvents: (events: GameEvent[]) => void,
  onFrame: (fps: number) => void,
  onError: (message: string) => void,
  onFaces: (state: 'ready' | 'failed') => void,
): SceneHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  host.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', '3D テニスコート');
  canvas.setAttribute('role', 'img');

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#dcecff', '#4d6a5c', 1.5));
  const sun = new THREE.DirectionalLight('#fff3dc', 3.1);
  sun.position.set(-11, 19, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(options.light ? 1024 : 2048, options.light ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 17, bottom: -17, near: 2, far: 50 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  // 選手を選ぶ画面だけで使う、顔を明るく見せる正面の光
  const portraitLight = new THREE.DirectionalLight('#fff6ea', 0);
  scene.add(portraitLight, portraitLight.target);
  const stadium = createStadium(options.light);
  scene.add(stadium.group);

  let faces: FaceData | null = null;
  let disposed = false;
  const looks = (): [Look, Look] => [view.look, rivalLook(game.style, view.look.face)];
  const nameOf = (look: Look) => `${look.face}/${look.build}/${faces ? 1 : 0}`;
  const worn = looks().map(nameOf);
  const athletes = looks().map((look, i) => createAthlete(i ? RIVAL_KIT : PLAYER_KIT, look, null));
  const rigs = [new Rig(), new Rig()] as const;
  scene.add(athletes[0].group, athletes[1].group);
  /** 選び直された選手だけを作り直す */
  const dress = () => looks().forEach((look, i) => {
    rigs[i].height = BUILDS[look.build].height;
    if (worn[i] === nameOf(look)) return;
    worn[i] = nameOf(look);
    athletes[i].dispose();
    athletes[i] = createAthlete(i ? RIVAL_KIT : PLAYER_KIT, look, faces);
    scene.add(athletes[i].group);
  });
  loadFaces().then(
    (data) => { if (!disposed) { faces = data; onFaces('ready'); } },
    () => { if (!disposed) onFaces('failed'); },
  );

  // --- ボール ---
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 18, 14),
    new THREE.MeshStandardMaterial({ color: '#e4f53c', emissive: '#a9b800', emissiveIntensity: 0.55, roughness: 0.85 }),
  );
  ball.castShadow = true;
  scene.add(ball);
  const trail = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: '#f1ff7a', transparent: true, opacity: 0.2, depthWrite: false }),
    TRAIL,
  );
  trail.frustumCulled = false;
  scene.add(trail);
  const history: { p: THREE.Vector3; t: number }[] = [];

  // --- 打った瞬間の手応え ---
  const flashRing = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  const sparks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }), SPARKS);
  sparks.frustumCulled = false;
  flashRing.renderOrder = 4;
  flashRing.visible = sparks.visible = false;
  scene.add(flashRing, sparks);
  /** hold の間は、ラケットの中心に球が当たった姿のまま止める */
  const impact = { at: new THREE.Vector3(), time: 0, hold: 0, age: 9, force: 0 };

  // --- タイミングの輪 ---
  const ringMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, toneMapped: false, side: THREE.DoubleSide, depthTest: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), ringMaterial);
  const core = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.155, 36), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false }));
  ring.renderOrder = core.renderOrder = 5;
  scene.add(ring, core);
  // --- かんたん操作の合図。目が球を追ったまま見える打点に、まとめて出す ---
  const cueColor = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, side: THREE.DoubleSide, depthTest: false, toneMapped: false });
  const cueFill = cueColor.clone();
  const closing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64), cueColor.clone());
  const target = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), cueColor);
  const fill = new THREE.Mesh(new THREE.CircleGeometry(0.86, 48), cueFill);
  const cue = new THREE.Group();
  cue.add(fill, target, closing);
  cue.children.forEach((c) => { c.renderOrder = 6; });
  scene.add(cue);
  const DOTS = 14;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#f1ff7a', transparent: true, opacity: 0.6, depthWrite: false }), DOTS);
  dots.frustumCulled = false;
  scene.add(dots);
  let pulse = 0;
  /** 合図の画面上の位置を HTML 側へ渡す要素 */
  const around = host.parentElement ?? host;
  // --- 狙いの印 ---
  const aim = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 36), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  aim.rotation.x = -Math.PI / 2;
  aim.position.y = 0.03;
  scene.add(aim);
  // --- バウンドの跡 ---
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.13, 28), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  mark.rotation.x = -Math.PI / 2;
  mark.visible = false;
  scene.add(mark);
  let markAge = 9;

  const camera = new THREE.PerspectiveCamera(50, 1, 0.4, 400);
  const eye = new THREE.Vector3(0, 6, 20);
  const look = new THREE.Vector3(0, 1, 0);
  let portrait = false;
  let slowSince = 0;
  let scaleDown = 1;
  const resize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    portrait = h > w * 1.05;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.light ? 1.25 : 2) * scaleDown);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  let cheer = 0;
  let clock = 0;
  const M = new THREE.Matrix4();
  const V = new THREE.Vector3();

  const drawFighter = (i: 0 | 1, dt: number) => {
    const f = game.fighters[i];
    const serving = game.server === i && game.mode === 'match' && (game.phase === 'serve' || game.phase === 'toss' || game.serveSwing !== null);
    // 構えて待つ間はフォームの最初のコマで止める
    const m = f.motions.serve;
    const at = game.phase === 'serve' || (game.phase === 'paused' && game.serveAt < game.time - 5) ? game.time - timeAtIndex(m, 0) : game.serveAt;
    const busy = serving && !f.swing && game.time - at < m.followTime + 0.25;
    const frame = rigs[i].update(f, i === 0 && impact.hold > 0 ? impact.time : game.time + game.lag, dt, game.phase, busy ? { at } : null);
    athletes[i].group.position.set(f.x, 0, f.z);
    athletes[i].group.rotation.y = f.sign > 0 ? 0 : Math.PI;
    // 選手を選ぶ画面では、カメラのほうへ顔を向ける
    if (i === 0 && game.phase === 'title' && view.picking) {
      V.set(camera.position.x - f.x, 0, camera.position.z - f.z).normalize();
      frame.gaze = [V.x * f.sign, 0, V.z * f.sign];
    }
    athletes[i].update(frame);
  };

  const drawLab = (dt: number) => {
    const m = lab.motion;
    const start = timeAtIndex(m, 0);
    const end = timeAtIndex(m, FRAME_COUNT - 1);
    if (lab.playing) {
      lab.time += dt * lab.speed;
      if (lab.time > end + 0.35) lab.time = start;
    }
    const side = lab.compare ? 0.95 : 0;
    athletes[0].group.position.set(-side, 0, 9);
    athletes[0].group.rotation.y = 0;
    athletes[0].update(Rig.fromMotion(m, indexAtTime(m, lab.time)));
    athletes[1].group.visible = lab.compare !== null;
    if (lab.compare) {
      athletes[1].group.position.set(side, 0, 9);
      athletes[1].group.rotation.y = 0;
      athletes[1].update(Rig.fromMotion(lab.compare, indexAtTime(lab.compare, lab.time)));
    }
    const narrow = portrait ? 1.75 : 1;
    // 頭上で打つ種目はラケットの先まで入るように引く
    const high = m.stroke === 'serve' || m.stroke === 'smash';
    const d = lab.distance * narrow * (lab.compare ? 1.2 : 1) * (high ? 1.25 : 1);
    const c = new THREE.Vector3(0, high ? 1.32 : 1.05, 9);
    camera.fov = 38;
    camera.position.set(
      c.x + Math.sin(lab.yaw) * Math.cos(lab.pitch) * d,
      Math.max(0.15, c.y + Math.sin(lab.pitch) * d),
      c.z + Math.cos(lab.yaw) * Math.cos(lab.pitch) * d,
    );
    // 横長の画面では左の操作パネル、縦長では下のパネルを避けて中央をずらす
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (portrait) camera.setViewOffset(w, h, 0, h * 0.19, w, h);
    else camera.setViewOffset(w, h, -w * 0.14, h * 0.03, w, h);
    camera.updateProjectionMatrix();
    camera.lookAt(c);
  };

  const drawCamera = (dt: number) => {
    if (camera.view?.enabled) camera.clearViewOffset();
    // 縦長の画面と低い画面では選手を上げて、親指や案内で打点が隠れないようにする
    if (game.simple && (portrait || host.clientHeight < 480) && game.phase !== 'title') {
      const [w, h] = [host.clientWidth, host.clientHeight];
      camera.setViewOffset(w, h, 0, h * 0.12, w, h);
    }
    // タイトルでは選手をパネルの外に見せる
    if (game.phase === 'title') {
      const [w, h] = [host.clientWidth, host.clientHeight];
      if (portrait) camera.setViewOffset(w, h, 0, h * 0.24, w, h);
      else camera.setViewOffset(w, h, -w * (view.picking && h < 480 ? 0.31 : 0.17), 0, w, h);
    }
    portraitLight.intensity = game.phase === 'title' && view.picking ? 2.4 : 0;
    const p = game.fighters[0];
    const wantEye = new THREE.Vector3();
    const wantLook = new THREE.Vector3();
    let fov = portrait ? 64 : 46;
    if (game.phase === 'title' && view.picking) {
      const a = options.reducedMotion ? 0.7 : 0.7 + Math.sin(clock * 0.5) * 0.18;
      const d = portrait ? 3.7 : 3.1;
      wantEye.set(p.x + Math.sin(a) * d, 1.6, p.z - Math.cos(a) * d);
      wantLook.set(p.x, 1.2, p.z);
      portraitLight.position.set(p.x + 1.2, 2.6, p.z - 4);
      portraitLight.target.position.set(p.x, 1.4, p.z);
      fov = portrait ? 40 : 34;
    } else if (game.phase === 'title') {
      const a = options.reducedMotion ? 0.55 : clock * 0.07 + 0.55;
      wantEye.set(Math.sin(a) * 8.5, 3.4, 12 + Math.cos(a) * 6);
      wantLook.set(0, 1.1, portrait ? 12.2 : 9.5);
      fov = portrait ? 62 : 44;
    } else {
      const serve = (game.phase === 'serve' || game.phase === 'toss') && game.server === 0;
      const back = serve ? 5.6 : 7.4;
      const net = Math.max(0, 1 - Math.abs(p.z) / 10);
      // 縦長の画面は横が狭いので、これから打つ点の方へ先に寄せて、輪と球を画面の中に入れる
      const plan = portrait && game.simple && !game.letGo ? game.playerPlan : null;
      const x = plan ? (p.x + plan.point[0]) / 2 : p.x;
      wantEye.set(x * 0.72 + (serve ? 0.5 : 0), (serve ? 3.0 : 4.3) + (portrait ? 1.1 : 0) + net * 0.6, Math.min(21.4, p.z + back + (portrait ? 0.9 : 0)));
      wantLook.set(x * (plan ? 0.5 : 0.35), serve ? 1.35 : 0.75, -4.5 + (serve ? 1 : 0));
    }
    const k = game.phase === 'title' ? 1 : 1 - Math.exp(-dt * 5.5);
    eye.lerp(wantEye, k);
    look.lerp(wantLook, k);
    // 強く当たるほど、ほんの少しだけ寄る
    if (!options.reducedMotion && impact.age < FLASH) fov -= 5 * impact.force * (1 - impact.age / FLASH);
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
    camera.position.copy(eye);
    camera.lookAt(look);
  };

  const drawCue = (dt: number) => {
    pulse = Math.max(0, pulse - dt * 5);
    // ためた力の目盛りを、球を見たまま読める選手の頭上に出す
    if (game.charge) {
      const f = game.fighters[0];
      V.set(f.x, 2.15, f.z).project(camera);
      around.style.setProperty('--me-x', `${((V.x + 1) / 2) * host.clientWidth}px`);
      around.style.setProperty('--me-y', `${((1 - V.y) / 2) * host.clientHeight}px`);
      around.style.setProperty('--power', String(game.charge.power));
    }
    const left = game.cueLeft;
    const plan = game.playerPlan;
    cue.visible = left !== null && plan !== null;
    dots.visible = view.path && cue.visible && !game.tapped;
    if (left === null || !plan) return;
    cue.position.set(...plan.point);
    cue.quaternion.copy(camera.quaternion);
    // 画面の大きさによらず、指で隠れにくく見やすい大きさにする
    const depth = cue.position.clone().sub(camera.position).dot(camera.getWorldDirection(V));
    const px = Math.max(24, Math.min(46, Math.min(host.clientWidth, host.clientHeight) * 0.075));
    const size = (px / host.clientHeight) * 2 * depth * Math.tan((camera.fov * Math.PI) / 360);
    const now = left <= 0.03;
    const good = game.tapped ? (game.tap?.quality ?? 0) > 0.92 : now;
    const color = game.tapped && !good ? '#ff9b6b' : good ? '#e8ff3c' : '#ffffff';
    cueColor.color.set(color);
    cueFill.color.set(color);
    cueFill.opacity = game.tapped ? 0.75 : now ? 0.3 : 0.06 + pulse * 0.2;
    target.scale.setScalar(size * (1 + pulse * 0.12));
    fill.scale.copy(target.scale);
    // 外の輪は、一定の速さで縮む。速さが変わると、重なる瞬間を予測できない
    closing.visible = !game.tapped && left > 0 && left <= CUE_SPAN;
    closing.scale.setScalar(size * (1 + (3.2 * left) / CUE_SPAN));
    // 「いま！」の文字を打点のそばに出す
    V.copy(cue.position).project(camera);
    around.style.setProperty('--cue-x', `${Math.max(58, Math.min(host.clientWidth - 58, ((V.x + 1) / 2) * host.clientWidth))}px`);
    around.style.setProperty('--cue-y', `${((1 - V.y) / 2) * host.clientHeight - px * 1.5}px`);
    around.style.setProperty('--cue-r', `${px}px`);
    if (dots.visible) {
      const points = game.incoming(DOTS);
      for (let i = 0; i < DOTS; i++) {
        const p = points[i];
        const s = p ? 0.012 * Math.max(4, camera.position.z - p[2]) * 0.45 : 0;
        M.makeScale(s, s, s);
        if (p) M.setPosition(p[0], p[1], p[2]);
        dots.setMatrixAt(i, M);
      }
      dots.instanceMatrix.needsUpdate = true;
    }
  };

  const drawGuides = (dt: number) => {
    drawCue(dt);
    const plan = game.playerPlan;
    let at: number | null = null;
    let lead = IDEAL_LEAD;
    if (game.simple) at = null;
    else if (plan && !(game.fighters[0].swing?.done)) {
      V.set(...plan.point);
      at = plan.at;
    } else if (game.phase === 'toss' && game.server === 0 && !game.serveSwing) {
      const f = game.fighters[0];
      V.set(f.x + 0.19, 2.68, f.z + 0.1);
      at = game.serveAt;
      lead = 0.1;
    }
    const left = at === null ? -1 : at - game.time;
    const show = left > 0 && left < FIRST_LEAD;
    const pressed = (game.fighters[0].swing ?? game.serveSwing) !== null;
    ring.visible = core.visible = show && !pressed;
    if (show) {
      const off = left - lead;
      const size = 0.155 + Math.max(0, off) * 0.95;
      const good = Math.abs(off) < 0.07;
      // 重なったら内側の輪を消し、色の変わった輪を見せる
      core.visible = ring.visible && !good;
      ring.position.copy(V);
      core.position.copy(V);
      ring.scale.setScalar(size);
      ring.quaternion.copy(camera.quaternion);
      core.quaternion.copy(camera.quaternion);
      ringMaterial.color.set(good ? '#ffe14d' : off < 0 ? '#ff6b57' : '#ffffff');
      ringMaterial.opacity = Math.min(1, (FIRST_LEAD - left) * 5);
    }
    const f = game.fighters[0];
    const aiming = game.phase === 'rally' ? game.playerPlan !== null : game.server === 0 && (game.phase === 'serve' || game.phase === 'toss');
    // かんたん操作では、押すまで狙いが決まらない
    const tapped = game.simple ? (game.phase === 'rally' ? game.tap?.aim : game.serveSwing?.aim) ?? game.charge?.aim : game.input;
    aim.visible = aiming && !(f.swing?.done) && tapped !== undefined;
    aim.scale.setScalar(game.simple ? 1.7 : 1);
    if (aim.visible && tapped) {
      const shot = game.tap ?? game.charge;
      if (game.skill && game.phase === 'rally' && shot) aim.position.set(Math.max(-0.85, Math.min(0.85, tapped.x)) * 3.45, 0.03, -shotDepth(shot.shot, shot.power));
      else if (game.phase === 'rally') aim.position.set(Math.max(-3.7, Math.min(3.7, tapped.x * 3.45)), 0.03, -(tapped.y < 0 ? 9.4 + tapped.y * 3.2 : 9.4 + tapped.y * 1.25));
      else aim.position.set((game.score.deuceSide ? -1 : 1) * 2.05 + tapped.x * 1.6, 0.03, -5.55);
    }
    markAge += dt;
    mark.visible = markAge < 1.6;
    if (mark.visible) {
      mark.scale.setScalar(1 + markAge * 0.7);
      (mark.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - markAge / 1.6);
    }
  };

  const drawBall = () => {
    ball.visible = game.ballLive;
    trail.visible = view.path && game.ballLive && game.phase !== 'toss';
    if (!game.ballLive) {
      history.length = 0;
      return;
    }
    // 刻みの間を補い、球が近づいてゆっくりになってもなめらかに動かす
    const lag = game.phase === 'rally' ? game.lag : 0;
    if (impact.hold > 0) ball.position.copy(impact.at);
    else ball.position.set(...game.ball.p).addScaledVector(V.set(...game.ball.v), lag);
    // 遠くの球が見えなくならないよう、離れるほどわずかに大きくする
    ball.scale.setScalar(1 + Math.max(0, camera.position.distanceTo(ball.position) - 8) * 0.045 + (game.simple ? 0.5 : 0));
    history.unshift({ p: ball.position.clone(), t: clock });
    while (history.length > 2 && clock - history[history.length - 2].t > TRAIL * TRAIL_GAP) history.pop();
    let n = 0;
    for (let i = 0; i < TRAIL; i++) {
      const when = clock - i * TRAIL_GAP;
      while (n < history.length - 2 && history[n + 1].t > when) n++;
      const [a, b] = [history[n], history[Math.min(n + 1, history.length - 1)]];
      const p = a.t > b.t ? V.copy(a.p).lerp(b.p, Math.max(0, Math.min(1, (a.t - when) / (a.t - b.t)))) : a.p;
      const s = BALL_RADIUS * 0.95 * (1 - i / TRAIL) * ball.scale.x;
      trail.setMatrixAt(i, M.makeScale(s, s, s).setPosition(p));
    }
    trail.instanceMatrix.needsUpdate = true;
  };

  const drawImpact = (dt: number) => {
    impact.age += dt;
    const k = impact.age / FLASH;
    flashRing.visible = sparks.visible = k < 1;
    if (k >= 1) return;
    const spread = 1 - (1 - k) ** 3;
    flashRing.position.copy(impact.at);
    flashRing.quaternion.copy(camera.quaternion);
    flashRing.scale.setScalar(0.12 + (0.25 + 0.4 * impact.force) * spread);
    flashRing.material.opacity = sparks.material.opacity = 0.9 * (1 - k);
    for (let i = 0; i < SPARKS; i++) {
      // 打ち出す向きを軸に、円すい状に散らす
      const a = (i / SPARKS) * Math.PI * 2 + impact.time;
      const r = (0.3 + 0.5 * impact.force) * spread * (i % 2 ? 1 : 0.65);
      const s = 0.018 * (1 - k) * (0.6 + impact.force);
      M.makeScale(s, s, s).setPosition(impact.at.x + Math.cos(a) * r, impact.at.y + Math.sin(a) * r, impact.at.z - r * 0.6);
      sparks.setMatrixAt(i, M);
    }
    sparks.instanceMatrix.needsUpdate = true;
  };
  const strikeEffect = (e: Extract<GameEvent, { type: 'hit' }>) => {
    (trail.material as THREE.MeshBasicMaterial).color.set(TRAIL_COLORS[e.shot]);
    history.length = 0;
    if (e.side !== 0) return;
    impact.force = Math.min(1, Math.max(0.15, (e.speed - 50) / 120) * (0.4 + 0.6 * e.quality) + (e.just ? 0.2 : 0));
    impact.at.set(...e.at);
    impact.time = e.shot === 'serve' ? game.serveAt : game.fighters[0].swing?.at ?? game.time;
    impact.hold = 0.03 + 0.04 * impact.force;
    impact.age = 0;
    const color = e.just ? '#fff27a' : TRAIL_COLORS[e.shot];
    flashRing.material.color.set(color);
    sparks.material.color.set(color);
  };

  let raf = 0;
  let last = performance.now();
  let fps = 60;
  let report = 0;
  let told = false;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const real = Math.min(0.25, (now - last) / 1000);
    last = now;
    const dt = Math.min(real, 1 / 20);
    clock += dt;
    dress();
    if (real > 0) fps += (1 / real - fps) * 0.05;
    if (lab.active) {
      flashRing.visible = sparks.visible = ball.visible = trail.visible = ring.visible = core.visible = aim.visible = mark.visible = cue.visible = dots.visible = false;
      drawLab(dt);
      athletes.forEach((a) => a.setSkeleton(lab.skeleton));
    } else {
      athletes.forEach((a) => a.setSkeleton(false));
      athletes[1].group.visible = true;
      if (impact.hold > 0) impact.hold -= dt;
      else game.update(dt);
      const events = game.events;
      if (events.length) {
        game.events = [];
        for (const e of events) {
          if (e.type === 'bounce') { mark.position.set(e.x, 0.012, e.z); markAge = 0; }
          if (e.type === 'hit') {
            rigs[e.side === 0 ? 1 : 0].splitStep();
            strikeEffect(e);
            // 長いラリーでは客席が沸いていく
            cheer = Math.max(cheer, Math.min(0.5, (e.rally - 7) * 0.05));
          }
          if (e.type === 'beat') pulse = 1;
          if (e.type === 'point') cheer = 0.4 + 0.8 * e.excite;
          if (e.type === 'over') cheer = 1.6;
        }
        onEvents(events);
      }
      drawFighter(0, dt);
      drawFighter(1, dt);
      drawCamera(dt);
      drawBall();
      drawImpact(dt);
      drawGuides(dt);
    }
    cheer = Math.max(0, cheer - dt * 0.55);
    if (!options.reducedMotion) stadium.update(clock, cheer);
    // 遅い端末では解像度を下げて動きを優先する。大きさを変えると画面が消えるので描画の前に行う
    if (fps < 40 && scaleDown > 0.55) {
      slowSince += real;
      if (slowSince > 2.5) { scaleDown *= 0.8; slowSince = 0; resize(); }
    } else slowSince = 0;
    renderer.render(scene, camera);
    report += real;
    // 「いま！」の合図は、定期の更新を待たずに出す
    if (report > 0.1 || game.tapNow !== told) { report = 0; told = game.tapNow; onFrame(fps); }
  };
  const lost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    onError('3D 描画が中断されました。');
  };
  canvas.addEventListener('webglcontextlost', lost);
  raf = requestAnimationFrame(frame);

  return {
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
          o.geometry.dispose();
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
            m.dispose();
          }
        }
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      sun.shadow.map?.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
