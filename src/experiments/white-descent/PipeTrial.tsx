import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Controls } from "./Controls";
import { neutralPad, type PadState } from "./cross";
import { HalfPipe, PERFECT, PIPE_LENGTH, type Flight, type PipeInput, type Timing } from "./half-pipe";
import { mountPipe } from "./half-pipe-scene";
import { alpine } from "./palette";
import { pipeAudio } from "./pipe-audio";
import "./cross.css";
import "./styles.css";
import "./pipe.css";

// AURORA PIPE, stage 1: one pipe to find out how it feels to climb a wall and
// fly. No score and no rivals yet.
const labels = ["前", "後ろ"] as const;
const timings: Record<Timing, string> = { perfect: "ぴったり！", good: "いいジャンプ", early: "少し早い", none: "" };
const theme = Object.fromEntries(Object.entries(alpine).map(([k, v]) => ["--wd-" + k, v])) as CSSProperties;
const keys: Record<string, "left" | "right" | "up" | "down"> = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
};
type Shown = {
  phase: HalfPipe["phase"];
  height: string;
  speed: number;
  best: string;
  progress: number;
  ready: boolean;
  aloft: boolean;
  timing: Timing;
};
const shown = (run: HalfPipe): Shown => {
  const lip = run.toLip;
  return {
    phase: run.phase,
    height: run.height.toFixed(1),
    speed: Math.round(run.speed * 3.6),
    best: run.best.toFixed(1),
    progress: Math.min(100, Math.round((run.d / PIPE_LENGTH) * 100)),
    ready: lip !== null && lip < PERFECT,
    aloft: run.mode === "air" && run.wall !== 0,
    timing: run.timing,
  };
};
declare global {
  interface Window {
    __HALF_PIPE__?: { run: HalfPipe; manual: (on: boolean) => void };
  }
}

export default function PipeTrial() {
  const host = useRef<HTMLDivElement>(null);
  const [run] = useState(() => new HalfPipe());
  const [input] = useState<PipeInput>(() => ({ steer: 0, tuck: false, brake: false }));
  const held = useRef({ keys: new Set<string>(), pad: neutralPad() });
  const audio = useRef<ReturnType<typeof pipeAudio> | null>(null);
  const [view, setView] = useState(() => shown(run));
  const [last, setLast] = useState<{ flight: Flight; id: number } | null>(null);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");

  const settle = useCallback(() => {
    const { keys, pad } = held.current,
      on = (k: string) => Number(keys.has(k));
    input.steer = pad.steer || on("right") - on("left");
    input.tuck = pad.tuck || keys.has("up");
    input.brake = pad.brake || keys.has("down");
  }, [input]);
  const release = useCallback(() => {
    held.current.keys.clear();
    held.current.pad = neutralPad();
    settle();
  }, [settle]);
  const begin = useCallback(() => {
    try {
      audio.current ??= pipeAudio();
      void audio.current.resume();
    } catch {
      // No sound here: the ride goes on without.
    }
    release();
    setLast(null);
    run.start();
    setView(shown(run));
  }, [run, release]);
  const pause = useCallback(() => {
    run.pause();
    release();
    setView(shown(run));
  }, [run, release]);
  const resume = useCallback(() => {
    run.resume();
    setView(shown(run));
  }, [run]);

  useEffect(() => {
    if (!host.current) return;
    let landed = 0,
      manual = false,
      since = 0,
      was = "";
    if (import.meta.env.DEV || import.meta.env.VITE_WHITE_DESCENT_TEST === "1")
      window.__HALF_PIPE__ = { run, manual: (on) => (manual = on) };
    const frame = (dt: number) => {
      if (!manual) run.advance(dt, input);
      audio.current?.update(run);
      if (run.flights.length < landed) landed = 0;
      if (run.flights.length > landed) {
        landed = run.flights.length;
        const flight = run.flights[landed - 1];
        if (flight.height || flight.landing === "fall") setLast({ flight, id: landed });
      }
      since += dt;
      const now = shown(run),
        // At once when it matters, ten times a second for the numbers.
        key = [now.phase, now.ready, now.aloft, now.timing].join();
      if (key === was && since < 0.1) return;
      was = key;
      since = 0;
      setView(now);
    };
    try {
      return mountPipe(host.current, run, input, frame, setError);
    } catch {
      queueMicrotask(() => setError("このブラウザーでは3D表示を開始できませんでした。"));
    }
  }, [run, input]);
  useEffect(
    () => () => {
      audio.current?.close();
      audio.current = null;
    },
    [],
  );
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && run.phase === "riding") {
        e.preventDefault();
        if (!e.repeat) run.jump();
        return;
      }
      if (e.code === "KeyR" && !e.repeat && run.phase !== "ready") return begin();
      if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) return run.phase === "paused" ? resume() : pause();
      const key = keys[e.code];
      if (!key || run.phase !== "riding") return;
      e.preventDefault();
      held.current.keys.add(key);
      settle();
    };
    const up = (e: KeyboardEvent) => {
      const key = keys[e.code];
      if (key) held.current.keys.delete(key);
      settle();
    };
    const hidden = () => document.hidden && pause();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [run, begin, pause, resume, release, settle]);

  const riding = view.phase === "riding";
  const flights = run.flights.filter((f) => f.height > 0);
  return (
    <main className="white-descent wd-pipe" style={theme} data-phase={view.phase}>
      <div ref={host} className="wd-pipe-scene" />
      {view.phase !== "ready" && (
        <div className="wd-pipe-top">
          <div>
            <span>高さ</span>
            <b data-testid="pipe-height">{view.height}</b> m
          </div>
          <div>
            <span>最高</span>
            <b>{view.best}</b> m
          </div>
          <div>
            <span>速さ</span>
            <b>{view.speed}</b> km/h
          </div>
          <button onClick={() => { setMuted(!muted); audio.current?.mute(!muted); }} aria-label="音を消す" aria-pressed={muted}>
            {muted ? "音 ×" : "音 ♪"}
          </button>
          {riding && <button onClick={pause} aria-label="一時停止">Ⅱ</button>}
          <i style={{ width: `${view.progress}%` }} />
        </div>
      )}
      {riding && view.aloft && view.timing !== "none" && (
        <div className="wd-pipe-pop" data-timing={view.timing}>{timings[view.timing]}</div>
      )}
      {riding && !view.aloft && last && (
        <div className="wd-pipe-trick" key={last.id} role="status" data-landing={last.flight.landing}>
          <b>{last.flight.name}</b>
          {last.flight.landing !== "fall" && (
            <span>
              {last.flight.height.toFixed(1)} m{last.flight.landing === "rough" ? "・着地が乱れた" : ""}
            </span>
          )}
        </div>
      )}
      {riding && (
        <div className="wd-pipe-ride" data-ready={view.ready}>
          <Controls
            pad={(_, state: PadState | null) => {
              held.current.pad = state ?? neutralPad();
              settle();
            }}
            touch={(_, action, value) => {
              if (action === "jump" && value) run.jump();
            }}
            interrupt={release}
            labels={labels}
            preventTapThrough
          />
        </div>
      )}
      {(view.phase !== "riding" || error) && (
        <div className="wd-pipe-card">
          {error ? (
            <p role="alert">{error}</p>
          ) : view.phase === "ready" ? (
            <>
              <h1>AURORA PIPE</h1>
              <p>試作・パイプ1本。左右の壁を登って、夜空へ飛び出そう。</p>
              <ul>
                <li><b>登る</b>何もしなくても壁から壁へ滑ります。進む向きへ十字を倒すと、壁へまっすぐ登ります。</li>
                <li><b>飛ぶ</b>壁の上の橙の線に着く直前に「ジャンプ」。ぴったりなほど高く飛びます。</li>
                <li><b>回る</b>空中で十字を左右に倒すと横回転、上下で宙返り。着地の前に指を離すと、姿勢が戻ります。</li>
              </ul>
              <button className="wd-primary" onClick={begin}>滑りはじめる <span>→</span></button>
              <small>PC：矢印キーで十字、スペースでジャンプ</small>
            </>
          ) : view.phase === "paused" ? (
            <>
              <h2>一時停止中</h2>
              <button className="wd-primary" onClick={resume}>続ける <span>→</span></button>
              <button className="wd-secondary" onClick={begin}>はじめから</button>
            </>
          ) : (
            <>
              <h2>最高 {view.best} m</h2>
              <p>
                {flights.length}回飛んで、ぴったりは{flights.filter((f) => f.timing === "perfect").length}回、転倒は{run.falls}回でした。
              </p>
              <button className="wd-primary" onClick={begin}>もう一度 <span>→</span></button>
            </>
          )}
        </div>
      )}
    </main>
  );
}
