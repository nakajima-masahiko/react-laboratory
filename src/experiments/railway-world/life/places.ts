import { ground, type District } from '../world/grade';
import type { Action, Role } from './character';
import type { Purpose } from './model';
import { ports } from '../world/harbour';
type Visitor = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  role: Role;
  seed: number;
  action: Action;
  purpose: Purpose;
  threshold: number;
  span: number;
  speed: number;
};
// Reservable positions in parcel-local metres. Keep lanes separate from seats.
export function places(data: District) {
  const result: Visitor[] = [];
  for (const { x, z, id, h, w } of data.plots) {
    const surface = ground(x, z) + 0.17;
    function add(
      u: number,
      v: number,
      yaw: number,
      role: Role,
      action: Action,
      purpose: Purpose,
      threshold = 0.1,
      span = 0,
      speed = 1.24,
      y = surface,
    ) {
      result.push({
        x: x + u,
        y,
        z: z + v,
        yaw,
        role,
        seed: result.length * 31 + data.id * 100 + 3,
        action,
        purpose,
        threshold,
        span,
        speed,
      });
    }
    const north = Math.PI / 2;
    if (id === 'arcade') {
      add(-64, 14.67, 0, 'shopper', 'walk', 'retail', 0.12, 119, 1.13, surface + 0.065);
      add(-60, 13.3, 2.8, 'staff', 'talk', 'retail', 0.1, 0, 0, surface + 0.065);
      add(-61.1, 13.1, -0.2, 'shopper', 'talk', 'retail', 0.1, 0, 0, surface + 0.065);
      for (let j = 0; j < 9; j++) {
        const u = ((j - 4) * w) / 10;
        add(u + 2, 12, north, 'shopper', 'browse', 'retail', 0.13 + j * 0.055, 0, 0, surface + 0.065);
        if (j % 3 === 1) {
          add(u - 3, 12.4, 0.19, 'senior', 'talk', 'retail', 0.3, 0, 0, surface + 0.065);
          add(u - 1.9, 12.3, 3, 'staff', 'talk', 'retail', 0.3, 0, 0, surface + 0.065);
        }
        add(
          -w / 2 + 1,
          14 + (j % 2) * 1.5,
          0,
          j % 2 ? 'staff' : 'shopper',
          'walk',
          'retail',
          0.03 + j * 0.09,
          w - 2,
          1.21,
          surface + 0.065,
        );
      }
    }
    if (
      id === 'estate' ||
      id === 'park' ||
      id === 'beach' ||
      id === 'office' ||
      id === 'college' ||
      id === 'mall' ||
      id === 'aqua'
    ) {
      const work = id === 'estate' || id === 'office',
        purpose = work ? 'work' : id === 'mall' ? 'retail' : 'park';
      const role = work ? 'suit' : id === 'college' ? 'college' : id === 'mall' ? 'shopper' : 'tourist';
      const span = id === 'aqua' ? 23 : id === 'mall' ? 46 : work && id === 'office' ? 49 : h * 0.68;
      for (let i = 0; i < 12; i++) {
        const lane = ((i % 3) - 1) * 1.23 + 0.33 * Math.sin(i * 19.7);
        add(
          lane,
          h / 2 - 1,
          north,
          i % 2 ? role : work ? 'staff' : id === 'mall' ? 'shopper' : 'parent',
          'walk',
          purpose,
          0.035 + i * 0.075,
          span,
          1.15 + 0.07 * (i % 5),
          surface + (['park', 'estate', 'beach'].includes(id) ? 0.065 : 0),
        );
      }
      if (id === 'park' || id === 'beach') {
        for (const side of [-1, 1]) add(side * 6, h / 4 + 0.12, -north, 'senior', 'sit', 'park', 0.22);
        add(3.9, h / 4 + 1, -north, 'tourist', 'photo', 'park', 0.48);
      }
      if (work) add(4, h * 0.33, 2, 'staff', 'phone', 'work');
    }
    if (id === 'market' || id === 'shops') {
      for (let i = 0; i < 8; i++)
        add(
          -28,
          h * 0.32 + (i % 2) * 1.6,
          0,
          id === 'market' ? 'delivery' : 'shopper',
          id === 'market' ? 'carry' : 'walk',
          id === 'market' ? 'fish' : 'dining',
          i * 0.1 + 0.1,
          56,
          1.13,
          surface - 0.09,
        );
    }
    if (id === 'marina' || id === 'port') {
      const pier = ports[id === 'port' ? 0 : 1].x + 82 - x;
      const sea = id === 'marina';
      for (let i = 0; i < 4; i++) {
        add(
          pier + [2.86, 2.44, 1.19, 3.09][i],
          134 - z - [0, 1.14, 3.82, 6.22][i],
          sea ? [-0.32, -0.55, -0.64, -0.1][i] : [1.15, 0.36, -0.18, -2.2][i],
          sea ? (i === 1 ? 'staff' : 'tourist') : i === 2 ? 'delivery' : 'fisher',
          sea ? (i === 2 ? 'photo' : 'sea') : i === 2 ? 'carry' : 'wait',
          sea ? 'park' : 'fish',
          0.09 + i * 0.19,
          0,
          0,
          -3,
        );
        add(
          pier - 2,
          137 - z,
          north,
          sea ? 'walker' : 'fisher',
          sea ? 'walk' : 'carry',
          sea ? 'park' : 'fish',
          0.2 + i * 0.14,
          96,
          1.28,
          -3,
        );
      }
    }
    if (id === 'east') {
      for (let i = 0; i < 3; i++)
        add(5656 - x + i, -66 - z, -north, 'runner', 'walk', 'park', 0.12 + i * 0.3, 34, 2.9, -2.13);
    }
  }
  return result;
}
