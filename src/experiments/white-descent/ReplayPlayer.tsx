import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { replayOrder, replayViews, type ReplayView } from "./camera";
import { courseById } from "./courses";
import { Descent, emptyInput } from "./engine";
import { alpine } from "./palette";
import { loadSettings } from "./records";
import { older, rates, Replay, type SavedRun } from "./replay";
import { mountDescent } from "./scene";
import { pickSky } from "./sky";
import { conditions, weathers } from "./weather";
import { weatherSky } from "./weather-scene";

const SKIP = 5;

// Watching a saved run (#154): the same mountain and skier as the game, put
// along the recorded path. Nothing here can change a record.
export function ReplayPlayer({
  saved,
  onClose,
}: {
  saved: SavedRun;
  onClose: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [settings] = useState(loadSettings);
  const [camera, setCamera] = useState<ReplayView>(settings.camera);
  const view = useRef(camera);
  useEffect(() => {
    view.current = camera;
  }, [camera]);
  const [{ race, input, replay }] = useState(() => {
    const course = conditions(courseById(saved.course), saved.weather);
    const race = new Descent(saved.seed, { lowMotion: settings.lowMotion }, undefined, course);
    const input = emptyInput();
    return { race, input, replay: new Replay(saved, race, input) };
  });
  // What the bar shows; the scene reports ten times a second.
  const look = useCallback(
    () => ({
      time: replay.time,
      playing: replay.playing,
      rate: replay.rate,
      speed: Math.round(race.speed * 3.6),
    }),
    [replay, race],
  );
  const [now, setNow] = useState(look);
  const act = (change: () => void) => {
    change();
    setNow(look());
  };
  const [error, setError] = useState("");
  const [sky] = useState(() =>
    saved.weather !== "clear"
      ? weatherSky[saved.weather]
      : settings.sky === "auto"
        ? pickSky(saved.at % 2 ** 31)
        : settings.sky,
  );
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    const scheduled = requestAnimationFrame(() => {
      try {
        cleanup = mountDescent(
          host.current!,
          race,
          input,
          () => setNow(look()),
          setError,
          undefined,
          sky,
          {
            camera: () => view.current,
            quality: () => settings.quality,
            gates: () => saved.mode === "race",
            replay,
          },
        );
      } catch {
        setError(
          "3D描画を開始できません。WebGLを有効にしてページを再読み込みしてください。",
        );
      }
    });
    return () => {
      cancelAnimationFrame(scheduled);
      cleanup?.();
    };
  }, [race, input, replay, look, saved, settings, sky]);
  const play = useRef<HTMLButtonElement>(null);
  useEffect(() => play.current?.focus(), []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const at = e.target instanceof HTMLElement ? e.target.tagName : "";
      if (e.code === "Escape") return onClose();
      // The bar's own controls keep their keys.
      if (at === "INPUT" || at === "SELECT") return;
      if (e.code === "ArrowLeft") replay.seek(replay.time - SKIP);
      else if (e.code === "ArrowRight") replay.seek(replay.time + SKIP);
      else if (e.code === "Space" && at !== "BUTTON" && at !== "A" && !e.repeat)
        replay.toggle();
      else if (e.code === "KeyV" && !e.repeat)
        setCamera((c) => replayOrder[(replayOrder.indexOf(c) + 1) % replayOrder.length]);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [replay, onClose]);
  const name = race.course.name;
  return (
    <main
      className="white-descent"
      data-testid="wd-replay"
      data-phase="replay"
      data-playing={now.playing}
      data-weather={saved.weather}
      style={
        Object.fromEntries(
          Object.entries(alpine).map(([k, v]) => [`--wd-${k}`, v]),
        ) as CSSProperties
      }
    >
      <div ref={host} className="wd-scene" />
      <header className="wd-header wd-replay-head">
        <div>
          <b>{name}</b>
          <small>
            リプレイ · {weathers[saved.weather].label} ·{" "}
            {saved.mode === "race"
              ? `${saved.run.score.toFixed(2)} 秒`
              : `${saved.tricks.toLocaleString("en-US")} 点`}
            {older(saved) && " · 以前の版の記録"}
          </small>
        </div>
        <button onClick={onClose}>閉じる</button>
      </header>
      <section className="wd-replay-bar" aria-label="再生の操作">
        <input
          type="range"
          aria-label="再生位置"
          aria-valuetext={`${now.time.toFixed(1)} 秒`}
          min={0}
          max={replay.end}
          step="any"
          value={now.time}
          onChange={(e) => act(() => replay.seek(Number(e.target.value)))}
          onKeyDown={(e) => {
            // step="any" leaves the arrow keys without a sensible step.
            const by = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[e.key];
            if (!by) return;
            e.preventDefault();
            act(() => replay.seek(replay.time + by * SKIP));
          }}
        />
        <div>
          <button
            ref={play}
            className="wd-replay-play"
            aria-label={now.playing ? "停止" : "再生"}
            onClick={() => act(() => replay.toggle())}
          >
            {now.playing ? "Ⅱ" : "▶"}
          </button>
          <span data-testid="wd-replay-time">
            {now.time.toFixed(1)} <small>/ {replay.end.toFixed(1)} 秒</small>
          </span>
          <span className="wd-replay-speed">
            {now.speed} <small>km/h</small>
          </span>
          <select
            aria-label="再生速度"
            value={now.rate}
            onChange={(e) => act(() => (replay.rate = Number(e.target.value)))}
          >
            {rates.map((r) => (
              <option key={r} value={r}>
                {r}倍
              </option>
            ))}
          </select>
          <select
            aria-label="視点"
            value={camera}
            onChange={(e) => setCamera(e.target.value as ReplayView)}
          >
            {replayOrder.map((k) => (
              <option key={k} value={k}>
                {replayViews[k]}
              </option>
            ))}
          </select>
        </div>
      </section>
      {error && (
        <div className="wd-error" role="alert">
          {error}
          <button onClick={onClose}>戻る</button>
        </div>
      )}
    </main>
  );
}
