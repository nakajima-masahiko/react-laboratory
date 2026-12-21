import * as THREE from 'three';
import { TAU, V, createRandom, lerp, material, mesh } from './util';

/** スズメが降りる場所。points は3羽分の足元の位置 */
export interface PerchSite { type: 'bench' | 'fence' | 'ground'; points: THREE.Vector3[]; center: THREE.Vector3 }

function tileTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#ece4d6'; g.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 16; k++) { g.fillStyle = k % 3 ? 'rgba(120,90,60,.04)' : 'rgba(255,255,255,.25)'; g.fillRect((k % 4) * 64, Math.floor(k / 4) * 64, 64, 64); }
    g.strokeStyle = '#cdbfa9'; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.stroke();
      g.beginPath(); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 7);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** 芝生・タイルの広場・木・花・ベンチ・柵を置き、スズメの止まり場所を返す */
export function buildPark(scene: THREE.Scene): PerchSite[] {
  const rnd = createRandom(11);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), material(0x9ccb86, { roughness: 1 }));
  grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; scene.add(grass);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(7.2, 72), new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: 0.95 }));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.002; plaza.receiveShadow = true; scene.add(plaza);
  const rim = new THREE.Mesh(new THREE.RingGeometry(7.2, 7.45, 72), material(0xb9a98f, { roughness: 1 }));
  rim.rotation.x = -Math.PI / 2; rim.position.y = 0.003; scene.add(rim);

  const trunk = material(0x8a6a4f, { roughness: 1 });
  const leaves = [0x6fb57a, 0x82c48a, 0x5ea36d].map(c => material(c, { roughness: 0.9, flatShading: true }));
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * TAU + rnd() * 0.2, r = 9 + rnd() * 4.5, s = 0.8 + rnd() * 0.6;
    const tree = new THREE.Group();
    const stem = mesh(new THREE.CylinderGeometry(0.09 * s, 0.13 * s, 1.2 * s, 8), trunk);
    stem.position.y = 0.6 * s; tree.add(stem);
    for (let k = 0; k < 3; k++) {
      const leaf = mesh(new THREE.IcosahedronGeometry((0.75 - k * 0.15) * s, 0), leaves[(i + k) % 3]);
      leaf.position.set((rnd() - 0.5) * 0.4 * s, (1.45 + k * 0.5) * s, (rnd() - 0.5) * 0.4 * s);
      tree.add(leaf);
    }
    tree.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    scene.add(tree);
  }
  const petals = [0xff8fa8, 0xffd46b, 0xffffff, 0xb89cff].map(c => material(c, { roughness: 0.8 }));
  for (let i = 0; i < 70; i++) {
    const a = rnd() * TAU, r = 7.8 + rnd() * 1.2;
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.05 + rnd() * 0.03, 6, 5), petals[i % 4]);
    flower.position.set(Math.sin(a) * r, 0.06, Math.cos(a) * r);
    scene.add(flower);
  }

  const sites: PerchSite[] = [];
  const wood = material(0xa8743f, { roughness: 0.85 }), iron = material(0x2d2d33, { roughness: 0.5 }), fenceWood = material(0xc49a6c, { roughness: 0.9 });
  const bench = (a: number, r: number) => {
    const g = new THREE.Group();
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0) => {
      const o = mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; o.receiveShadow = true; g.add(o);
    };
    for (const z of [-0.12, 0, 0.12]) box(1.5, 0.03, 0.1, wood, 0, 0.45, z);
    box(1.5, 0.09, 0.03, wood, 0, 0.6, -0.21, -0.12); box(1.5, 0.09, 0.03, wood, 0, 0.76, -0.23, -0.12);
    for (const x of [-0.66, 0.66]) {
      box(0.05, 0.45, 0.05, iron, x, 0.225, 0.15); box(0.05, 0.82, 0.05, iron, x, 0.41, -0.2, -0.08);
      box(0.05, 0.05, 0.42, iron, x, 0.43, -0.02); box(0.045, 0.03, 0.4, iron, x, 0.62, -0.02);
    }
    g.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); g.rotation.y = a + Math.PI;
    scene.add(g); g.updateMatrixWorld();
    sites.push({ type: 'bench', points: [-0.3, 0, 0.3].map(x => g.localToWorld(V(x, 0.81, -0.235))), center: g.position.clone() });
  };
  bench(2.2, 6.5); bench(3.75, 6.5); bench(5.3, 6.5);

  const radius = 7.85, a0 = 0.15, a1 = 1.75, spans = 11, posts: THREE.Vector3[] = [];
  for (let i = 0; i <= spans; i++) {
    const a = lerp(a0, a1, i / spans), p = V(Math.sin(a) * radius, 0, Math.cos(a) * radius);
    posts.push(p);
    const post = mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), fenceWood); post.position.set(p.x, 0.5, p.z); post.rotation.y = a; scene.add(post);
    const cap = mesh(new THREE.ConeGeometry(0.065, 0.07, 4), fenceWood); cap.position.set(p.x, 1.035, p.z); cap.rotation.y = a + Math.PI / 4; scene.add(cap);
  }
  for (let i = 0; i < spans; i++) {
    const A = posts[i], B = posts[i + 1], mid = A.clone().lerp(B, 0.5), length = A.distanceTo(B), angle = Math.atan2(B.x - A.x, B.z - A.z);
    for (const y of [0.45, 0.85]) { const rail = mesh(new THREE.BoxGeometry(0.05, 0.07, length), fenceWood); rail.position.set(mid.x, y, mid.z); rail.rotation.y = angle; scene.add(rail); }
  }
  for (const k of [3, 7]) {
    const A = posts[k], B = posts[k + 1];
    sites.push({ type: 'fence', points: [0.3, 0.5, 0.7].map(t => A.clone().lerp(B, t).setY(0.885)), center: A.clone().lerp(B, 0.5) });
  }
  const ga = 0.95;
  sites.push({ type: 'ground', points: [-0.25, 0, 0.22].map(d => V(Math.sin(ga + d / 6.9) * 6.9, 0.003, Math.cos(ga + d / 6.9) * 6.9)), center: V(Math.sin(ga) * 6.9, 0, Math.cos(ga) * 6.9) });
  return sites;
}
