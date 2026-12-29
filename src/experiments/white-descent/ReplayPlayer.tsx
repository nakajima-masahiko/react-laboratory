import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { replayOrder, replayViews, type ReplayView } from "./camera";
import { Descent, emptyInput } from "./engine";
import { behind, turn, zoom } from "./orbit";
import { paced, paces } from "./pace";
import { ReplayFilm } from "./ReplayFilm";
import { alpine } from "./palette";
import { currentWear } from "./progress";
import { loadSettings } from "./records";
import { older, rates, Replay, skiedOn, type SavedRun } from "./replay";
import { mountDescent } from "./scene";
import { pickSky } from "./sky";
import { conditions, weathers } from "./weather";
import { weatherSky } from "./weather-scene";

const SKIP = 5;
const NUDGE = 15; // pixels of drag one key press stands for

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
  const [wear] = useState(currentWear);
  const [camera, setCamera] = useState<ReplayView>(settings.camera);
  const view = useRef(camera);
  useEffect(() => {
    view.current = camera;
  }, [camera]);
  const [orbit] = useState(behind);
  // Any drag or zoom goes over to the free view, from where the camera is. The
  // scene must see it before its next frame, or it would write over the angle.
  const look360 = useCallback((change: () => void) => {
    view.current = "free";
    setCamera("free");
    change();
  }, []);
  const [{ race, input, replay }] = useState(() => {
    const course = paced(
      conditions(skiedOn(saved), saved.weather),
      saved.pace ?? "standard",
    );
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
      speed: Math.round(race.speed * race.pace * 3.6),
    }),
    [replay, race],
  );
  const [now, setNow] = useState(look);
  const act = (change: () => void) => {
    change();
    setNow(look());
  };
  const [error, setError] = useState("");
  // Making a video of it. The view rests meanwhile: a phone need not hold and
  // draw two mountains.
  const [filming, setFilming] = useState(false);
  const film = useRef<HTMLButtonElement>(null);
  const endFilm = useCallback(() => {
    setFilming(false);
    film.current?.focus();
  }, []);
  const [sky] = useState(() => {
    const hour = race.course.hour ?? saved.weather;
    return hour !== "clear"
      ? weatherSky[hour]
      : settings.sky === "auto"
        ? pickSky(saved.at % 2 ** 31)
        : settings.sky;
  });
  useEffect(() => {
    if (filming) return;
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
            wear: () => wear,
            orbit,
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
  }, [race, input, replay, look, saved, settings, sky, orbit, filming, wear]);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const drag = (e: PointerEvent) => {
    const from = fingers.current.get(e.pointerId);
    if (!from) return;
    const to = { x: e.clientX, y: e.clientY };
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, to);
    if (to.x === from.x && to.y === from.y) return;
    look360(() => {
      if (!other) return turn(orbit, to.x - from.x, to.y - from.y);
      // Two fingers: apart is closer.
      const gap = (p: typeof to) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
      zoom(orbit, gap(from) / gap(to));
    });
  };
  const lift = (e: PointerEvent) => fingers.current.delete(e.pointerId);
  useEffect(() => {
    const el = host.current!;
    // Not passive: a pinch on a trackpad would zoom the page.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      look360(() => zoom(orbit, Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.003)));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [orbit, look360]);
  const play = useRef<HTMLButtonElement>(null);
  useEffect(() => play.current?.focus(), []);
  useEffect(() => {
    if (filming) return;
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
      else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (e.code === "KeyA") look360(() => turn(orbit, NUDGE, 0));
      else if (e.code === "KeyD") look360(() => turn(orbit, -NUDGE, 0));
      else if (e.code === "KeyW") look360(() => turn(orbit, 0, NUDGE));
      else if (e.code === "KeyS") look360(() => turn(orbit, 0, -NUDGE));
      else if (e.key === "+" || e.key === "=") look360(() => zoom(orbit, 0.9));
      else if (e.key === "-") look360(() => zoom(orbit, 1 / 0.9));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [replay, onClose, orbit, look360, filming]);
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
      <div
        ref={host}
        className="wd-scene wd-replay-scene"
        onPointerDown={(e) => {
          if (e.button !== 0 || fingers.current.size > 1) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={drag}
        onPointerUp={lift}
        onPointerCancel={lift}
        onLostPointerCapture={lift}
      />
      {camera !== "free" && (
        <p className="wd-replay-hint">ドラッグで視点を360度回せます</p>
      )}
      <header className="wd-header wd-replay-head">
        <div>
          <b>{name}</b>
          <small>
            <span>リプレイ · </span>
            {weathers[saved.weather].label} ·{" "}
            {saved.pace && `${paces[saved.pace].label} · `}
            {saved.mode === "race"
              ? `${saved.run.score.toFixed(2)} 秒`
              : `${saved.tricks.toLocaleString("en-US")} 点`}
            {older(saved) && " · 以前の版の記録"}
          </small>
        </div>
        <button
          ref={film}
          className="wd-film-open"
          onClick={() => {
            act(() => {
              if (replay.playing) replay.toggle();
            });
            setError("");
            setFilming(true);
          }}
        >
          動画を保存
        </button>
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
      {filming && (
        <ReplayFilm
          saved={saved}
          at={now.time}
          end={replay.end}
          rate={now.rate}
          view={camera}
          onView={setCamera}
          orbit={orbit}
          sky={sky}
          lowMotion={settings.lowMotion}
          onClose={endFilm}
        />
      )}
      {error && (
        <div className="wd-error" role="alert">
          {error}
          <button onClick={onClose}>戻る</button>
        </div>
      )}
    </main>
  );
}
