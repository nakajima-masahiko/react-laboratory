import * as T from 'three';
import { paint, random } from './morning';

// Shared by all nearby terrain tiles, independently of tile lifetimes.
export function trackSurface() {
  const rand = random(175);
  const map = paint(512, 384, (c) => {
    c.fillStyle = '#473f3b';
    c.fillRect(0, 0, 512, 384);
    for (let i = 0; i < 16500; i++) {
      const x = rand() * 512,
        y = rand() * 384,
        r = 1.4 + rand() * 2.8;
      const grey = 68 + Math.floor(rand() * 94);
      c.fillStyle = 'rgb(' + (grey + 5) + ',' + grey + ',' + (grey - 3) + ')';
      c.beginPath();
      c.moveTo(x - r, y);
      c.lineTo(x - r * 0.4, y - r);
      c.lineTo(x + r, y - r * 0.25);
      c.lineTo(x + r * 0.6, y + r);
      c.closePath();
      c.fill();
    }
  });
  return {
    gravel: new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.018, roughness: 0.98 }),
    head: new T.MeshStandardMaterial({ metalness: 0.76, roughness: 0.25 }),
  };
}
