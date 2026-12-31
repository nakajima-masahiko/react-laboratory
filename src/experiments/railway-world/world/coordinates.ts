import type { Point } from './city.ts';
export type View = { x: number; z: number; zoom: number };
export type Size = { w: number; h: number };
export const initial: View = { x: 5000, z: -350, zoom: 1 };
export function projection(view: View, { w, h }: Size) {
  const tall = h > w * 1.08;
  const scale = (Math.max(1, (tall ? h : w) - (tall ? 120 : 146)) / 10000) * view.zoom;
  const project = ([x, z]: Point): Point =>
    tall
      ? [w / 2 - (z - view.z) * scale, h / 2 + (x - view.x) * scale]
      : [w / 2 + (x - view.x) * scale, h / 2 + (z - view.z) * scale];
  const invert = ([u, v]: Point): Point =>
    tall
      ? [view.x + (v - h / 2) / scale, view.z - (u - w / 2) / scale]
      : [view.x + (u - w / 2) / scale, view.z + (v - h / 2) / scale];
  return { scale, tall, project, invert };
}
export function limit({ x, z, zoom }: View): View {
  return {
    x: Math.min(10700, Math.max(-700, x)),
    z: Math.min(800, Math.max(-1700, z)),
    zoom: Math.min(28, Math.max(1, zoom)),
  };
}
export function move(v: View, size: Size, start: Point, end: Point, ratio = 1) {
  const [a, b] = projection(v, size).invert(start);
  const next = limit({ ...v, zoom: v.zoom * ratio });
  const [x, z] = projection(next, size).invert(end);
  return limit({ x: v.x + a - x, z: v.z + b - z, zoom: next.zoom });
}
