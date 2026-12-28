/** レースを画面につなぐ。毎コマの計算は Runner と描画側が持ち、React は変わった表示だけを描き直す */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBackGuard } from '../../../components/use-back-guard';
import { readBest, saveBest } from '../race/best';
import type { Mode } from '../race/best';
import { placeOf } from '../race/field';
import type { Field } from '../race/field';
import { stopped } from '../race/race';
import type { Act, RaceState } from '../race/race';
import { Runner } from '../race/runner';
import { mountRace } from '../render/race-scene';
import type { Eye, FrameRate, RaceView } from '../render/race-scene';
import { RIDERS } from '../riders';
import type { Rider } from '../riders';
import { HoofSound } from '../sound';

export type Phase = 'menu' | 'race' | 'pause' | 'result';
export type Status = 'loading' | 'ready' | 'error';
export interface Result { time: number; best: number; record: boolean; rate: FrameRate | null; state: RaceState; mode: Mode; place: number }

/** レースごとに変わる種 */
const newSeed = (): number => Math.floor(Math.random() * 2 ** 31);
/** ゴールしてから結果を出すまで（秒） */
const LINGER = 2.6;

export function useRace() {
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [runner] = useState(() => new Runner(RIDERS[0], newSeed()));
  const [sound] = useState(() => new HoofSound());
  const view = useRef<RaceView>({ mode: 'menu', eye: 'chase' });
  const shown = useRef(false);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>('menu');
  const [field, setField] = useState<Field>(() => runner.field);
  const [fps, setFps] = useState(60);
  const [rider, setRider] = useState<Rider>(RIDERS[0]);
  const [eye, setEye] = useState<Eye>('chase');
  const [muted, setMuted] = useState(false);
  const [best, setBest] = useState(() => readBest('field'));
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const fail = (message: string) => { setError(message); setStatus('error'); };
    const finish = (field: Field, rate: FrameRate | null) => {
      const s = field.entries[0].state;
      const mode: Mode = field.entries.length > 1 ? 'field' : 'solo';
      if (s.finish === null || shown.current || (s.t - s.finish < LINGER && !stopped(s))) return;
      shown.current = true;
      const old = readBest(mode);
      const record = old === null || s.finish < old;
      if (record) saveBest(mode, s.finish);
      const top = record ? s.finish : old;
      if (mode === 'field') setBest(top);
      setResult({ time: s.finish, best: top, record, rate, state: s, mode, place: placeOf(field, 0) });
      setPhase('result');
    };
    try {
      const scene = mountRace(element, runner, view.current, {
        ready: () => setStatus('ready'),
        tell: (f, rate, all) => { setField(f); setFps(rate); finish(f, all); },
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
  /** 用意してある 8 頭のレースを始める。一度走った後なら、新しい路面で並び直す */
  const run = useCallback((mode: Mode, fresh: boolean) => {
    shown.current = false;
    if (fresh) runner.restart(newSeed(), mode === 'solo');
    sound.start();
    setField(runner.field);
    setResult(null);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    go('race');
  }, [runner, sound, go]);
  const start = useCallback(() => run('field', false), [run]);
  const practice = useCallback(() => run('solo', true), [run]);
  const again = useCallback(() => run(runner.field.entries.length > 1 ? 'field' : 'solo', true), [run, runner]);
  const resume = useCallback(() => {
    sound.start();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    go('race');
  }, [sound, go]);
  const toMenu = useCallback(() => { runner.restart(newSeed()); setField(runner.field); go('menu'); }, [runner, go]);
  const press = useCallback((a: Act) => { runner.act(a); setField(runner.field); }, [runner]);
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
    status, error, phase, field, race: field.entries[0].state, fps, rider, eye, muted, best, result,
    retry: () => { setStatus('loading'); setError(''); setAttempt((n) => n + 1); },
    chooseRider: (r: Rider) => { runner.ride(r); setRider(r); },
    toggleSound: () => { sound.mute(!muted); setMuted(!muted); },
    start, practice, again, pause, resume, toMenu, press, steer, rein, look,
  };
  return { host, button, ui };
}
export type RaceControls = ReturnType<typeof useRace>['ui'];
