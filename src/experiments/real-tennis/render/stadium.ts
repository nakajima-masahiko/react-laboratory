/** コート・ネット・観客席。外部画像を使わず、すべてその場で描く */
import * as THREE from 'three';
import { COURT, netHeight } from '../game/court';

const COLORS = {
  court: '#2f62a8', around: '#2f7d5b', line: '#f7f9fb', wall: '#16324a', wallTrim: '#0f2334', net: '#0e1418', band: '#f5f7f8',
  post: '#22343c', stand: '#8b98a5', sky: '#8fc4ee', horizon: '#e5f1f8',
};
const LINE = 0.05;

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  if (c) draw(c);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** ハードコートのざらつき */
function grain(color: string): THREE.CanvasTexture {
  const t = canvasTexture(256, 256, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 256, 256);
    let seed = 11;
    for (let i = 0; i < 9000; i++) {
      seed = (seed * 16807) % 2147483647;
      const x = seed % 256;
      const y = (seed >> 9) % 256;
      c.fillStyle = seed % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
      c.fillRect(x, y, 1.5, 1.5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function addCourt(scene: THREE.Group): void {
  const floor = (w: number, l: number, color: string, y: number) => {
    const map = grain(color);
    map.repeat.set(w / 2.5, l / 2.5);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshStandardMaterial({ map, roughness: 0.92 }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = true;
    scene.add(m);
  };
  floor(60, 80, COLORS.around, -0.02);
  floor(COURT.doublesHalfWidth * 2, COURT.halfLength * 2, COLORS.court, 0);
  const paint = new THREE.MeshStandardMaterial({ color: COLORS.line, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
  const line = (x: number, z: number, w: number, l: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), paint);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.008, z);
    m.receiveShadow = true;
    scene.add(m);
  };
  const L = COURT.halfLength;
  for (const s of [-1, 1]) {
    line(0, s * (L - 0.05), COURT.doublesHalfWidth * 2, 0.1);
    line(0, s * COURT.serviceLine, COURT.halfWidth * 2, LINE);
    line(s * (COURT.halfWidth - LINE / 2), 0, LINE, L * 2);
    line(s * (COURT.doublesHalfWidth - LINE / 2), 0, LINE, L * 2);
    line(0, s * (L - 0.15), LINE, 0.1);
  }
  line(0, 0, LINE, COURT.serviceLine * 2);
}

function addNet(scene: THREE.Group): void {
  const segments = 40;
  const w = COURT.netHalfWidth;
  const strip = (top: (x: number) => number, bottom: (x: number) => number, material: THREE.Material, z = 0) => {
    const g = new THREE.PlaneGeometry(w * 2, 1, segments, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? top(p.getX(i)) : bottom(p.getX(i)));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.position.z = z;
    scene.add(m);
    return m;
  };
  const map = canvasTexture(64, 64, (c) => {
    c.clearRect(0, 0, 64, 64);
    c.strokeStyle = COLORS.net;
    c.lineWidth = 9;
    c.strokeRect(0, 0, 64, 64);
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set((w * 2) / 0.06, 0.95 / 0.06);
  strip((x) => netHeight(x) - 0.05, () => 0, new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  const band = strip(netHeight, (x) => netHeight(x) - 0.06, new THREE.MeshStandardMaterial({ color: COLORS.band, side: THREE.DoubleSide, roughness: 0.9 }), 0.004);
  band.castShadow = true;
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, COURT.netCentre, 0.012), new THREE.MeshStandardMaterial({ color: COLORS.band }));
  strap.position.set(0, COURT.netCentre / 2, 0);
  scene.add(strap);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, COURT.netPost + 0.03, 14), new THREE.MeshStandardMaterial({ color: COLORS.post, metalness: 0.5, roughness: 0.4 }));
    post.position.set(s * w, (COURT.netPost + 0.03) / 2, 0);
    post.castShadow = true;
    scene.add(post);
  }
}

function addWalls(scene: THREE.Group): void {
  const banner = canvasTexture(2048, 128, (c) => {
    c.fillStyle = COLORS.wall;
    c.fillRect(0, 0, 2048, 128);
    c.fillStyle = COLORS.wallTrim;
    c.fillRect(0, 112, 2048, 16);
    c.fillStyle = 'rgba(255,255,255,0.86)';
    c.font = '600 54px "Helvetica Neue", Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    ['REAL TENNIS', 'FORM  LAB', 'REAL TENNIS', 'MOTION  STUDY'].forEach((t, i) => c.fillText(t, 256 + i * 512, 58));
  });
  const wall = (x: number, z: number, length: number, turn: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(length, 1.25, 0.2), [
      ...Array.from({ length: 4 }, () => new THREE.MeshStandardMaterial({ color: COLORS.wall })),
      new THREE.MeshStandardMaterial({ map: banner, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ map: banner, roughness: 0.8 }),
    ]);
    m.position.set(x, 0.625, z);
    m.rotation.y = turn;
    m.receiveShadow = true;
    scene.add(m);
  };
  wall(0, -19.5, 21, 0);
  wall(0, 22.5, 21, 0);
  wall(-10.5, 1.5, 42, Math.PI / 2);
  wall(10.5, 1.5, 42, Math.PI / 2);
}

/** 観客席。1 人 = 胴 + 頭の 2 インスタンス */
function addStands(scene: THREE.Group, dense: boolean): (time: number, cheer: number) => void {
  const concrete = new THREE.MeshStandardMaterial({ color: COLORS.stand, roughness: 0.95 });
  const rows = 9;
  const seats: { x: number; y: number; z: number; turn: number }[] = [];
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const block = (cx: number, cz: number, length: number, turn: number) => {
    for (let r = 0; r < rows; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(length + r * 1.9, 0.62, 0.95), concrete);
      const back = r * 0.95;
      const y = 1.35 + r * 0.55;
      const dx = Math.sin(turn);
      const dz = Math.cos(turn);
      step.position.set(cx + dx * back, y - 0.31, cz + dz * back);
      step.rotation.y = turn;
      step.receiveShadow = true;
      scene.add(step);
      const n = Math.floor((length + r * 1.9) / 0.62);
      for (let i = 0; i < n; i++) {
        if (rnd() > (dense ? 0.8 : 0.45)) continue;
        const a = (i - (n - 1) / 2) * 0.62 + (rnd() - 0.5) * 0.1;
        seats.push({ x: cx + dx * back + Math.cos(turn) * a, y, z: cz + dz * back - Math.sin(turn) * a, turn });
      }
    }
  };
  block(0, -20.4, 21, Math.PI);
  block(0, 23.4, 21, 0);
  block(-11.4, 1.5, 40, -Math.PI / 2);
  block(11.4, 1.5, 40, Math.PI / 2);
  const bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.17, 0.3, 3, 7), new THREE.MeshStandardMaterial({ roughness: 0.95 }), seats.length);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 8, 7), new THREE.MeshStandardMaterial({ roughness: 0.9 }), seats.length);
  const shirts = ['#e8ecef', '#c9d6e2', '#e6b9a6', '#5b7fa6', '#f1e3bd', '#9fb8a4', '#d8646a', '#32455c', '#f7f7f7', '#e0a84f'];
  const skins = ['#f0c8a4', '#d9a57c', '#a9744f', '#7a4e34', '#f3d5ba'];
  const hairs = ['#2b211c', '#5b4030', '#1a1a1d', '#b48a55', '#e9e2d2'];
  const c = new THREE.Color();
  seats.forEach((_, i) => {
    bodies.setColorAt(i, c.set(shirts[Math.floor(rnd() * shirts.length)]));
    heads.setColorAt(i, c.set(rnd() < 0.35 ? hairs[Math.floor(rnd() * hairs.length)] : skins[Math.floor(rnd() * skins.length)]));
  });
  const m = new THREE.Matrix4();
  const place = (time: number, cheer: number) => {
    seats.forEach((s, i) => {
      const hop = cheer * Math.max(0, Math.sin(time * 9 + i * 1.7)) * (i % 3 === 0 ? 0.24 : 0.09);
      bodies.setMatrixAt(i, m.makeTranslation(s.x, s.y + 0.33 + hop, s.z));
      heads.setMatrixAt(i, m.makeTranslation(s.x, s.y + 0.76 + hop, s.z));
    });
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
  };
  place(0, 0);
  bodies.frustumCulled = false;
  heads.frustumCulled = false;
  scene.add(bodies, heads);
  return place;
}

function addFurniture(scene: THREE.Group): void {
  const metal = new THREE.MeshStandardMaterial({ color: '#2c4250', roughness: 0.5, metalness: 0.3 });
  const seat = new THREE.MeshStandardMaterial({ color: '#f0f3f5', roughness: 0.8 });
  const chair = new THREE.Group();
  const bar = (x: number, y: number, z: number, w: number, h: number, d: number, m = metal) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    chair.add(b);
  };
  for (const x of [-0.32, 0.32]) for (const z of [-0.3, 0.3]) bar(x, 0.95, z, 0.05, 1.9, 0.05);
  for (let i = 1; i < 6; i++) bar(0.34, i * 0.32, 0, 0.04, 0.04, 0.6);
  bar(0, 1.92, 0, 0.72, 0.06, 0.66, seat);
  bar(-0.33, 2.3, 0, 0.06, 0.75, 0.66, seat);
  chair.position.set(-6.7, 0, 0);
  scene.add(chair);
  for (const z of [-3.2, 3.2]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 1.9), seat);
    bench.position.set(-8.6, 0.225, z);
    bench.castShadow = true;
    scene.add(bench);
  }
}

export interface Stadium {
  group: THREE.Group;
  update: (time: number, cheer: number) => void;
}

export function createStadium(light: boolean): Stadium {
  const group = new THREE.Group();
  addCourt(group);
  addNet(group);
  addWalls(group);
  addFurniture(group);
  const crowd = addStands(group, !light);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { top: { value: new THREE.Color(COLORS.sky) }, low: { value: new THREE.Color(COLORS.horizon) } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 low; varying vec3 p; void main(){ float h = clamp(normalize(p).y*1.8,0.0,1.0); gl_FragColor = vec4(mix(low,top,h),1.0);\n#include <colorspace_fragment>\n}',
    }),
  );
  group.add(sky);
  let resting = true;
  return {
    group,
    update(time, cheer) {
      // 静かな間は書き換えない
      if (cheer < 0.02 && resting) return;
      resting = cheer < 0.02;
      crowd(time, resting ? 0 : cheer);
    },
  };
}
