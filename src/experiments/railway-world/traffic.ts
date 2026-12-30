import type { Kit } from './detail';
import type { Scene } from 'three';
export function traffic(kit: Kit, world: Scene, coast: (x: number) => number) {
  const actors = [0xe7dfc2, 0x397982, 0xb35a3d, 0xf3efe3, 0x294965, 0xa33622, 0x425646].map((color, i) => {
    const { add, finish } = kit.parts();
    const bus = i === 0,
      van = i === 3,
      bike = i === 5,
      walk = i === 6;
    const length = bus ? 9 : van ? 5 : i === 1 ? 3.32 : 4.22;
    const dark = 0x252939;
    if (bike || walk) {
      add(0, 1.19, 0, 0.36, 0.75, 0.47, color, kit.matte, kit.ball, bike ? -0.24 : 0);
      add(0.08, 1.62, 0, 0.238, 0.29, 0.227, 0xdeab86, kit.matte, kit.ball);
      add(0.05, 1.71, 0, 0.25, 0.16, 0.25, dark, kit.matte, kit.ball);
      if (bike) {
        for (const x of [-0.59, 0.59]) {
          add(x, 0.36, 0, 6, 6, 6, dark, kit.matte, kit.hoop);
          add(x * 0.5, 0.56, 0, 0.78, 0.057, 0.054, color, kit.matte, kit.cube, -Math.sign(x) * 0.67);
        }
        add(0.49, 0.75, 0, 0.05, 0.91, 0.055, dark, kit.matte, kit.cube, 0.19);
      }
    } else {
      add(0, 0.79, 0, length, 0.88, bus ? 2.35 : 1.85, color, kit.matte, kit.round);
      const roof = bus ? 2.79 : van ? 2.34 : 1.68;
      add(
        0,
        roof - 0.4,
        0,
        length * (bus ? 0.98 : 0.7),
        0.97,
        bus ? 2.32 : 1.67,
        0x314758,
        kit.matte,
        kit.round,
      );
      add(0, roof + 0.07, 0, length * (bus ? 1 : 0.68), 0.14, bus ? 2.36 : 1.7, color);
      if (bus) {
        add(0, 1.68, 0, length, 0.98, 2.35, 0x177578);
        for (let j = -4; j <= 4; j++) add(j, 2.44, 0, 0.075, 0.72, 2.35, color);
      }
      if (van) add(-1, 1.52, 0, 3, 2.24, 1.93, 0xcccac0);
      for (const side of [-1, 1]) {
        for (const k of [-1, 1])
          add(
            length * 0.32 * k,
            0.38,
            side * (bus ? 1.13 : 0.87),
            0.76,
            0.76,
            0.24,
            dark,
            kit.matte,
            kit.wheel,
          );
        add(length * 0.5, 0.83, side * 0.62, 0.065, 0.16, 0.39, 0xffefc4, kit.lit);
        add(-length * 0.5, 0.83, side * 0.62, 0.065, 0.16, 0.39, 0xce3527, kit.lit);
      }
    }
    const model = finish();
    const legs = [-1, 1].map((side) => {
      const limb = kit.parts();
      limb.add(0, -0.435, side * 0.105, 0.146, 0.92, 0.15, dark, kit.matte, kit.round);
      const leg = limb.finish();
      leg.position.y = 0.93;
      if (walk || bike) model.add(leg);
      return leg;
    });
    world.add(model);
    return (time: number) => {
      const dir = i % 2 ? -1 : 1;
      const speed = walk ? 1.26 : bike ? 4.2 : 8.3;
      const x =
        4000 +
        dir * ((((time - 280) * speed + [674, 843, 1150, 1250, 308, 860, 719][i] + 16000) % 1600) - 800);
      const z = coast(x);
      model.position.set(x, walk ? -1.91 : -2.04, z + (walk ? -18.8 : bike ? -20.77 : -24 - dir * 2));
      model.rotation.y = (dir > 0 ? 0 : Math.PI) - Math.atan((coast(x + 1) - coast(x - 1)) * 0.5);
      legs.forEach(
        (leg, j) => (leg.rotation.z = 0.31 * Math.sin(time * 6.6 + j * Math.PI) + (bike ? 0.34 : 0)),
      );
    };
  });
  return (time: number) => actors.forEach((move) => move(time));
}
