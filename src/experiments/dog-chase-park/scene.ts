import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createVisitor } from './visitor';
import { createDog } from './dog';
import { buildPark } from './environment';
import { createRig } from './rig';
import type { Rig } from './rig';
import { createSparrows } from './sparrows';
import { D2R, V, clamp, createFigureEight } from './util';
import { JOG_PHASES, WALK_PHASES, createWoman, rockerOffset } from './woman';
import type { GaitMode, WomanPose } from './woman';

export type { GaitMode };
/** UI から毎フレーム読まれる指示 */
export interface ParkCommands { mode: GaitMode; skeleton: boolean; slow: boolean; follow: boolean; useModel: boolean }
export interface HudData { gait: string; phase: string; knee: number; hip: number; pelvis: number }
export type ModelStatus = { state: 'loading'; progress: number } | { state: 'ready' } | { state: 'failed' };
export interface ParkCallbacks { hud: (data: HudData) => void; model: (status: ModelStatus) => void }

/** 公園のシーンを host に作り、片付け用の関数を返す */
export function mountPark(host: HTMLDivElement, commands: ParkCommands, callbacks: ParkCallbacks, modelUrl: string): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.className = 'dog-chase-park__canvas';
  canvas.setAttribute('aria-label', 'イヌを追いかける女性、公園を散歩する女性とスズメの3Dシーン');
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfe3f2);
  scene.fog = new THREE.Fog(0xbfe3f2, 14, 36);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x88a878, 0.8 * Math.PI));
  const sun = new THREE.DirectionalLight(0xfff6e8, 0.85 * Math.PI);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 20 });
  scene.add(sun, sun.target);

  const path = createFigureEight();
  const sites = buildPark(scene);
  const woman = createWoman(scene, path);
  const visitor = createVisitor(scene, path);
  const dog = createDog(scene, path);
  const sparrows = createSparrows(scene, sites);
  woman.place(0); dog.place(2);

  /* 骨格表示（関節を結ぶ線と、接地中の足の印） */
  const SEGMENTS = 30;
  const lineGeometry = new THREE.BufferGeometry(); lineGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEGMENTS * 6), 3));
  const lines = new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({ color: 0xe8174f, depthTest: false })); lines.renderOrder = 10;
  const dotGeometry = new THREE.BufferGeometry(); dotGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEGMENTS * 3), 3));
  const dots = new THREE.Points(dotGeometry, new THREE.PointsMaterial({ color: 0x2f3a63, size: 0.035, depthTest: false })); dots.renderOrder = 11;
  const skeleton = new THREE.Group(); skeleton.add(lines, dots); skeleton.visible = false; woman.root.add(skeleton);
  const footMarks = woman.legs.map(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.09, 24), new THREE.MeshBasicMaterial({ color: 0xff6f8a }));
    m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m;
  });
  const translucent: THREE.Material[] = [...woman.materials];

  function drawSkeleton(pose: WomanPose) {
    const lineArray = lineGeometry.attributes.position.array as Float32Array, dotArray = dotGeometry.attributes.position.array as Float32Array;
    let n = 0, m = 0;
    const segment = (p: THREE.Vector3, q: THREE.Vector3) => { lineArray.set([p.x, p.y, p.z, q.x, q.y, q.z], n); n += 6; };
    const dot = (p: THREE.Vector3) => { dotArray.set([p.x, p.y, p.z], m); m += 3; };
    woman.legs.forEach((leg, i) => {
      const ball = leg.ankle.clone().add(V(0, -0.06, 0.115).applyEuler(leg.foot.rotation));
      segment(pose.pelvis, leg.hip); segment(leg.hip, leg.knee); segment(leg.knee, leg.ankle); segment(leg.ankle, ball);
      [leg.hip, leg.knee, leg.ankle, ball].forEach(dot);
      const [shoulder, elbow, wrist] = pose.arms[i];
      segment(pose.spine[3], shoulder); segment(shoulder, elbow); segment(elbow, wrist); [shoulder, elbow, wrist].forEach(dot);
    });
    for (let k = 0; k < 3; k++) segment(pose.spine[k], pose.spine[k + 1]);
    segment(pose.spine[3], pose.neckBase); segment(pose.neckBase, pose.headPos);
    pose.spine.forEach(dot); dot(pose.neckBase); dot(pose.headPos);
    lineGeometry.setDrawRange(0, n / 3); dotGeometry.setDrawRange(0, m / 3);
    lineGeometry.attributes.position.needsUpdate = true; dotGeometry.attributes.position.needsUpdate = true;
    lineGeometry.computeBoundingSphere(); dotGeometry.computeBoundingSphere();
    woman.legs.forEach((leg, i) => {
      footMarks[i].visible = leg.stance;
      if (leg.stance) { const w = leg.anchor.clone().addScaledVector(leg.forward, rockerOffset(leg.pitch)); footMarks[i].position.set(w.x, 0.006, w.z); }
    });
  }

  /* リポジトリのモデル。読み込めないときは簡易モデルのまま */
  let rig: Rig | null = null, rigVisible = false, disposed = false;
  const showRig = (on: boolean) => { rigVisible = on && !!rig; if (rig) rig.model.visible = rigVisible; woman.parts.forEach(p => { p.visible = !rigVisible; }); };
  callbacks.model({ state: 'loading', progress: 0 });
  new GLTFLoader().load(modelUrl, gltf => {
    if (disposed) return;
    try {
      visitor.install(gltf.scene);
      rig = createRig(gltf.scene, woman.root);
      translucent.push(...rig.materials);
      applySkeleton(skeletonOn, true);
      showRig(commands.useModel);
      callbacks.model({ state: 'ready' });
    } catch (error) { console.error(error); rig = null; showRig(false); callbacks.model({ state: 'failed' }); }
  }, event => { if (event.total) callbacks.model({ state: 'loading', progress: event.loaded / event.total }); }, error => { console.error(error); callbacks.model({ state: 'failed' }); });

  let skeletonOn = false;
  function applySkeleton(on: boolean, force = false) {
    if (on === skeletonOn && !force) return;
    skeletonOn = on; skeleton.visible = on; footMarks.forEach(m => { m.visible = false; });
    translucent.forEach(m => { m.transparent = on; m.opacity = on ? 0.3 : 1; m.depthWrite = !on; m.needsUpdate = true; });
  }

  /* カメラ：ドラッグで回転、ピンチ・ホイールで拡大 */
  const view = { theta: 0.9, phi: 0.25, radius: 5.2, target: V(0, 0.85, 0), follow: true };
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  const onDown = (e: PointerEvent) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.style.cursor = 'grabbing'; };
  const onMove = (e: PointerEvent) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (pointers.size === 1) { view.theta -= (e.clientX - p.x) * 0.006; view.phi = clamp(view.phi + (e.clientY - p.y) * 0.004, 0.02, 1.25); }
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) view.radius = clamp(view.radius * pinch / d, 1.4, 16);
      pinch = d;
    }
  };
  const onUp = (e: PointerEvent) => { pointers.delete(e.pointerId); pinch = 0; canvas.style.cursor = 'grab'; };
  const onWheel = (e: WheelEvent) => { e.preventDefault(); view.radius = clamp(view.radius * (1 + e.deltaY * 0.001), 1.4, 16); };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize); observer.observe(host); resize();

  let hudTimer = 0, blinkTimer = 0, last = performance.now(), frame = 0;
  function step(dt: number) {
    visitor.step(dt, commands.useModel);
    const gap = dog.step(dt, woman.state.distance, woman.root.position);
    sparrows.step(dt, woman.root.position, dog.root.position);
    const pose = woman.step(dt, commands.mode, { gap, waiting: !dog.state.running && gap < 2.6, position: dog.root.position });
    if (rig && rigVisible) {
      try { rig.drive(pose, woman.legs, woman.state.smile, woman.state.open); }
      catch (error) { console.error(error); rig = null; showRig(false); callbacks.model({ state: 'failed' }); }
    }
    if (skeletonOn) drawSkeleton(pose);
    hudTimer += dt;
    if (hudTimer > 0.1 / (commands.slow ? 4 : 1)) {
      hudTimer = 0;
      const leg = woman.legs[0], jog = woman.state.blend > 0.5;
      const knee = Math.acos(clamp(leg.knee.clone().sub(leg.hip).normalize().dot(leg.ankle.clone().sub(leg.knee).normalize()), -1, 1)) / D2R;
      const hip = Math.atan2(leg.thighDir.z, -leg.thighDir.y) / D2R;
      const phase = (jog ? JOG_PHASES : WALK_PHASES).find(x => leg.ph < x[0])?.[1] ?? '';
      callbacks.hud({ gait: jog ? '小走り' : '歩き', phase, knee, hip, pelvis: woman.state.pelvisHeight * 1000 });
    }
    const mid = woman.root.position.clone().lerp(dog.root.position, 0.5);
    sun.position.copy(mid).add(V(3, 7, 2)); sun.target.position.copy(mid);
  }

  function loop(now: number) {
    const raw = Math.min(0.05, (now - last) / 1000); last = now;
    applySkeleton(commands.skeleton);
    if (rig && commands.useModel !== rigVisible) showRig(commands.useModel);
    if (commands.follow !== view.follow) { view.follow = commands.follow; if (!view.follow) view.radius = Math.max(view.radius, 11); }
    blinkTimer += raw;
    woman.face.material.map = blinkTimer % 4.3 < 0.12 ? woman.face.closed : woman.face.open;
    step(raw * (commands.slow ? 0.25 : 1));
    const want = view.follow ? woman.root.position.clone().lerp(dog.root.position, 0.4).add(V(0, 0.7, 0)) : V(0, 0.6, 0);
    view.target.lerp(want, Math.min(1, raw * 4));
    camera.position.set(
      view.target.x + view.radius * Math.sin(view.theta) * Math.cos(view.phi),
      view.target.y + view.radius * Math.sin(view.phi),
      view.target.z + view.radius * Math.cos(view.theta) * Math.cos(view.phi),
    );
    camera.lookAt(view.target);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(loop);
  }
  frame = requestAnimationFrame(loop);

  return () => {
    disposed = true;
    cancelAnimationFrame(frame); observer.disconnect();
    canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
    canvas.removeEventListener('wheel', onWheel);
    const disposedMaterials = new Set<THREE.Material>();
    scene.traverse(o => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments || o instanceof THREE.Points)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (disposedMaterials.has(m)) continue;
        disposedMaterials.add(m);
        for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
        m.dispose();
      }
    });
    visitor.dispose();
    woman.face.open.dispose(); woman.face.closed.dispose();
    renderer.dispose(); canvas.remove();
  };
}
