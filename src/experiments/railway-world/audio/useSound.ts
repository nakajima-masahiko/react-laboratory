import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Run } from '../engine';
import { AudioEngine } from './AudioEngine';
import { loadSettings, storage, type Levels } from './settings';

export function useSound(
  run: Run,
  cursor: RefObject<number>,
  sky: RefObject<number>,
  streetTime: RefObject<number>,
  station: number,
  mode: number,
  selected: number,
  rate: number,
  blocked: boolean,
) {
  const [levels, save] = useState(loadSettings);
  const [enabled, enable] = useState(false);
  const [message, show] = useState('');
  const [error, fail] = useState(false);
  const timeout = useRef(0);
  const current = useRef<{ ctx: AudioContext; audio: AudioEngine } | null>(null);
  function change(v: Levels) {
    save(v);
    current.current?.audio.mix.level(v);
    try {
      localStorage.setItem(storage, JSON.stringify(v));
    } catch {
      /* session only */
    }
  }
  function toggle() {
    if (current.current) {
      const { ctx, audio } = current.current;
      current.current = null;
      audio.reset();
      audio.mix.buses.master.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
      window.setTimeout(() => void ctx.close(), 40);
      enable(false);
      show('');
      return;
    }
    let opening: AudioContext | undefined;
    try {
      const ctx = new AudioContext();
      opening = ctx;
      const audio = new AudioEngine(ctx, run, ({ text }) => {
        window.clearTimeout(timeout.current);
        show(text);
        timeout.current = window.setTimeout(() => show(''), 3500);
      });
      current.current = { ctx, audio };
      audio.mix.level(levels);
      fail(false);
      enable(true);
      void ctx.resume().catch(() => {
        if (current.current?.ctx === ctx) {
          toggle();
          fail(true);
        }
      });
    } catch {
      void opening?.close();
      current.current = null;
      enable(false);
      fail(true);
    }
  }
  useEffect(
    () => () => {
      window.clearTimeout(timeout.current);
      void current.current?.ctx.close();
      current.current = null;
    },
    [],
  );
  useEffect(() => {
    const active = current.current;
    if (!enabled || !active) return;
    const { ctx, audio } = active;
    audio.scenario(run);
    let timer = 0;
    const tick = () =>
      audio.update(
        cursor.current,
        station,
        mode,
        selected,
        rate,
        sky.current,
        ctx.currentTime,
        280 + streetTime.current,
      );
    function sync() {
      window.clearInterval(timer);
      if (blocked || document.hidden) {
        audio.reset();
        void ctx.suspend();
      } else {
        if (ctx.state === 'suspended') void ctx.resume();
        tick();
        timer = window.setInterval(tick, rate ? 25 : 80);
      }
    }
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [enabled, blocked, run, cursor, sky, streetTime, station, mode, selected, rate]);
  return {
    enabled,
    levels,
    toggle,
    change,
    error,
    message: levels.announcement && levels.master && rate && !blocked ? message : '',
    seek: useCallback(() => {
      current.current?.audio.reset();
      show('');
    }, []),
  };
}
