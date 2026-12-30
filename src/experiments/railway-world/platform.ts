import * as T from 'three';
import { paint, random } from './morning';
import type { Kit } from './detail';
import { commuters } from './commuters';
import type { Run } from './engine';
import { clock } from './presentation';
const iron = 0x59636a,
  cream = 0xdeddd2;
function paving() {
  const rand = random(943);
  const map = paint(2048, 1024, (c) => {
    c.fillStyle = '#938d83';
    c.fillRect(0, 0, 2048, 1024);
    for (let i = 0; i < 250000; i++) {
      c.fillStyle = rand() < 0.5 ? '#211e1b28' : '#fbfaf333';
      c.fillRect(rand() * 2048, rand() * 1024, rand() * 4, rand() * 4);
    }
    for (let n = 0; n < 230; n++) {
      const x = rand() * 2048,
        y = rand() * 1024,
        r = rand() * 72;
      const g = c.createRadialGradient(x, y, 0.1, x, y, r + 0.1);
      g.addColorStop(0, '#48341a17');
      g.addColorStop(1, '#6a544100');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (const i of [0, 1]) {
      c.save();
      if (i) {
        c.translate(0, 1024);
        c.scale(1, -1);
      }
      c.fillStyle = '#d8d7d2';
      c.fillRect(0, 0, 2048, 56);
      c.fillStyle = '#4b5053';
      c.fillRect(0, 54, 2048, 5);
      for (let j = 0; j < 32; j++) {
        c.fillStyle = j % 2 ? '#e7b84e' : '#d8a94c';
        c.fillRect(j * 64, 118, 63, 63);
        for (let a = 5; a < 64; a += 11)
          for (let b = 5; b < 64; b += 11) {
            c.fillStyle = '#986c26';
            c.fillRect(j * 64 + a, 119 + b, 5, 5);
            c.fillStyle = '#ffe394';
            c.fillRect(j * 64 + a, 118 + b, 4, 4);
          }
        c.fillStyle = '#fffbec';
        c.fillRect(j * 64, 81, 32, 9);
        c.fillStyle = '#58595b';
        c.fillRect(j * 64, 0, 1, 58);
      }
      c.restore();
    }
    for (let x = 0; x < 2048; x += 512) {
      c.fillStyle = '#58595a';
      c.fillRect(x, 0, 3, 1024);
      c.fillStyle = '#ddd8c8';
      c.fillRect(x + 2, 0, 1, 1024);
    }
    c.fillStyle = '#f5f0d8';
    c.font = 'bold 31px sans-serif';
    c.fillText('△  4 両   乗車口', 166, 228);
  });
  map.wrapS = T.RepeatWrapping;
  map.repeat.x = 10;
  return new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.009, roughness: 0.86 });
}
export function station(kit: Kit, quality: number) {
  const { parts, sign, lit, steel, round, ball } = kit;
  const { add, group, finish } = parts();
  const pavement = paving();
  for (const side of [-1, 1]) {
    const z = side * 7.5,
      c = 4000 + side * 36;
    const deck = new T.Mesh(new T.PlaneGeometry(112, 5.86), pavement);
    deck.rotation.x = -Math.PI / 2;
    deck.position.set(c, 1.038, z);
    deck.receiveShadow = true;
    group.add(deck);
    for (const d of [-1, 1]) {
      add(c, 0.81, z + d * 2.89, 112, 0.32, 0.13, 0xcfc9ba);
      add(c, 0.35, z + d * 2.68, 112, 0.14, 0.19, iron);
      if (quality >= 2 && side === -1)
        for (let n = 0; n < 180; n++)
          for (let j = 0; j < 5; j++) {
            add(c - 56 + n * 0.061, 1.042, z + d * (1.96 + j * 0.061), 0.031, 0.025, 0.031, 0xe6b03e);
          }
    }
    for (let n = -33; n <= 30; n += 9) {
      const x = c + n + 3.2 + (n === -33 ? -5 : 0);
      add(x, 2.94, z, 0.21, 3.8, 0.2, cream);
      add(x, 1.36, z, 0.38, 0.65, 0.37, 0x777775);
      add(x, 2.06, z, 0.225, 0.29, 0.215, 0x148787);
      add(x, 4.7, z, 0.17, 0.24, 5.7, iron);
      for (const d of [-1, 1]) {
        add(x, 4.29, z + d * 0.78, 1.69, 0.105, 0.135, cream, undefined, undefined, d * 0.475, Math.PI / 2);
        add(x, 4.46, z + d * 1.79, 3, 0.11, 0.29, iron);
        add(x, 4.39, z + d * 1.79, 2.91, 0.046, 0.224, 0xffedc7, lit);
      }
    }
    for (const d of [-1, 1]) {
      add(c, 5, z + d * 1.45, 3, 0.18, 68, 0x797e80, undefined, undefined, 0.09 * d, Math.PI / 2);
      add(c, 5.08, z + d * 2.86, 68, 0.22, 0.14, 0xc0c2bb);
      add(c, 4.77, z + d * 1.48, 68, 0.18, 0.14, cream);
    }
    for (let j = -6; j <= 6; j++) add(c + j * 4.9, 4.89, z, 0.069, 0.067, 5.8, iron);
    for (const x of [c - 55.6, c + 55.6]) {
      add(x, 3.03, z + side * 1.35, 0.11, 4, 0.11, iron);
      add(x, 5.04, z + side * 1.35, 1.16, 0.16, 0.43, 0xffedc7, lit);
    }
    for (const x of [c - 55.8, c + 55.8]) {
      for (let j = -2; j <= 2; j++) add(x, 1.69, z + j, 0.06, 1.29, 0.061, iron);
      for (let j = 0; j < 4; j++) add(x, 1.32 + j * 0.31, z, 0.07, 0.048, 4.34, iron);
    }
  }
  for (let n = 0; n < 4; n++) {
    add(3950, 1.48, -7.49 + n * 0.112, 3, 0.081, 0.098, 0x975332);
    add(3950, 1.61 + n * 0.095, -7.53, 3, 0.08, 0.08, 0x985737);
  }
  for (let n = -1; n <= 1; n++) add(3950 + n, 1.25, -7.34, 0.11, 0.45, 0.4, iron);
  add(3945, 2.01, -7.52, 0.79, 1.94, 1.21, 0xc33a2c, undefined, round);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 8; i++)
      add(
        3944.59,
        2.13 + j * 0.18,
        -8 + i * 0.134,
        0.043,
        0.131,
        0.084,
        [0xfcfefa, 0xffc653, 0x79acbf][(j + i) % 3],
        lit,
      );
  add(3944.59, 1.37, -7.5, 0.05, 0.2, 0.86, iron);
  const clockFace = paint(256, 256, (c) => {
    c.fillStyle = '#293a46';
    c.beginPath();
    c.arc(128, 128, 127, 0, 7);
    c.fill();
    c.fillStyle = '#fbf8e9';
    c.beginPath();
    c.arc(128, 128, 114, 0, 7);
    c.fill();
    c.translate(128, 128);
    c.fillStyle = '#132431';
    for (let i = 0; i < 60; i++) {
      c.fillRect(-2, -111, 4, i % 5 ? 7 : 19);
      c.rotate(Math.PI / 30);
    }
  });
  const dial = new T.Mesh(
    new T.PlaneGeometry(0.82, 0.82),
    new T.MeshBasicMaterial({ map: clockFace, transparent: true }),
  );
  dial.rotation.y = -Math.PI / 2;
  dial.position.set(3935.45, 3.75, -5.57);
  group.add(dial);
  add(3935.45, 4.41, -5.57, 0.047, 0.56, 0.05, iron);
  const hands = [0.224, 0.32].map((l) => {
    const hand = new T.Mesh(
      new T.BoxGeometry(0.025, l, 0.03).translate(0, l / 2, 0),
      new T.MeshBasicMaterial({ color: 0x233244 }),
    );
    hand.position.set(3935.428, 3.75, -5.57);
    group.add(hand);
    return hand;
  });
  for (const z of [-8.72, -6.28]) add(3939.25, 4.61, z, 0.043, 0.58, 0.064, iron);
  add(3939.26, 3.78, -7.5, 0.1, 1.22, 3.78, iron);
  const board = sign(3.08, 0.72, () => {});
  board.rotation.y = -Math.PI / 2;
  board.position.set(3947, 3.81, -7.48);
  group.add(board);
  add(3947.08, 3.81, -7.48, 0.14, 0.83, 3.19, iron);
  for (const z of [-8.42, -6.54]) add(3947, 4.42, z, 0.05, 0.78, 0.05, iron);
  // Stairs and enclosed pedestrian overpass beyond the canopy.
  for (let n = 0; n < 41; n++) add(4000 + n * 0.36, 1.1 + n * 0.177, -7.5, 0.385, 0.19, 2.24, 0xa9a59e);
  add(4016, 8.19, 0, 3.95, 0.49, 32, 0x727a83);
  add(4016, 11.01, 0, 4.14, 0.21, 32, 0x536471);
  for (const x of [4014.2, 4017.8]) {
    add(x, 8.98, 0, 0.18, 1.24, 32, cream);
    for (let n = -15; n <= 15; n += 2) add(x, 10.19, n, 0.18, 1.61, 0.132, iron);
  }
  for (const z of [-15, 15]) add(4016, 3, z, 0.87, 10, 0.87, iron);
  for (let j = 0; j < 3; j++) add(4002.54, 3.51 + j * 0.435, -14.1, 0.4, 0.08, 0.52, 0x202935, steel);
  add(4003, 3.68, -14.1, 0.46, 1.49, 0.77, 0x29343c, undefined, round);
  add(4003, 0.19, -14.1, 0.48, 0.95, 0.61, iron);
  for (const y of [3.27, 3.705, 4.14]) add(4002.77, y, -14.1, 0.107, 0.37, 0.37, 0x101f24, undefined, ball);
  // Station bicycles against the outside rail.
  for (const x of [3928, 3930]) {
    for (const side of [-1, 1])
      add(x + 0.54 * side, -1.56, -17.9, 5.86, 5.86, 5.86, iron, undefined, kit.hoop);
    add(x, -1.28, -17.9, 1.17, 0.056, 0.046, iron);
    add(x - 0.33, -1.26, -17.9, 0.72, 0.064, 0.072, iron, undefined, undefined, 0.87);
    add(x + 0.52, -1.12, -17.9, 0.048, 0.84, 0.07, iron);
  }
  const people = commuters(kit, group);
  let previous = '';
  return {
    group: finish(),
    update(run: Run, time: number, camera: T.Camera, frustum: T.Frustum, density: number, minute: number) {
      people(run, time, camera, frustum, density);
      hands[0].rotation.x = (2 * Math.PI * (minute * 60)) / 43200;
      hands[1].rotation.x = (2 * Math.PI * minute * 60) / 3600;
      const e = run.events.find(
        (e) =>
          e.station === 2 &&
          e.kind === '発' &&
          e.time >= time &&
          run.trains.find((t) => t.s.id === e.id)?.s.up === false,
      );
      const next = e
        ? (minute === 420 ? clock(e.time).slice(0, 5) : '次発') + '   普通   海浜公園'
        : '本日の運行終了';
      if (previous !== next) {
        previous = next;
        const m = board.material.map!;
        const c = (m.image as HTMLCanvasElement).getContext('2d')!;
        c.fillStyle = '#101f23';
        c.fillRect(0, 0, 768, 192);
        c.font = 'bold 49px sans-serif';
        c.fillStyle = '#9debbc';
        c.fillText('１  下り   発車案内', 26, 62);
        c.fillStyle = '#ffbb5f';
        c.font = 'bold 67px sans-serif';
        c.fillText(next, 24, 154);
        m.needsUpdate = true;
      }
    },
  };
}
