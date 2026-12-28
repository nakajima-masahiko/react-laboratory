/** レースを画面につなぐ。毎コマの計算は Runner と描画側が持ち、React は変わった表示だけを描き直す */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBackGuard } from '../../../components/use-back-guard';
import { readBest, saveBest } from '../race/best';
import { gateIn, stopped } from '../race/race';
import type { Act, RaceState } from '../race/race';
import { Runner } from '../race/runner';
import { mountRace } from '../render/race-scene';
import type { Eye, FrameRate, RaceView } from '../render/race-scene';
import { RIDERS } from '../riders';
import type { Rider } from '../riders';
import { HoofSound } from '../sound';

export type Phase = 'menu' | 'race' | 'pause' | 'result';
export type Status = 'loading' | 'ready' | 'error';
export interface Result { time: number; best: number; record: boolean; rate: FrameRate | null; state: RaceState }

/** ゴールしてから結果を出すまで（秒） */
const LINGER = 2.6;

export function useRace() {
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [runner] = useState(() => new Runner(RIDERS[0]));
  const [sound] = useState(() => new HoofSound());
  const view = useRef<RaceView>({ mode: 'menu', eye: 'chase' });
  const shown = useRef(false);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>('menu');
  const [race, setRace] = useState<RaceState>(gateIn);
  const [fps, setFps] = useState(60);
  const [rider, setRider] = useState<Rider>(RIDERS[0]);
  const [eye, setEye] = useState<Eye>('chase');
  const [muted, setMuted] = useState(false);
  const [best, setBest] = useState(readBest);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const fail = (message: string) => { setError(message); setStatus('error'); };
    const finish = (s: RaceState, rate: FrameRate | null) => {
      if (s.finish === null || shown.current || (s.t - s.finish < LINGER && !stopped(s))) return;
      shown.current = true;
      const old = readBest();
      const record = old === null || s.finish < old;
      if (record) saveBest(s.finish);
      const top = record ? s.finish : old;
      setBest(top);
      setResult({ time: s.finish, best: top, record, rate, state: s });
      setPhase('result');
    };
    try {
      const scene = mountRace(element, runner, view.current, {
        ready: () => setStatus('ready'),
        tell: (s, rate, all) => { setRace(s); setFps(rate); finish(s, all); },
        beat: (u) => {
          const style = button.current?.style;
          if (!style) return;
          // 輪は拍の瞬間にボタンの縁へ重なり、すぐに消える
          style.setProperty('--ring', u === null ? '2' : (1 + 0.95 * (1 - u)).toFixed(3));
          style.setProperty('--glow', u === null ? '0' : Math.max(0, 1 - Math.min(u, 1 - u) / 0.11).toFixed(3));
          style.setProperty('--show', u === null ? '0' : Math.min(1, 0.25 + u).toFixed(3));
        },
        hooves: (s) => sound.follow(s),
        error: fail,
      });
      return () => scene.dispose();
    } catch (e) {
      console.error(e);
      queueMicrotask(() => fail('3D 表示を開始できませんでした。WebGL に対応したブラウザでお試しください。'));
    }
  }, [runner, sound, attempt]);
  useEffect(() => () => sound.dispose(), [sound]);

  const go = useCallback((to: Phase) => {
    view.current.mode = to === 'result' ? 'race' : to;
    if (to !== 'race') runner.release();
    setPhase(to);
  }, [runner]);
  const pause = useCallback(() => { if (phase === 'race') go('pause'); }, [phase, go]);
  const start = useCallback(() => {
    shown.current = false;
    runner.restart();
    sound.start();
    setRace(runner.state);
    setResult(null);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    go('race');
  }, [runner, sound, go]);
  const resume = useCallback(() => {
    sound.start();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    go('race');
  }, [sound, go]);
  const toMenu = useCallback(() => { runner.restart(); setRace(runner.state); go('menu'); }, [runner, go]);
  const press = useCallback((a: Act) => { runner.act(a); setRace(runner.state); }, [runner]);
  const steer = useCallback((v: number) => { runner.steer(v); }, [runner]);
  const rein = useCallback((v: boolean) => { runner.rein(v); }, [runner]);
  const look = useCallback(() => {
    const next: Eye = view.current.eye === 'chase' ? 'rider' : 'chase';
    view.current.eye = next;
    setEye(next);
  }, []);

  useBackGuard(phase === 'race', phase === 'menu', pause);

  // 画面を離れたら止める
  useEffect(() => {
    const away = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, [pause]);

  // キーボード
  useEffect(() => {
    if (phase !== 'race' && phase !== 'pause') return;
    const down = new Set<string>();
    const apply = () => {
      steer((down.has('ArrowRight') ? 1 : 0) - (down.has('ArrowLeft') ? 1 : 0));
      rein(down.has('ArrowDown'));
    };
    const press1 = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p') { if (!e.repeat) { if (phase === 'race') pause(); else resume(); } return; }
      if (phase !== 'race') return;
      if (e.key.startsWith('Arrow')) { e.preventDefault(); down.add(e.key); apply(); return; }
      if (e.key === ' ') { e.preventDefault(); if (!e.repeat) press('push'); return; }
      if (e.repeat) return;
      if (e.key === 'Shift') press('spur');
      if (e.key === 'c') look();
    };
    const lift = (e: KeyboardEvent) => { if (down.delete(e.key)) apply(); };
    const clear = () => { down.clear(); apply(); };
    window.addEventListener('keydown', press1);
    window.addEventListener('keyup', lift);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', press1);
      window.removeEventListener('keyup', lift);
      window.removeEventListener('blur', clear);
      if (down.size > 0) clear();
    };
  }, [phase, pause, resume, press, steer, rein, look]);

  const ui = {
    status, error, phase, race, fps, rider, eye, muted, best, result,
    retry: () => { setStatus('loading'); setError(''); setAttempt((n) => n + 1); },
    chooseRider: (r: Rider) => { runner.ride(r); setRider(r); },
    toggleSound: () => { sound.mute(!muted); setMuted(!muted); },
    start, pause, resume, toMenu, press, steer, rein, look,
  };
  return { host, button, ui };
}
export type RaceControls = ReturnType<typeof useRace>['ui'];
