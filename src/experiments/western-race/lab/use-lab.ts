/** 走りの観察を画面につなぐ。毎コマの計算は Lab と描画側が持ち、React は変わった表示だけを描き直す */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Lab } from '../motion/lab';
import { VIEWS, mountScene } from '../render/scene';
import type { Readout, ViewName, ViewState } from '../render/scene';
import type { Horse } from '../race/horses';
import type { Pair } from '../race/pair';
import { riderOf } from '../riders';
import type { Rider } from '../riders';

const START_SPEED = 16;

export type Status = 'loading' | 'ready' | 'error';

function initialView(playing: boolean, horse: Horse): ViewState {
  return { playing, horse, rate: 1, skeleton: false, ...VIEWS.side, coverBottom: 0, coverSide: 0 };
}

export function useLab(pair: Pair) {
  const host = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [lab] = useState(() => new Lab(riderOf(pair.jockey.id), START_SPEED));
  const [startPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const view = useRef<ViewState>(initialView(startPlaying, pair.horse));
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [readout, setReadout] = useState<Readout | null>(null);
  const [rider, setRider] = useState<Rider>(() => riderOf(pair.jockey.id));
  const [horse, setHorse] = useState<Horse>(pair.horse);
  const [speed, setSpeed] = useState(START_SPEED);
  const [playing, setPlaying] = useState(startPlaying);
  const [rate, setRate] = useState(1);
  const [skeleton, setSkeleton] = useState(false);
  const [angle, setAngle] = useState<ViewName | null>('side');

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const fail = (message: string) => { setError(message); setStatus('error'); };
    try {
      const scene = mountScene(element, lab, view.current, { ready: () => setStatus('ready'), frame: setReadout, error: fail });
      return () => scene.dispose();
    } catch (e) {
      console.error(e);
      queueMicrotask(() => fail('3D 表示を開始できませんでした。WebGL に対応したブラウザでお試しください。'));
    }
  }, [lab, attempt]);

  // 操作パネルに隠れない所へ、馬を置く
  useEffect(() => {
    const [stage, box] = [host.current, panel.current];
    if (!stage || !box) return;
    const measure = () => {
      const [s, p] = [stage.getBoundingClientRect(), box.getBoundingClientRect()];
      const wide = p.width > s.width * 0.75;
      view.current.coverBottom = wide ? Math.min(0.6, Math.max(0, s.bottom - p.top) / s.height) : 0;
      view.current.coverSide = wide ? 0 : Math.min(0.6, Math.max(0, s.right - p.left) / s.width);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // ドラッグで回り、つまむかホイールで寄る
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const fingers = new Map<number, { x: number; y: number }>();
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const zoom = (k: number) => { view.current.zoom = Math.min(2.4, Math.max(0.28, view.current.zoom * k)); };
    const down = (e: PointerEvent) => {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      element.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const old = fingers.get(e.pointerId);
      if (!old) return;
      const before = spread();
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 1) {
        const v = view.current;
        v.yaw -= (e.clientX - old.x) * 0.0075;
        v.pitch = Math.min(1.35, Math.max(-0.12, v.pitch + (e.clientY - old.y) * 0.005));
        if (Math.hypot(e.clientX - old.x, e.clientY - old.y) > 0) setAngle(null);
      } else if (before > 0) zoom(before / Math.max(1, spread()));
    };
    const up = (e: PointerEvent) => { fingers.delete(e.pointerId); };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); };
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      element.removeEventListener('wheel', wheel);
    };
  }, []);

  const play = useCallback((on: boolean) => { view.current.playing = on; setPlaying(on); }, []);
  const ui = {
    status, error, readout, rider, horse, speed, playing, rate, skeleton, angle,
    retry: () => { setStatus('loading'); setError(''); setAttempt((n) => n + 1); },
    chooseRider: (r: Rider) => { lab.ride(r); setRider(r); },
    chooseHorse: (h: Horse) => { view.current.horse = h; setHorse(h); },
    changeSpeed: (v: number) => { lab.aim(v); setSpeed(v); },
    togglePlay: () => play(!playing),
    changeRate: (r: number) => { view.current.rate = r; setRate(r); },
    step: (forward: boolean) => { play(false); if (forward) lab.next(); else lab.back(); },
    toggleSkeleton: () => { view.current.skeleton = !skeleton; setSkeleton(!skeleton); },
    look: (name: ViewName) => { Object.assign(view.current, VIEWS[name]); setAngle(name); },
  };
  return { host, panel, ui };
}
export type LabControls = ReturnType<typeof useLab>['ui'];
