import * as T from "three";
import type { VehicleId } from "./vehicles";
import { COLORS as C } from "./track";
export const material = (color: string, emissive = false) =>
  new T.MeshStandardMaterial({
    color,
    roughness: 0.55,
    metalness: 0.2,
    ...(emissive ? { emissive: color, emissiveIntensity: 0.85 } : {}),
  });
export function ellipsoid(
  parent: T.Object3D,
  mat: T.Material,
  scale: number[],
  pos: number[],
  detail = 12,
) {
  const mesh = new T.Mesh(new T.SphereGeometry(1, detail, 8), mat);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.position.set(pos[0], pos[1], pos[2]);
  parent.add(mesh);
  return mesh;
}
export function box(
  parent: T.Object3D,
  mat: T.Material,
  size: number[],
  pos: number[],
) {
  const mesh = new T.Mesh(
    new T.BoxGeometry(...(size as [number, number, number])),
    mat,
  );
  mesh.position.set(...(pos as [number, number, number]));
  parent.add(mesh);
  return mesh;
}
// Lofted, flat-shaded bodywork gives the vehicles real shoulders and a tapered nose.
function bodyPanel(parent: T.Object3D, mat: T.Material, rings: number[][]) {
  const vertices: number[] = [], indices: number[] = [];
  rings.forEach(([z, width, bottom, top]) => {
    vertices.push(-width, bottom, z, width, bottom, z,
      width * 0.82, top, z, -width * 0.82, top, z);
  });
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < 4; i++) {
    const a = r * 4 + i, b = r * 4 + (i + 1) % 4;
    indices.push(a, b, b + 4, a, b + 4, a + 4);
  }
  const end = (rings.length - 1) * 4;
  indices.push(0, 2, 1, 0, 3, 2, end, end + 1, end + 2, end, end + 2, end + 3);
  const indexed = new T.BufferGeometry();
  indexed.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  indexed.setIndex(indices);
  const geometry = indexed.toNonIndexed();
  indexed.dispose();
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, mat);
  parent.add(mesh);
  return mesh;
}
export function kart(color: string, vehicle: VehicleId = "neon") {
  const root = new T.Group();
  const hull = new T.MeshStandardMaterial({color, metalness: 0.65, roughness: 0.28});
  const dark = material(C.deep), chrome = material(C.metal);
  const glow = material(vehicle === 'deepsea' ? C.gold : C.cyan, true);
  const tailLight = material(C.red, true), headLight = material(C.white, true);
  const glass = new T.MeshStandardMaterial({color: C.dark, metalness: 0.8, roughness: 0.12});
  const heavy = vehicle === 'deepsea';
  const wide = vehicle === 'manta' ? 1.2 : heavy ? 1.04 : vehicle === 'neon' ? 0.42 : 0.8;
  const profiles: Record<VehicleId, number[][]> = {
    manta: [[-1.6, .6, .38, .65], [-.7, 1.15, .35, .72], [.4, 1.2, .32, .57], [1.6, .36, .34, .43]],
    prototype: [[-1.65, .9, .4, .85], [-.5, .85, .35, .82], [.65, .66, .34, .63], [1.8, .68, .32, .49]],
    shark: [[-1.55, .92, .38, .84], [-.65, .82, .34, .85], [.6, .58, .31, .57], [1.95, .12, .34, .38]],
    deepsea: [[-1.45, 1.0, .4, 1.05], [-.65, 1.04, .35, 1.18], [.8, 1.04, .35, .98], [1.5, .85, .4, .82]],
    neon: [[-1.55, .47, .35, .75], [-.6, .42, .32, .66], [.6, .28, .32, .56], [1.8, .18, .34, .4]],
  };
  bodyPanel(root, hull, profiles[vehicle]);
  bodyPanel(root, dark, [[-1.6, wide, .28, .35], [.8, wide, .26, .33], [1.78, vehicle === 'neon' ? .22 : .73, .29, .35]]);
  if (vehicle === 'neon') {
    box(root, dark, [.5, .1, .7], [0, .72, -.2]);
    const hoop = new T.Mesh(new T.TorusGeometry(.3, .055, 6, 12, Math.PI), chrome);
    hoop.position.set(0, .85, -.52); root.add(hoop);
    box(root, glass, [.48, .22, .07], [0, .84, .24]);
    for (const x of [-.72, .72]) {
      bodyPanel(root, hull, [[-.85, .24, .4, .64], [-.2, .27, .38, .65], [.5, .16, .36, .49]]).position.x = x;
      for (const z of [-.95, .95]) {
        const arm = box(root, chrome, [.85, .06, .06], [x / 1.5, .4, z]);
        arm.rotation.y = Math.sign(x) * .2;
      }
    }
    box(root, hull, [2.35, .08, .3], [0, .35, 1.65]);
  } else if (vehicle === 'manta') {
    ellipsoid(root, glass, [.37, .3, .85], [0, .8, .15], 20);
    for (const side of [-1, 1]) {
      const wing = bodyPanel(root, hull, [[-1.5, .12, .4, .48], [-.6, .53, .4, .58], [.55, .5, .35, .47], [1.2, .06, .34, .4]]);
      wing.position.x = side * .95; wing.rotation.z = side * -.12;
      box(root, glow, [.045, .05, 1.65], [side * 1.4, .52, -.25]);
    }
  } else {
    bodyPanel(root, glass, [[-.85, heavy ? .67 : .38, .8, .9], [-.5, heavy ? .65 : .37, .8, heavy ? 1.55 : 1.2],
      [.2, heavy ? .61 : .32, .73, heavy ? 1.55 : 1.17], [.9, heavy ? .5 : .23, .65, heavy ? 1.12 : .67]]);
    box(root, hull, [heavy ? .15 : .08, .05, .7], [0, heavy ? 1.58 : 1.23, -.15]);
  }
  for (const side of [-1, 1]) {
    box(root, dark, [0.06, 0.25, 0.65], [side * wide, 0.65, -0.35]);
    box(root, glow, [0.045, 0.045, 1.9], [side * 0.96, 0.43, 0]);
    for (let i = 0; i < 3; i++) box(root, chrome, [0.055, 0.22, 0.035], [side * (wide + 0.04), 0.65, -0.6 + i * 0.2]);
    // Separate sculpted fenders instead of a round shell.
    if (vehicle === 'prototype' || heavy) {
      const fender = bodyPanel(root, hull, [[-1.35, 0.29, 0.62, 0.79], [-0.85, 0.35, 0.65, heavy ? 1.05 : 0.94],
        [0.9, 0.31, 0.61, 0.85], [1.48, 0.2, 0.48, 0.59]]);
      fender.position.x = side * 0.93;
    }
    box(root, headLight, [0.42, 0.055, 0.07], [side * 0.57, 0.57, 1.55]);
    box(root, tailLight, [0.55, 0.06, 0.045], [side * 0.58, 0.76, -1.52]);
    for (const z of [-0.95, 0.95]) {
      const axleHeight = heavy ? 0.52 : 0.43;
      const outerRim = heavy ? 1.31 : 1.24;
      const wheel = new T.Mesh(new T.CylinderGeometry(heavy ? 0.52 : 0.43, heavy ? 0.52 : 0.43, heavy ? 0.46 : 0.34, 20), dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.06, axleHeight, z); root.add(wheel);
      const rim = new T.Mesh(new T.TorusGeometry(0.28, 0.035, 6, 16), chrome);
      rim.rotation.y = Math.PI / 2; rim.position.set(side * outerRim, axleHeight, z); root.add(rim);
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * 2 / 5;
        const spoke = box(root, chrome, [0.04, 0.26, 0.045], [side * (outerRim + 0.005), axleHeight + Math.cos(angle) * 0.13, z + Math.sin(angle) * 0.13]);
        spoke.rotation.x = angle;
      }
      const hub = new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 0.04, 12), glow);
      hub.rotation.z = Math.PI / 2; hub.position.set(side * (outerRim + 0.02), axleHeight, z); root.add(hub);
    }
  }
  if (vehicle === 'prototype' || vehicle === 'neon') {
    const height = vehicle === 'prototype' ? 1.48 : 1.12;
    for (const x of [-.65, .65]) box(root, dark, [.07, height - .65, .15], [x, (height + .65) / 2, -1.4]);
    for (const y of [height, height - .18]) box(root, hull, [2.4, .065, .34], [0, y, -1.45]);
    for (const x of [-1.17, 1.17]) box(root, dark, [.06, .36, .5], [x, height - .1, -1.45]);
  } else if (vehicle === 'shark') {
    for (const side of [-1, 1]) {
      const blade = box(root, hull, [1.15, .07, .4], [side * .72, .92, -1.2]);
      blade.rotation.y = side * .5;
      for (let i = 0; i < 3; i++) {
        const gill = box(root, glow, [.05, .24, .045], [side * .82, .7, -.6 + i * .21]);
        gill.rotation.x = -.35;
      }
    }
  } else if (heavy) {
    box(root, chrome, [2.3, .2, .25], [0, .5, 1.65]);
    for (const x of [-.7, .7]) {
      box(root, dark, [.4, .45, .75], [x, 1.2, -1.05]);
      box(root, glow, [.3, .06, .06], [x, 1.4, -1.45]);
    }
  }
  for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) box(root, dark, [0.045, 0.22, 0.55], [x, 0.35, -1.48]);
  if (vehicle === 'shark') {
    const fin = bodyPanel(root, hull, [[-1.3, 0.035, 0.82, 0.9], [-0.6, 0.035, 0.86, 1.67], [0.1, 0.035, 0.85, 0.94]]);
    fin.name = 'shark-fin';
  }
  if (heavy) for (const x of [-0.7, 0.7]) {
    box(root, chrome, [0.13, 0.16, 2.7], [x, 1.02, 0]);
    ellipsoid(root, material(C.gold, true), [0.17, 0.17, 0.09], [x, 1.13, 1.33]);
  }
  if (vehicle === 'prototype') {
    for (const x of [-.13, .13]) {
      const stripe = box(root, material(C.blue), [.12, .03, .87], [x, .56, 1.18]);
      stripe.rotation.x = .12;
    }
  }
  const jets = new T.Group();
  for (const x of [-0.5, 0.5]) {
    const nozzle = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, 0.3, 12), chrome);
    nozzle.rotation.x = Math.PI / 2; nozzle.position.set(x, 0.53, -1.63); root.add(nozzle);
    ellipsoid(jets, glow, [0.13, 0.13, 0.65], [x, 0.53, -1.98]);
  }
  jets.visible = false; root.add(jets);
  const bubble = new T.Mesh(new T.SphereGeometry(2, 20, 12), new T.MeshBasicMaterial({color:C.cyan, transparent:true, opacity:0.16, wireframe:true}));
  bubble.position.y = 0.8; bubble.visible = false; root.add(bubble);
  const shadow = new T.Mesh(new T.CircleGeometry(1.5, 20), new T.MeshBasicMaterial({color:C.deep, transparent:true, opacity:0.32, depthWrite:false}));
  shadow.rotation.x = -Math.PI / 2; shadow.scale.y = 1.55; shadow.position.y = 0.025; root.add(shadow);
  return {root, jets, bubble};
}
export function turtle() {
  const root = new T.Group(),
    shell = material(C.green),
    body = material(C.sand);
  ellipsoid(root, shell, [2.1, 0.85, 2.8], [0, 0, 0]);
  ellipsoid(root, body, [1.9, 0.25, 2.5], [0, -0.3, 0]);
  ellipsoid(root, body, [0.65, 0.5, 0.9], [0, 0, 3]);
  for (const x of [-0.3, 0.3])
    ellipsoid(root, material(C.deep), [0.1, 0.12, 0.12], [x, 0.25, 3.6]);
  const fins: T.Mesh[] = [];
  for (const side of [-1, 1]) {
    const fin = ellipsoid(root, body, [2, 0.14, 0.75], [side * 2, -0.2, 0.8]);
    fin.rotation.y = side * 0.45;
    fins.push(fin);
    ellipsoid(root, body, [0.9, 0.12, 0.5], [side * 1.6, -0.2, -2]);
  }
  // Shell plates are raised, not an external texture dependency.
  for (let i = -1; i <= 1; i++)
    ellipsoid(
      root,
      material(C.rock),
      [0.67, 0.1, 0.65],
      [0, 0.79 - Math.abs(i) * 0.08, i * 1.2],
      6,
    );
  return { root, fins };
}
export function whale() {
  const root = new T.Group(),
    skin = material(C.blue),
    belly = material(C.white);
  ellipsoid(root, skin, [5.7, 5, 17], [0, 0, 0], 24);
  ellipsoid(root, belly, [4.8, 1.3, 12], [0, -3.7, 2]);
  ellipsoid(root, skin, [2.8, 2.1, 8], [0, 0.5, -16]);
  const tail = new T.Group();
  tail.position.set(0, 1, -23);
  root.add(tail);
  for (const side of [-1, 1]) {
    const fluke = ellipsoid(tail, skin, [6, 0.7, 2.5], [side * 4, 0, 0]);
    fluke.rotation.y = side * 0.25;
    const fin = ellipsoid(root, skin, [1.5, 0.6, 8], [side * 6, -1, -1]);
    fin.rotation.y = -side * 0.55;
    ellipsoid(root, material(C.deep), [0.25, 0.35, 0.25], [side * 4.8, 0, 9]);
  }
  return { root, tail };
}
export function jelly() {
  const root = new T.Group();
  const dome = new T.Mesh(
    new T.SphereGeometry(2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    new T.MeshBasicMaterial({
      color: C.purple,
      transparent: true,
      opacity: 0.43,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  root.add(dome);
  ellipsoid(root, material(C.pink, true), [0.6, 0.45, 0.6], [0, 0.1, 0]);
  const tentacles: T.Line[] = [];
  for (let j = 0; j < 7; j++) {
    const angle = (j / 7) * Math.PI * 2;
    const pts = Array.from(
      { length: 12 },
      (_, i) =>
        new T.Vector3(
          Math.cos(angle) * 1.4 + Math.sin(i * 0.8 + j) * 0.25,
          -i * 0.6,
          Math.sin(angle) * 1.4,
        ),
    );
    const line = new T.Line(
      new T.BufferGeometry().setFromPoints(pts),
      new T.LineBasicMaterial({
        color: C.purple,
        transparent: true,
        opacity: 0.65,
      }),
    );
    root.add(line);
    tentacles.push(line);
  }
  return { root, tentacles };
}
