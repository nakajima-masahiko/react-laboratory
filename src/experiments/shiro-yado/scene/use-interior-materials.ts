import { useEffect, useMemo } from 'react';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

export function useInteriorMaterials() {
  const materials = useMemo(() => {
    const generate = (kind: 'oak' | 'linen') => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) return null;
      const pixels = context.createImageData(256, 256);
      for (let y = 0; y < 256; y += 1) {
        for (let x = 0; x < 256; x += 1) {
          const n = (y * 256 + x) * 4;
          const noise = ((x * 67 + y * 101 + x * y * 11) % 23) - 11;
          const fiber = kind === 'oak'
            ? Math.sin(x * 0.13 + 2.7 * Math.sin(y * 0.021)) * 8 + Math.sin(x * 0.48) * 3
            : Math.sin(x * 0.95) * Math.sin(y * 0.8) * 4;
          const base = kind === 'oak' ? [197, 163, 126] : [248, 245, 239];
          for (let channel = 0; channel < 3; channel += 1) {
            pixels.data[n + channel] = Math.max(0, Math.min(255, base[channel] + fiber + noise * 0.3));
          }
          pixels.data[n + 3] = 255;
        }
      }
      context.putImageData(pixels, 0, 0);
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.anisotropy = 4;
      return texture;
    };
    const oak = generate('oak');
    oak?.repeat.set(4, 3);
    const linen = generate('linen');
    linen?.repeat.set(2, 3);
    return { oak, linen };
  }, []);

  useEffect(() => () => {
    materials.oak?.dispose();
    materials.linen?.dispose();
  }, [materials]);
  return materials;
}

