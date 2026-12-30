import * as T from 'three';
import type { Kit } from './detail';
const dark = 0x202932,
  rubber = 0x121d29,
  metal = 0x9fa9b0;
export function coach(kit: Kit, fast: boolean, index: number, up: boolean, quality: number) {
  const { parts, round, cube, steel, ball, glass, matte, lit, wheel, hoop } = kit;
  const contact = new T.Mesh(
    new T.PlaneGeometry(19.5, 2.8).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x1d222c, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  contact.position.y = 0.079;
  const root = new T.Group(),
    end = index === 0 ? 1 : index === 3 ? -1 : 0;
  const stripe = fast ? 0xe0411d : 0x008d85;
  const { add, finish, group } = parts(),
    fine = parts(),
    inside = parts(true);
  add(0, 0.85, 0, 19.54, 0.42, 2.82, metal, steel, round);
  for (let k = 0; k < 18; k++) {
    const x = k - 8.5;
    fine.add(x, 3.631, 0, 0.034, 0.008, 2.39, 0x848683);
    for (const side of [-1, 1]) fine.add(x, 3.52, side * 1.418, 0.115, 0.018, 0.012, 0x888d8f);
  }
  add(0, 3.4, 0, 19.59, 0.46, 2.86, metal, steel, round);
  add(0, 3.19, 0, 19.5, 0.25, 2.84, metal, steel);
  add(0, 1.06, 0, 19.5, 0.06, 2.8, 0x917966);
  add(0, 3.03, 0, 19.36, 0.06, 2.6, 0xffdfb9, lit);
  for (const side of [-1, 1]) {
    const z = side * 1.405;
    for (let x = -8; x <= 8; x += 4) {
      for (const y of [1.12, 1.18, 1.7, 1.74, 1.78])
        fine.add(x, y, side * 1.45, 2.46, 0.013, 0.023, 0x84929b, steel);
      const patina = Math.sin(index * 9 + x + side);
      add(x, 1.47, z, 2.5, 0.88, 0.082, patina > 0.4 ? 0xabb2b5 : patina < -0.5 ? 0x979fa4 : metal, steel);
      if (quality > 0)
        for (const k of [-1, 1]) {
          fine.add(x + k * 1.13, 1.787, side * 1.448, 0.032, 0.153 + patina * 0.06, 0.012, 0x85898a, steel);
          fine.add(x + k * 1.125, 2.365, side * 1.458, 0.021, 0.959, 0.031, 0xa2adb2, steel);
        }
      add(x, 1.5, side * 1.452, 2.51, 0.29, 0.024, stripe);
      add(x, 1.29, side * 1.452, 2.51, 0.057, 0.023, stripe);
      add(x, 2.98, z, 2.5, 0.26, 0.086, metal, steel);
      for (const k of [-1, 1]) {
        add(x + k * 1.19, 2.34, z, 0.13, 1.13, 0.087, dark, matte, round);
        add(x + k * 1.235, 2.1, side * 1.451, 0.025, 2.12, 0.02, metal, steel);
      }
      add(x, 2.37, z, 2.28, 0.99, 0.036, 0x517d90, glass);
      for (const y of [1.875, 2.65, 2.87]) add(x, y, z, 2.34, 0.048, 0.079, rubber);
      add(x, 2.36, z, 0.049, 0.96, 0.076, dark);
      inside.add(x, 1.45, side * 1.03, 2.39, 0.24, 0.48, 0x32647b, matte, round);
      inside.add(x, 1.7, side * 1.26, 2.39, 0.57, 0.16, 0x477d8e);
      inside.add(x, 2.02, side * 0.72, 0.036, 1.99, 0.036, metal, steel);
      inside.add(x, 2.96, side * 0.52, 3.72, 0.052, 0.21, 0xffebb7, lit);
      if (quality > 1)
        for (let n = -1; n <= 1; n++) {
          inside.add(x + n * 0.65, 2.78, side * 0.77, 0.019, 0.26, 0.018, 0xe7dcc4);
          inside.add(x + n * 0.65, 2.6, side * 0.77, 1, 1, 1, 0xe7dcc4, matte, hoop);
        }
      if ((x / 4 + index + side) % 3 === 0) {
        inside.add(x + 0.3, 1.86, side * 0.96, 0.46, 0.72, 0.33, 0x344158, matte, round);
        inside.add(x + 0.3, 2.33, side * 0.95, 0.207, 0.27, 0.23, 0xe7b890, matte, ball);
        inside.add(x + 0.3, 2.42, side * 0.95, 0.23, 0.18, 0.26, dark, matte, ball);
      }
    }
    for (const k of [-1, 1]) {
      add(9.48 * k, 2.1, z, 0.48, 2.15, 0.088, metal, steel, round);
      add(9.48 * k, 1.5, side * 1.453, 0.48, 0.29, 0.026, stripe);
      add(9.48 * k, 2.34, side * 1.455, 0.32, 0.82, 0.02, rubber);
    }
    add(0, 3.12, side * 1.444, 19.43, 0.095, 0.03, stripe);
    fine.add(0, 0.57, side * 1.18, 12, 0.062, 0.069, metal, steel);
    for (let i = -4; i <= 4; i += 2) add(i, 0.46, side * 0.59, 1.78, 0.53, 0.95, 0x39424b, matte, round);
  }
  for (const x of [-4, 4]) {
    add(x, 3.78, 0, 4.7, 0.39, 1.91, 0xb6babd, steel, round);
    for (let j = 0; j < 16; j++) fine.add(x - 1.98 + j * 0.264, 3.98, 0, 0.18, 0.024, 1.52, dark);
  }
  if (!end) {
    for (const z of [-0.31, 0.31]) {
      fine.add(0, 3.72, z, 17, 0.045, 0.04, dark);
      add(0.46, 4.12, z, 1.485, 0.067, 0.066, dark, steel, cube, 0.61);
      add(0.46, 4.92, z, 1.485, 0.067, 0.066, dark, steel, cube, -0.56);
    }
    add(-0.17, 5.327, 0, 0.17, 0.07, 1.83, dark, steel);
  }
  if (index < 3) add(-9.87, 2.03, 0, 0.38, 2.38, 1.9, dark, matte, round);
  if (end) {
    add(end * 9.66, 1.23, 0, 0.32, 1.01, 2.87, metal, steel, round);
    add(end * 9.66, 3.24, 0, 0.32, 0.57, 2.87, metal, steel, round);
    for (const d of [-1, 1]) add(end * 9.68, 2.37, 1.321 * d, 0.29, 1.65, 0.22, metal, steel, round);
    add(end * 8.48, 2, 0, 0.12, 2.2, 2.73, 0x384a58);
    add(end * 9.3, 1.78, 0, 0.82, 0.38, 2.61, 0x38414a);
    add(end * 8.81, 2.07, -0.62, 0.48, 0.99, 0.49, dark, matte, round);
    add(end * 9.81, 2.46, 0, 0.13, 1.41, 0.072, rubber);
    for (const y of [1.8, 3.19]) add(end * 9.8, y, 0, 0.19, 0.41, 2.74, rubber, matte, round);
    for (const d of [-1, 1]) add(end * 9.81, 2.43, 1.276 * d, 0.14, 1.33, 0.17, rubber);
    add(end * 9.87, 2.45, 0, 0.035, 1.07, 2.46, 0x325570, glass);
    add(end * 9.84, 1.43, 0, 0.08, 0.34, 2.78, stripe);
    add(end * 9.7, 0.71, 0, 0.33, 0.56, 2.46, 0x737e88, steel, round);
    add(end * 9.9, 0.71, 0, 0.39, 0.36, 0.71, dark, matte, round);
    for (const side of [-1, 1]) {
      add(end * 9.9, 2.84, side * 0.61, 0.025, 0.18, 1.16, 0x7494ae, glass);
      fine.add(
        end * 9.924,
        2.39,
        side * 0.34,
        0.46,
        0.031,
        0.023,
        rubber,
        matte,
        cube,
        side * 0.76,
        Math.PI / 2,
      );
      fine.add(
        end * 9.94,
        2.18,
        side * 0.54,
        0.67,
        0.027,
        0.026,
        0x101921,
        matte,
        cube,
        side * 0.82,
        Math.PI / 2,
      );
      add(end * 9.886, 1.76, side * 0.99, 0.09, 0.23, 0.54, rubber, matte, round);
      add(end * 9.94, 1.77, side * 0.99, 0.032, 0.107, 0.34, end > 0 ? 0xfff8d1 : 0xff3021, lit, round);
      add(end * 9.87, 0.72, side * 0.8, 0.08, 0.2, 0.42, dark);
      for (let k = 0; k < 4; k++)
        fine.add(end * 9.918, 0.646 + k * 0.05, side * 0.8, 0.024, 0.022, 0.39, 0x869098, steel);
      fine.add(end * 9.9, 0.55, side * 0.44, 0.072, 0.55, 0.064, dark);
      for (const y of [1.02, 1.1, 1.24])
        fine.add(end * 9.834, y, side * 0.67, 0.016, 0.014, 1.29, 0x8e959e, steel);
    }
    const display = kit.sign(2.17, 0.34, (c) => {
      c.fillStyle = '#091623';
      c.fillRect(0, 0, 768, 192);
      c.fillStyle = fast ? '#ec4d27' : '#009d94';
      c.fillRect(6, 8, 215, 171);
      c.fillStyle = '#fff9ed';
      c.font = 'bold 85px sans-serif';
      c.fillText(fast ? '快速' : '普通', 28, 125);
      c.fillStyle = '#ffd198';
      c.fillText(up ? '星川中央' : '海浜公園', 254, 106);
      c.font = '37px sans-serif';
      c.fillText(up ? 'HOSHIKAWA CHUO' : 'KAIHIN PARK', 260, 164);
    });
    display.rotation.y = (end * Math.PI) / 2;
    display.position.set(end * 9.902, 3.214, 0);
    group.add(display);
    const plate = kit.sign(0.59, 0.141, (c) => {
      c.fillStyle = '#f5f3e2';
      c.font = 'bold 162px monospace';
      c.fillText(String((fast ? 3101 : 1101) + index), 45, 148);
    });
    plate.rotation.y = (end * Math.PI) / 2;
    plate.position.set(end * 9.89, 1.45, 0.8);
    group.add(plate);
  }
  // Instance order is stable by side and leaf for each shape/material pair.
  const panes = parts();

  for (const side of [-1, 1])
    for (const k of [-1, 1]) {
      const leaf = panes;
      for (let x = -6; x <= 6; x += 4) {
        const a = x + k * 0.372,
          z = side * 1.471;
        leaf.add(a, 2.04, z, 0.731, 2.04, 0.044, 0x96a3aa, steel);
        leaf.add(a, 2.38, side * 1.504, 0.518, 0.892, 0.043, rubber, steel, quality > 1 ? round : cube);
        leaf.add(a, 2.38, side * 1.53, 0.44, 0.82, 0.024, 0x426777, steel, quality > 1 ? round : cube);
        leaf.add(a, 1.5, side * 1.504, 0.734, 0.29, 0.023, stripe);
        leaf.add(a, 1.29, side * 1.504, 0.734, 0.057, 0.023, stripe);
      }
    }
  const doors = panes.finish();
  const sliders = doors.children.map((child) => {
    const mesh = child as T.InstancedMesh;
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 0.74;
    return { mesh, rest: mesh.instanceMatrix.array.slice() };
  });
  let lastGap = 0,
    lastSide = false,
    lastTravel = NaN;
  function slide(gap: number, island: boolean) {
    if (gap === lastGap && (!gap || lastSide === island)) return;
    lastGap = gap;
    lastSide = island;
    for (const { mesh, rest } of sliders) {
      const quarter = mesh.count / 4;
      for (let i = 0; i < mesh.count; i++) {
        const leaf = Math.floor(i / quarter);
        const offset = island === leaf > 1 ? (leaf % 2 ? gap : -gap) : 0;
        mesh.instanceMatrix.array[i * 16 + 12] = rest[i * 16 + 12] + offset;
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  const detail = fine.finish(),
    salon = inside.finish();
  // Roll the wheel and its off-centre inspection mark about the same axle.
  const bogies = parts();
  const rotate = parts();
  const marks = parts();
  const axles: number[][] = [];
  for (const side of [-1, 1])
    for (const center of [-6.8, 6.8]) {
      bogies.add(center, 0.51, side * 0.86, 2.96, 0.43, 0.44, dark, matte, round);
      for (const offset of [-1, 1]) {
        const x = center + offset;
        axles.push([x, side]);
        rotate.add(x, 0.475, side * 0.75, 0.81, 0.81, 0.16, 0x3c4144, steel, wheel);
        rotate.add(x, 0.475, side * 1.1, 0.36, 0.36, 0.13, 0x707b82, steel, wheel);
        marks.add(x, 0.475, side * 1.17, 0.115, 0.031, 0.016, 0xd8c99d);
        for (let j = 0; j < 4; j++)
          bogies.add(center + offset * 0.57, 0.45 + j * 0.073, side * 1.11, 0.41, 0.045, 0.18, 0x818785);
      }
    }
  const discs = rotate.finish().children[0] as T.InstancedMesh;
  const paint = marks.finish().children[0] as T.InstancedMesh;
  const matrix = new T.Matrix4(),
    scale = new T.Vector3();
  const wheels = new T.Group();
  wheels.add(discs, paint);
  const trucks = bogies.finish();
  root.add(trucks, wheels);
  function roll(distance: number) {
    const angle = -distance / 0.405;
    axles.forEach(([x, side], i) => {
      matrix
        .makeRotationZ(angle)
        .scale(scale.set(0.81, 0.81, 0.16))
        .setPosition(x, 0.475, side * 0.75);
      discs.setMatrixAt(2 * i, matrix);
      matrix
        .makeRotationZ(angle)
        .scale(scale.set(0.36, 0.36, 0.13))
        .setPosition(x, 0.475, side * 1.1);
      discs.setMatrixAt(2 * i + 1, matrix);
      matrix
        .makeRotationZ(angle)
        .scale(scale.set(0.115, 0.031, 0.016))
        .setPosition(x + 0.088 * Math.cos(angle), 0.475 + 0.088 * Math.sin(angle), side * 1.17);
      paint.setMatrixAt(i, matrix);
    });
    discs.instanceMatrix.needsUpdate = paint.instanceMatrix.needsUpdate = true;
  }

  const shell = new T.Group();
  shell.add(finish(), salon, detail, doors);
  root.add(shell, contact);
  for (const layer of [salon, detail, doors])
    layer.children.forEach((m) => {
      m.castShadow = false;
    });
  return {
    root,
    update(
      distance: number,
      speed: number,
      gap: number,
      island: boolean,
      travel: number,
      acceleration: number,
    ) {
      shell.position.y = 0.003 * Math.min(1, speed / 9) * Math.sin(travel * 0.43 + index * 2);
      shell.rotation.z = -0.00042 * acceleration;
      detail.visible = distance < [32, 60, 110, 180][quality] && (quality >= 2 || speed < 27);
      wheels.visible = detail.visible;
      paint.visible = distance < 24;
      // Small spring coils are hidden by the platform at distance.
      if (quality > 0)
        for (const part of trucks.children)
          if ((part as T.Mesh).geometry === cube) part.visible = distance < 35;
      for (const part of group.children) if (!(part instanceof T.InstancedMesh)) part.visible = distance < 85;

      if (wheels.visible && travel !== lastTravel) {
        roll(travel);
        lastTravel = travel;
      }
      salon.visible = distance < [31, 67, 130, 200][quality];
      slide(gap, island);
    },
  };
}
