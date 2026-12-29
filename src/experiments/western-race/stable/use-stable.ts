/** 厩舎を画面につなぐ。毎コマの計算は描画側が持ち、React は変わった言葉だけを描き直す */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Horse } from '../race/horses';
import { HORSES } from '../race/horses';
import type { Tool } from './mind';
import { mountStable } from './scene';
import type { Report, Spot, StableView } from './scene';
import { StableSound } from './sound';
import { openCamp } from './camp-store';
import { useCamp } from './use-camp';

export type Status = 'loading' | 'ready' | 'error';
/** 言葉を読めるように、短くてもこれだけは替えない（ミリ秒） */
const DWELL = 1500;
/** 顔のそばでは、馬と向き合える所に立つ */
const PLACES: Record<Spot, { yaw: number; pitch: number; zoom: number }> = {
  body: { yaw: 1.12, pitch: 0.1, zoom: 1 },
  face: { yaw: 0.8, pitch: 0.06, zoom: 1 },
};

export function useStable(first: Horse) {
  const host = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLElement>(null);
  const bottom = useRef<HTMLElement>(null);
  const [sound] = useState(() => new StableSound());
  const [horse, setHorse] = useState(first);
  const [begin] = useState<StableView>(() => ({
    horse: first, tool: 'brush', spot: 'body', ...PLACES.body, calls: 0, mode: 'care', shape: openCamp(first.id), outing: 0, coverTop: 0, coverBottom: 0, coverSide: 0,
  }));
  const view = useRef(begin);
  const show = useCallback((change: Partial<StableView>) => { Object.assign(view.current, change); }, []);
  const camp = useCamp(horse, show);
  const [mode, setMode] = useState<StableView['mode']>('care');
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [report, setReport] = useState<Report | null>(null);
  const [tool, setTool] = useState<Tool>('brush');
  const [spot, setSpot] = useState<Spot>('body');
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const fail = (message: string) => { setError(message); setStatus('error'); };
    let since = 0;
    let shown: Report['sign'] | null = null;
    const tell = (r: Report) => {
      const now = performance.now();
      if (!shown || (r.sign.id !== shown.id && now - since > DWELL)) { shown = r.sign; since = now; }
      setReport({ ...r, sign: shown });
    };
    try {
      const scene = mountStable(element, view.current, sound, { ready: () => setStatus('ready'), tell, error: fail });
      return () => scene.dispose();
    } catch (e) {
      console.error(e);
      queueMicrotask(() => fail('3D 表示を開始できませんでした。WebGL に対応したブラウザでお試しください。'));
    }
  }, [sound, attempt]);
  useEffect(() => {
    const away = () => sound.hush(document.hidden);
    document.addEventListener('visibilitychange', away);
    return () => { document.removeEventListener('visibilitychange', away); sound.dispose(); };
  }, [sound]);

  // 上下の札に隠れない所へ、馬を置く
  useEffect(() => {
    const [stage, a, b] = [host.current, top.current, bottom.current];
    if (!stage || !a || !b) return;
    const measure = () => {
      const [s, p, q] = [stage, a, b].map((e) => e.getBoundingClientRect());
      // 低い画面では、札が右わきに立つ
      const aside = q.left - s.left > s.width * 0.35;
      view.current.coverTop = aside ? 0 : Math.min(0.3, Math.max(0, p.bottom - s.top) / s.height);
      view.current.coverBottom = aside ? 0 : Math.min(0.5, Math.max(0, s.bottom - q.top) / s.height);
      view.current.coverSide = aside ? Math.max(0, s.right - q.left) / s.width : 0;
    };
    const observer = new ResizeObserver(measure);
    [stage, a, b].forEach((e) => observer.observe(e));
    return () => observer.disconnect();
  }, []);

  const stand = useCallback((to: Spot) => {
    const v = view.current;
    // 今いる側のまま近づく
    const side = Math.sin(v.yaw) < 0 ? -1 : 1;
    const { yaw, pitch, zoom } = PLACES[to];
    const turn = Math.round(v.yaw / (Math.PI * 2)) * Math.PI * 2;
    Object.assign(v, { spot: to, yaw: turn + yaw * side, pitch, zoom });
    setSpot(to);
  }, []);
  const ui = {
    status, error, report, horse, tool, spot, muted, camp, mode,
    wake: () => sound.start(),
    retry: () => { setStatus('loading'); setError(''); setAttempt((n) => n + 1); },
    hold: (t: Tool) => { view.current.tool = t; setTool(t); },
    stand,
    call: () => { view.current.calls++; },
    /** 手入れと、体調を見守る画面を切り替える */
    turn: (to: StableView['mode']) => {
      if (to === mode) return;
      camp.stay();
      view.current.mode = to;
      setMode(to);
      stand('body');
    },
    /** 隣の馬房へ */
    visit: (step: number) => {
      const next = HORSES[(HORSES.indexOf(horse) + step + HORSES.length) % HORSES.length];
      view.current.horse = next;
      camp.meet(next);
      setHorse(next);
      stand('body');
    },
    toggleSound: () => { sound.mute(!muted); setMuted(!muted); },
  };
  return { host, top, bottom, ui };
}
