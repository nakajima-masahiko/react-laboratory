import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Tennis } from './game/engine';
import type { GameEvent, TennisInput } from './game/engine';
import type { ShotType } from './game/fighter';
import { STANDARD, loadShowPath, saveShowPath } from './forms';
import type { MotionSet } from './game/contact';
import { loadLook, saveLook } from './players';
import type { Look } from './players';
import { mountScene } from './render/scene';
import type { LabState, SceneOptions, ViewState } from './render/scene';
import { TennisSound } from './sound';

export interface Feedback { id: number; text: string; tone: 'perfect' | 'good' | 'early' | 'late' | 'auto'; speed: number; offset?: number; shot?: ShotType }

const SHOT_KEYS: Record<string, ShotType> = {
  Space: 'drive', KeyZ: 'drive', KeyJ: 'drive', KeyX: 'slice', KeyK: 'slice', KeyC: 'lob', KeyL: 'lob', KeyV: 'drop',
};
const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];

function feedbackOf(e: Extract<GameEvent, { type: 'hit' }>, id: number): Feedback {
  if (e.auto === false) {
    // かんたん操作。押した瞬間のずれを、そのまま見せる
    const tone = e.quality > 0.92 ? 'perfect' : e.timing < 0 ? 'early' : 'late';
    return { id, tone, speed: e.speed, offset: e.timing, shot: e.power !== undefined && e.shot !== 'serve' ? e.shot : undefined, text: { perfect: e.just ? 'ジャスト！' : 'PERFECT', early: '早い', late: '遅い' }[tone] };
  }
  if (e.auto) return { id, tone: 'auto', speed: e.speed, text: '自動で返球' };
  const tone = e.quality > 0.92 ? 'perfect' : e.quality > 0.68 ? 'good' : e.timing < 0 ? 'early' : 'late';
  return { id, tone, speed: e.speed, text: { perfect: 'PERFECT', good: 'GOOD', early: '早い', late: '遅い' }[tone] };
}

export function useTennis(playerSet: MotionSet) {
  const [game] = useState(() => new Tennis(STANDARD, STANDARD, Date.now() % 100000));
  const [sound] = useState(() => new TennisSound());
  const [lab] = useState<LabState>(() => ({
    active: false, motion: STANDARD.forehand, compare: null, time: -0.8, playing: true, speed: 0.35,
    skeleton: true, yaw: 2.6, pitch: 0.12, distance: 4.2,
  }));
  const [view] = useState<ViewState>(() => ({ path: loadShowPath(), look: loadLook(), picking: false }));
  const host = useRef<HTMLDivElement>(null);
  const [, setTick] = useState(0);
  const [fps, setFps] = useState(60);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [error, setError] = useState('');
  const [faces, setFaces] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [audio, setAudio] = useState(false);
  const [light, setLight] = useState(() => matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600);
  const muted = useRef(false);
  /** 力をためるために押しているキー */
  const charging = useRef('');
  const held = useRef(new Set<string>());

  useEffect(() => {
    game.fighters[0].motions = playerSet;
  }, [game, playerSet]);

  const syncKeys = useCallback(() => {
    const has = (...k: string[]) => (k.some((v) => held.current.has(v)) ? 1 : 0);
    game.input = {
      x: has('ArrowRight', 'KeyD') - has('ArrowLeft', 'KeyA'),
      y: has('ArrowUp', 'KeyW') - has('ArrowDown', 'KeyS'),
    };
    if (charging.current) game.aimTo({ x: game.input.x * 0.8, y: 0 });
  }, [game]);
  const release = useCallback(() => {
    held.current.clear();
    charging.current = '';
    game.cancelCharge();
    game.input = { x: 0, y: 0 };
  }, [game]);

  const options = useMemo<SceneOptions>(
    () => ({ light, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches }),
    [light],
  );
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let count = 0;
    let handle: ReturnType<typeof mountScene> | undefined;
    // StrictMode の二重実行で WebGL を 2 つ作らないよう 1 フレーム待つ
    const raf = requestAnimationFrame(() => {
      try {
        handle = mountScene(
          el, game, lab, options, view,
          (events) => {
            sound.play(events);
            for (const e of events) {
              if (e.type !== 'hit' || e.side !== 0) continue;
              setFeedback(feedbackOf(e, ++count));
              // 対応する端末（主に Android）だけ、手応えを振動で返す
              if (e.auto === false) navigator.vibrate?.(e.just ? 36 : e.quality > 0.92 ? 24 : 12);
            }
          },
          (v) => {
            setFps(v);
            setTick((t) => t + 1);
          },
          (message) => {
            game.pause();
            setError(message);
          },
          setFaces,
        );
      } catch (e) {
        setError(`3D 描画を開始できませんでした。${e instanceof Error ? e.message : ''}`);
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      handle?.dispose();
    };
  }, [game, lab, options, view, sound, attempt]);
  useEffect(() => () => sound.dispose(), [sound]);

  useEffect(() => {
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLElement && ['SELECT', 'INPUT', 'TEXTAREA'].includes(t.tagName);
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || lab.active) return;
      if (e.code === 'Escape' && game.phase !== 'title' && game.phase !== 'over') {
        e.preventDefault();
        if (game.phase === 'paused') game.resume();
        else game.pause();
        release();
        setTick((t) => t + 1);
        return;
      }
      if (['title', 'over', 'paused'].includes(game.phase)) return;
      if (SHOT_KEYS[e.code]) {
        e.preventDefault();
        if (e.repeat) return;
        if (!game.skill) game.press(SHOT_KEYS[e.code]);
        else if (!charging.current) {
          charging.current = e.code;
          game.hold(SHOT_KEYS[e.code], { x: game.input.x * 0.8, y: 0 });
        }
      } else if (MOVE_KEYS.includes(e.code)) {
        e.preventDefault();
        held.current.add(e.code);
        syncKeys();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (charging.current === e.code) {
        charging.current = '';
        game.letFly();
      }
      if (held.current.delete(e.code)) syncKeys();
    };
    const hide = () => {
      if (document.hidden) {
        release();
        game.pause();
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [game, lab, release, syncKeys]);

  return {
    game, lab, host, fps, feedback, error, audio, light, setLight,
    showPath: view.path,
    togglePath: useCallback(() => {
      view.path = !view.path;
      saveShowPath(view.path);
      setTick((t) => t + 1);
    }, [view]),
    look: view.look,
    faces,
    picking: view.picking,
    changeLook: useCallback((look: Look) => {
      view.look = look;
      saveLook(look);
      setTick((t) => t + 1);
    }, [view]),
    setPicking: useCallback((on: boolean) => {
      view.picking = on;
      setTick((t) => t + 1);
    }, [view]),
    refresh: useCallback(() => setTick((t) => t + 1), []),
    /** フォーム研究の表示を変える */
    editLab: useCallback((patch: Partial<LabState>) => {
      Object.assign(lab, patch);
      setTick((t) => t + 1);
    }, [lab]),
    tapAt: useCallback((v: TennisInput) => { game.tapAt(v); }, [game]),
    setInput: useCallback((v: TennisInput) => { game.input = v; }, [game]),
    toggleAudio: useCallback(() => {
      muted.current = sound.enabled;
      void sound.toggle().then(setAudio);
    }, [sound]),
    /** 試合の始めに音を出す。自分で切った人には出さない */
    startAudio: useCallback(() => {
      if (!sound.enabled && !muted.current) void sound.toggle().then(setAudio);
    }, [sound]),
    retry: useCallback(() => { setError(''); setAttempt((a) => a + 1); }, []),
  };
}
