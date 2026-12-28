/** 走る前に見る路面の絵地図。左がスタート、右がゴール。上が進む向きの左側 */
import { memo } from 'react';
import { LENGTH, ZONES, halfWidth } from '../race/course';
import { SOILS, centreOf } from '../race/ground';
import type { Ground, Patch, Soil } from '../race/ground';

/** 道幅は、見分けられるように距離より 5 倍に伸ばす */
const TALL = 5;
const edge = (side: number) => Array.from({ length: 41 }, (_, i) => `${i * 20},${(side * halfWidth(i * 20) * TALL).toFixed(1)}`);
const ROAD = [...edge(-1), ...edge(1).reverse()].join(' ');
const shape = (p: Patch): string => {
  const xs = Array.from({ length: 7 }, (_, i) => p.from + ((p.to - p.from) * i) / 6);
  const side = (k: number) => xs.map((x) => `${x.toFixed(0)},${((centreOf(p, x) + k * p.half) * TALL).toFixed(1)}`);
  return [...side(-1), ...side(1).reverse()].join(' ');
};

export const GroundMap = memo(function GroundMap({ ground, start }: { ground: Ground; /** 自分のスタート位置 */ start: number }) {
  return (
    <figure className="wr-map" data-testid="ground-map">
      <svg viewBox={`-14 -58 ${LENGTH + 24} 116`} role="img" aria-label="コースの路面の地図。左がスタート、右がゴール">
        <polygon className="wr-map__road" points={ROAD} />
        {ground.map((p) => <polygon key={`${p.soil}${p.from}`} data-soil={p.soil} points={shape(p)} />)}
        {ZONES.slice(1).map((z) => <line key={z.id} x1={z.from} x2={z.from} y1="-55" y2="55" />)}
        <circle cx="0" cy={start * TALL} r="9" />
      </svg>
      <figcaption>
        <span>● 自分</span>
        {(Object.keys(SOILS) as Soil[]).map((s) => <span key={s}><i data-soil={s} />{SOILS[s]}</span>)}
        <span>ゴール →</span>
      </figcaption>
    </figure>
  );
});
