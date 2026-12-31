import type { Kit } from './detail';
import { type Scene, IcosahedronGeometry } from 'three';
export function shipping(kit: Kit, world: Scene) {
  const foam = new IcosahedronGeometry(0.5, 0);
  const boats = [319, 353, 423].map((z, i) => {
    const { add, finish } = kit.parts();
    add(-2, 5, 0, 0.4, 0.39, 0.39, 0xffc889, kit.lit);
    const white = 0xeee9d6;
    add(0, 0.13, 0, 10, 1.18, 3.4, 0x244860);
    add(0, 0.74, 0, 10.3, 0.21, 3.52, white);
    add(-1, 1.56, 0, 3.4, 1.55, 2.72, white);
    add(-1, 2, 0, 3.51, 0.68, 2.8, 0x375463);
    add(-1, 2.45, 0, 3.77, 0.18, 3.05, white);
    add(-2, 3, 0, 0.12, 4, 0.12, 0x534946);
    for (let j = 0; j < 22; j++)
      for (const side of [-1, 1])
        add(
          -4 - j * 0.72,
          0.03,
          side * (1.45 + j * 0.21),
          1.5,
          0.13,
          0.44 + 0.41 * Math.sin(j * 8) ** 2,
          j % 3 ? 0xaad4cf : 0xe3eee7,
          kit.matte,
          foam,
          0,
          side * 0.27,
        );
    const boat = finish();
    boat.scale.setScalar(i === 2 ? 2.3 : 1);
    boat.rotation.y = i === 1 ? Math.PI : 0;
    world.add(boat);
    return (time: number) =>
      boat.position.set(
        4000 + (i === 1 ? -1 : 1) * (((time * (1.4 + i * 0.39) + i * 335) % 1550) - 290),
        -5 + 0.049 * Math.sin(time * 1.6 + i),
        z,
      );
  });
  return (time: number) => boats.forEach((move) => move(time));
}
