/** レースを画面につなぐ。毎コマの計算は Runner と描画側が持ち、React は変わった表示だけを描き直す */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBackGuard } from '../../../components/use-back-guard';
import { readBest, saveBest } from '../race/best';
import type { Mode } from '../race/best';
import { readChoice, saveChoice } from '../race/choice';
import { allHome, placeOf } from '../race/field';
import type { Field } from '../race/field';
import { stopped } from '../race/race';
import { mounted } from '../race/pair';
import type { Pair } from '../race/pair';
import type { Act } from '../race/race';
import { Rerun } from '../race/rerun';
import type { ShotId } from '../race/rerun';
import { reviewing } from '../race/review';
import type { Review } from '../race/review';
import { Runner } from '../race/runner';
import { mountRace } from '../render/race-scene';
import type { Eye, FrameRate, RaceView } from '../render/race-scene';
import { RaceSound } from '../sound';
import { readCamp, saveCamp } from '../stable/camp-store';
import { DAYS, formOf, verdictOf } from '../stable/condition';
import { soil } from '../stable/store';
import { lessonOf } from './advice';
import type { Aim } from './advice';

export type Phase = 'menu' | 'race' | 'pause' | 'judge' | 'result' | 'replay';
export type Status = 'loading' | 'ready' | 'error';
export interface Result { time: number; best: number; record: boolean; rate: FrameRate | null; mode: Mode; place: number;
  /** 走りのふり返り。計算している間は undefined */
  review?: Review | null;
  /** 調整して走ったときの、仕上がりの言葉 */
  camp: string | null;
  /** このレースで目ざしていた、前のレースからの目標 */
  before: Aim | null;
}

/** レースごとに変わる種 */
const newSeed = (): number => Math.floor(Math.random() * 2 ** 31);
/** ゴールしてから次の場面へ移るまで（秒）。全頭がそろうのを待つのは、長くても MOST まで */
const LINGER = 2.6;
const MOST = 8;

/** aim は前のレースからの目標。画面を離れても残るように、外で持つ */
export function useRace(aim: Aim | null, setAim: (aim: Aim | null) => void) {
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const [runner] = useState(() => {
    const chosen = readChoice();
    return new Runner(chosen, newSeed(), formOf(readCamp(chosen.horse.id)));
  });
  const [sound] = useState(() => new RaceSound());
  const view = useRef<RaceView>({ mode: 'menu', rerun: null, eye: 'chase', coverBottom: 0, coverSide: 0 });
  const shown = useRef(false);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>('menu');
  const [field, setField] = useState<Field>(() => runner.field);
  const [fps, setFps] = useState(60);
  const [pair, setPair] = useState<Pair>(() => runner.pair);
  const [eye, setEye] = useState<Eye>('chase');
  const [muted, setMuted] = useState(false);
  const [best, setBest] = useState(() => readBest('field'));
  const [result, setResult] = useState<Result | null>(null);
  const goal = useRef(aim);
  const digesting = useRef(0);
  const [shot, setShot] = useState<ShotId | null>(null);

  const go = useCallback((to: Phase) => {
    view.current.mode = to === 'result' ? 'race' : to;
    if (to !== 'replay') view.current.rerun = null;
    if (to !== 'race') runner.release();
    if (to === 'menu' || to === 'result') sound.rest();
    sound.hush(to === 'pause');
    setPhase(to);
  }, [runner, sound]);
  /** 結果の札へ。リプレイの後は、走り終えたレースの姿に戻す */
  const toResult = useCallback(() => { setField(runner.field); go('result'); }, [runner, go]);

  /** 走りをふり返る。画面が止まらないよう、走らせ直しを 1 回ずつ間をあけて進める */
  const digest = useCallback((field: Field) => {
    const { pair, tape: { plan } } = runner;
    const plain = plan.form && !plan.solo ? mounted(pair.horse, pair.jockey.skill) : undefined;
    const work = reviewing(runner.marks, runner.presses, field, plain);
    const next = () => {
      const { done, value } = work.next();
      if (!done) { digesting.current = window.setTimeout(next); return; }
      const review = value ?? null;
      setResult((r) => r && { ...r, review });
      const lesson = review && lessonOf(review);
      goal.current = lesson && review ? { lever: lesson.lever, goal: lesson.goal, gain: review.gain[lesson.lever] } : null;
      setAim(goal.current);
    };
    digesting.current = window.setTimeout(next);
  }, [runner, setAim]);
  useEffect(() => () => clearTimeout(digesting.current), []);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const fail = (message: string) => { setError(message); setStatus('error'); };
    const finish = (field: Field, rate: FrameRate | null) => {
      const s = field.entries[0].state;
      const mode: Mode = field.entries.length > 1 ? 'field' : 'solo';
      if (s.finish === null || shown.current || (s.t - s.finish < LINGER && !stopped(s))) return;
      if (!allHome(field) && s.t - s.finish < MOST) return;
      shown.current = true;
      const old = readBest(mode);
      const record = old === null || s.finish < old;
      if (record) saveBest(mode, s.finish);
      const top = record ? s.finish : old;
      if (mode === 'field') setBest(top);
      const { id } = runner.pair.horse;
      const camp = mode === 'field' ? readCamp(id) : null;
      const ready = camp !== null && camp.day >= DAYS;
      setResult({ time: s.finish, best: top, record, rate, mode, place: placeOf(field, 0), before: goal.current, camp: ready ? verdictOf(camp).title : null });
      digest(field);
      // 調整の効き目は 1 レースだけ。次は、新しい体調から始める
      if (ready) { saveCamp(id, null); runner.form = 0; }
      soil(id);
      // 1 頭の練習には、着順の発表がない
      go(mode === 'field' ? 'judge' : 'result');
      if (mode === 'field') sound.tune(placeOf(field, 0) === 1);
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
        hear: (f) => { if (view.current.mode !== 'menu' && !(shown.current && view.current.mode === 'race')) sound.follow(f); },
        shot: (id) => { if (id) setShot(id); else toResult(); },
        error: fail,
      });
      return () => scene.dispose();
    } catch (e) {
      console.error(e);
      queueMicrotask(() => fail('3D 表示を開始できませんでした。WebGL に対応したブラウザでお試しください。'));
    }
  }, [runner, sound, attempt, go, toResult, digest]);
  useEffect(() => () => sound.dispose(), [sound]);

  // 組を選ぶ札に隠れない所へ、馬を置く
  useEffect(() => {
    const [stage, box] = [host.current, card.current];
    if (!stage || !box) return;
    const measure = () => {
      const [s, b] = [stage.getBoundingClientRect(), box.getBoundingClientRect()];
      const wide = b.width > s.width * 0.75;
      view.current.coverBottom = wide ? Math.min(0.7, Math.max(0, s.bottom - b.top) / s.height) : 0;
      view.current.coverSide = wide ? 0 : Math.min(0.6, Math.max(0, s.right - b.left) / s.width);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(box);
    return () => observer.disconnect();
  }, [phase, status]);

  const pause = useCallback(() => { if (phase === 'race') go('pause'); }, [phase, go]);
  /** 用意してある 8 頭のレースを始める。一度走った後なら、新しい路面で並び直す */
  const run = useCallback((mode: Mode, fresh: boolean) => {
    shown.current = false;
    clearTimeout(digesting.current);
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
  const replay = useCallback(() => {
    if (runner.marks.length === 0) return;
    view.current.rerun = new Rerun(runner.marks, runner.tape.inputs);
    setShot(view.current.rerun.id);
    sound.start();
    go('replay');
  }, [runner, sound, go]);
  const nextShot = useCallback(() => view.current.rerun?.skip(), []);
  const toMenu = useCallback(() => { runner.restart(newSeed()); setField(runner.field); go('menu'); }, [runner, go]);
  const choose = useCallback((p: Pair) => { runner.choose(p, formOf(readCamp(p.horse.id))); saveChoice(p); setPair(p); setField(runner.field); }, [runner]);
  const press = useCallback((a: Act) => { runner.act(a); setField(runner.field); }, [runner]);
  const steer = useCallback((v: number) => { runner.steer(v); }, [runner]);
  const rein = useCallback((v: boolean) => { runner.rein(v); }, [runner]);
  const look = useCallback(() => {
    const next: Eye = view.current.eye === 'chase' ? 'rider' : 'chase';
    view.current.eye = next;
    setEye(next);
  }, []);

    const back = useCallback(() => { if (phase === 'judge' || phase === 'replay') toResult(); else pause(); }, [phase, toResult, pause]);
  useBackGuard(phase === 'race' || phase === 'replay', phase === 'menu', back);

  // 画面を離れたら止める
  useEffect(() => {
    const away = () => {
      if (phase === 'race') { if (document.hidden) pause(); } else sound.hush(document.hidden || phase === 'pause');
    };
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, [phase, sound, pause]);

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
    status, error, phase, field, race: field.entries[0].state, fps, pair, eye, muted, best, result, aim, shot,
    retry: () => { setStatus('loading'); setError(''); setAttempt((n) => n + 1); },
    toggleSound: () => { sound.mute(!muted); setMuted(!muted); },
    choose, start, practice, again, pause, resume, toMenu, toResult, replay, nextShot, press, steer, rein, look,
  };
  return { host, button, card, ui };
}
export type RaceControls = ReturnType<typeof useRace>['ui'];
