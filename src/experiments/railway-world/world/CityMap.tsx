import { Information, SymbolMark } from './Information';
import { Landmark } from './Landmark';
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { districts, facilities, findSite, landmarks, type Point, type Facility } from './city';
import { initial, move, projection, type View } from './coordinates';
import { journeys } from './journeys';
import { paint } from './atlas';
import './map.css';

export type MapState = { view: View; station?: number; site?: string; trip?: number };
export type Visit = (station: number, mode: number) => void;
function gesture(points: Map<number, Point>) {
  const [a, b] = points.values();
  return {
    mid: b ? ([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Point) : a,
    dist: b ? Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) : 1,
  };
}
export default function CityMap({
  memory,
  visit,
}: {
  memory: { read: () => MapState | undefined; write: (state: MapState) => void };
  visit: Visit;
}) {
  const [state, set] = useState<MapState>(() => memory.read() ?? { view: initial });
  const [size, resize] = useState({ w: 0, h: 0 });
  const area = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, Point>()),
    dragged = useRef(false);
  const { view, trip, station, site } = state;
  const active = station !== undefined || !!site || trip !== undefined;
  const j = trip === undefined ? undefined : journeys[trip];
  const { scale, tall, project } = projection(view, size);
  const center: Point = [size.w / 2, size.h / 2];
  useLayoutEffect(() => {
    const el = area.current!;
    const ro = new ResizeObserver(() => resize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    memory.write(state);
  }, [state, memory]);
  useLayoutEffect(() => {
    if (!size.w || !size.h) return;
    const el = canvas.current!,
      ratio = Math.min(2, window.devicePixelRatio);
    if (el.width !== Math.floor(size.w * ratio) || el.height !== Math.floor(size.h * ratio)) {
      el.width = size.w * ratio;
      el.height = size.h * ratio;
    }
    const c = el.getContext('2d')!;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint(c, size, view, j, site ? findSite(site) : undefined);
  }, [size, view, j, site]);
  function change(a: Point, b: Point, r = 1) {
    set((old) => ({ ...old, view: move(old.view, size, a, b, r) }));
  }
  function focus([x, z]: Point) {
    set((old) => ({ ...old, view: { x, z, zoom: 10 } }));
  }
  function choose(f: Facility) {
    set({ view: { x: f.point[0], z: f.point[1] + 110, zoom: 11 }, site: f.id });
  }
  function showWalk(f: Facility) {
    const xs = f.walk.map((p) => p[0]),
      zs = f.walk.map((p) => p[1]);
    xs.push(f.point[0]);
    zs.push(f.point[1]);
    const w = Math.max(...xs) - Math.min(...xs),
      h = Math.max(...zs) - Math.min(...zs);
    const fit = Math.min(
      ((tall ? size.h : size.w) - 150) / (w + 10),
      (tall ? size.w - 192 : size.h - 148) / (h + 10),
    );
    set({
      site: f.id,
      view: {
        x: Math.min(...xs) + w / 2,
        z: Math.min(...zs) + h / 2 + (tall ? 18 / fit : 0),
        zoom: Math.max(1, Math.min(19, fit / projection(initial, size).scale)),
      },
    });
  }
  function showTrip(id: number) {
    const { from, to } = journeys[id];
    const distance = Math.abs(from - to);
    set({ trip: id, view: { x: (from + to) * 1000, z: -350, zoom: distance === 1 ? 3.3 : 5 / distance } });
  }
  function reset() {
    set({ view: initial });
  }
  function clear() {
    set({ view });
  }
  function nearby(id: number) {
    set({ station: id, view: { x: id * 2000, z: -330, zoom: 5 } });
  }
  function local(e: PointerEvent): Point {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }
  function pan(e: PointerEvent) {
    const points = pointers.current;
    if (!points.has(e.pointerId)) return;
    const before = gesture(points);
    const next = local(e);
    if (
      !dragged.current &&
      points.size === 1 &&
      Math.hypot(next[0] - before.mid[0], next[1] - before.mid[1]) < 5
    )
      return;
    points.set(e.pointerId, next);
    const after = gesture(points);
    if (
      dragged.current ||
      points.size > 1 ||
      Math.hypot(after.mid[0] - before.mid[0], after.mid[1] - before.mid[1]) > 0
    ) {
      dragged.current = true;
      change(before.mid, after.mid, after.dist / before.dist);
    }
  }
  const markers = j
    ? [j.origin, ...(j.stop ? [j.stop] : []), j.destination]
    : site
      ? [findSite(site)]
      : view.zoom >= 3
        ? facilities
        : landmarks;
  const used: number[][] = [];
  const horizontal = !tall;
  return (
    <section className="city" aria-label="汐見線沿線地図">
      <div className="city-tools">
        <strong>汐見線沿線地図</strong>
        <small>◆ 快速停車 ● 普通のみ</small>
        <select
          aria-label="駅周辺"
          value={station ?? ''}
          onChange={(e) => {
            nearby(+e.target.value);
          }}
        >
          <option disabled value="">
            駅周辺
          </option>
          {districts.map((s) => (
            <option key={s.id} value={s.station}>
              {s.title}
            </option>
          ))}
        </select>
        <select aria-label="移動の例" value={trip ?? ''} onChange={(e) => showTrip(+e.target.value)}>
          <option value="" disabled>
            移動の例
          </option>
          {journeys.map((item, i) => (
            <option key={item.purpose} value={i}>
              {item.purpose}
            </option>
          ))}
        </select>
        <button onClick={reset}>全域表示</button>
      </div>
      <div className="city-body">
        <div
          className={'city-area' + (tall ? ' tall' : '') + (size.w < 710 ? ' compact' : '')}
          ref={area}
          tabIndex={0}
          aria-label="地図。矢印キーで移動、プラスとマイナスで拡大縮小"
          data-testid="city-map"
          data-view={[view.x, view.z, view.zoom].join(',')}
          onKeyDown={(e) => {
            if (e.key === 'Escape') clear();
            if (e.key === 'Home') reset();
            if (e.key === '+' || e.key === '=') change(center, center, 1.5);
            if (e.key === '-') change(center, center, 1 / 1.5);
            if (e.key.startsWith('Arrow')) {
              e.preventDefault();
              change(
                [0, 0],
                [
                  e.key === 'ArrowLeft' ? 90 : e.key === 'ArrowRight' ? -90 : 0,
                  e.key === 'ArrowUp' ? 90 : e.key === 'ArrowDown' ? -90 : 0,
                ],
              );
            }
          }}
          onWheel={(e) => {
            const r = e.currentTarget.getBoundingClientRect(),
              p: Point = [e.clientX - r.left, e.clientY - r.top];
            change(p, p, Math.exp(-e.deltaY * 0.0016));
          }}
          onPointerDown={(e) => {
            if (e.target instanceof Element && e.target.closest('button')) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, local(e));
            dragged.current = pointers.current.size > 1;
          }}
          onPointerMove={pan}
          onPointerUp={(e) => {
            if (pointers.current.delete(e.pointerId) && !dragged.current) clear();
          }}
          onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
        >
          <canvas ref={canvas} aria-label="汐見線と星川市の地形" />
          {districts.map((s) => {
            const [x, y] = project(s.point);
            if (x < 0 || x > size.w || y < 0 || y > size.h) return null;
            const hot = station === s.station || (j && (j.from === s.station || j.to === s.station));
            return (
              <button
                className={'city-stop ' + (horizontal ? '' : 'vertical')}
                data-hot={!!hot}
                aria-label={s.title + '駅'}
                key={s.id}
                style={{ left: x, top: y }}
                onClick={() => nearby(s.station)}
              >
                <i>{s.express ? '◆' : '●'}</i>
                <span>
                  0{s.station + 1} {s.title}
                </span>
              </button>
            );
          })}
          {markers.map((f, i) => {
            const [u, y] = project(f.point);
            const overview = view.zoom < (j ? 4 : 3) && !site;
            const guide = overview && !j;
            const [sx, sy] = project(districts[f.station].point);
            const distance = j?.stop && i === 2 ? 2 : 1;
            const offset =
              site && view.zoom >= 6 && u > 140 && u < size.w - 140
                ? tall
                  ? 0
                  : Math.min(179, size.w / 4)
                : 0;
            const x = overview
              ? tall
                ? sx + (j ? Math.min(88, size.w * 0.21) * distance : Math.min(size.w * 0.25, 145))
                : sx
              : u + offset;
            const top = overview
              ? tall
                ? sy
                : sy -
                  (j?.stop
                    ? Math.min(size.h * 0.25, 106) + (distance - 1) * 64
                    : Math.min(size.h * 0.28, 180))
              : y - (site && tall && y > 124 && y < size.h - 80 ? 85 : 0);
            const w = overview ? (tall ? 75 : 82) : 102;
            if (
              x < 34 ||
              top < 21 ||
              x > size.w - 34 ||
              top > size.h - 23 ||
              (!overview && Math.abs(sx - x) < 52 && Math.abs(sy - top) < 47) ||
              used.some(([a, b]) => Math.abs(a - x) < w && Math.abs(b - top) < 59)
            )
              return null;
            used.push([x, top]);
            return (
              <div key={f.id} className="city-pin">
                {(overview || x !== u || y !== top) && (
                  <svg className="city-motion" width="100%" height="100%" aria-hidden="true">
                    <line
                      x1={x}
                      y1={top}
                      x2={u}
                      y2={y}
                      stroke={j ? 'var(--route)' : 'var(--map-ink)'}
                      strokeDasharray="2 3"
                      opacity=".7"
                    />
                    <circle cx={u} cy={y} r="3" fill={j ? 'var(--route)' : 'var(--map-ink)'} stroke="white" />
                  </svg>
                )}
                <button
                  className="city-facility"
                  data-hot={!!j || !!site}
                  style={{ left: x, top }}
                  aria-label={f.name}
                  onClick={() => (j ? focus(f.point) : choose(f))}
                >
                  {guide ? <Landmark id={f.station} /> : <SymbolMark f={f} />}
                  <span>
                    {j ? (i === 0 ? '発 ' : i === markers.length - 1 ? '着 ' : '経由 ') : ''}
                    {f.name}
                  </span>
                </button>
              </div>
            );
          })}
          {j && (
            <svg className="city-motion" width="100%" height="100%">
              <circle r="5" fill="var(--rapid)" stroke="white" strokeWidth="2">
                <animateMotion
                  dur="10s"
                  repeatCount="indefinite"
                  path={
                    'M' +
                    [...j.access, ...j.rail.filter((_, i) => i % 5 === 0), ...j.exit]
                      .map((p) => project(p).join(','))
                      .join(' L')
                  }
                />
              </circle>
            </svg>
          )}
          {view.zoom === 1 && !active && (
            <div className="city-bay">
              汐 見 湾<br />
              <small>SHIOMI BAY</small>
            </div>
          )}
          <div className="city-scale">
            <div style={{ width: (scale > 0.5 ? 100 : scale > 0.14 ? 250 : 1000) * scale }} />
            {scale > 0.5 ? '100 m' : scale > 0.14 ? '250 m' : '1 km'} {tall ? '北 →' : '北 ↑'}
          </div>
          <div className="city-zoom">
            <button aria-label="拡大" onClick={() => change(center, center, 1.5)}>
              ＋
            </button>
            <button aria-label="縮小" onClick={() => change(center, center, 1 / 1.5)}>
              −
            </button>
          </div>
        </div>
        {active && (
          <Information
            key={site ?? station ?? j?.purpose}
            state={state}
            visit={visit}
            nearby={nearby}
            overview={() => trip !== undefined && showTrip(trip)}
            close={clear}
            focus={focus}
            showWalk={showWalk}
            choose={choose}
          />
        )}
      </div>
    </section>
  );
}
