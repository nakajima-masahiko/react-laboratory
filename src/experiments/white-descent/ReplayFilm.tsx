import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { replayOrder, replayViews, type ReplayView } from "./camera";
import { courseById } from "./courses";
import { BITRATE, canFilm, filmReplay, FPS, framesOf, shapes, type Shape } from "./film";
import type { Orbit } from "./orbit";
import { rates, type SavedRun } from "./replay";
import type { Sky } from "./sky";

// Parts of a run one can film from where the replay stands (s).
const PARTS = [10, 30];

const clock = (seconds: number) => {
  const s = Math.max(1, Math.round(seconds));
  return s < 60 ? `${s}秒` : `${Math.floor(s / 60)}分${s % 60 ? `${s % 60}秒` : ""}`;
};
const megabytes = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6))} MB`;
const fileName = (saved: SavedRun, rate: number) => {
  const d = new Date(saved.at),
    two = (n: number) => String(n).padStart(2, "0");
  const name = courseById(saved.course).name.replace(/[^A-Za-z0-9]+/g, "-");
  return `WHITE-DESCENT_${name}_${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}_x${rate}.mp4`;
};

type Stage =
  | { is: "asking"; problem?: string }
  | { is: "making"; done: number; left: number | null }
  | { is: "made"; file: File; url: string };

// Makes a video of a replay on this device and hands it over as a file (#154).
export function ReplayFilm({
  saved,
  at,
  end,
  rate: watched,
  view,
  onView,
  orbit,
  sky,
  lowMotion,
  onClose,
}: {
  saved: SavedRun;
  at: number;
  end: number;
  rate: number;
  view: ReplayView;
  /** The replay goes over to the view picked here. */
  onView: (view: ReplayView) => void;
  /** Where the free view stands: as it was last turned. */
  orbit: Orbit;
  sky?: Sky;
  lowMotion: boolean;
  onClose: () => void;
}) {
  const card = useRef<HTMLDivElement>(null),
    screen = useRef<HTMLDivElement>(null);
  const [rate, setRate] = useState(watched);
  const [part, setPart] = useState(0); // seconds; 0 is all of it
  const [shape, setShape] = useState<Shape>(() =>
    innerHeight > innerWidth ? "tall" : "wide",
  );
  const [stage, setStage] = useState<Stage>({ is: "asking" });
  const from = part ? Math.max(0, Math.min(at, end - part)) : 0;
  const cut = { from, to: part ? Math.min(end, from + part) : end, rate };
  const length = framesOf(cut, end) / FPS;

  const work = useRef<AbortController | null>(null);
  useEffect(() => () => work.current?.abort(), []);
  const url = stage.is === "made" ? stage.url : "";
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  // The pressed button is gone with its stage; keep the keys in the dialog.
  useEffect(() => card.current?.focus(), [stage.is]);

  const make = async () => {
    const job = new AbortController();
    work.current = job;
    // The pictures are drawn into the next stage's screen: it has to be there.
    flushSync(() => setStage({ is: "making", done: 0, left: null }));
    // A phone left alone goes dark after a while, and stops working.
    let awake: WakeLockSentinel | undefined;
    const stayAwake = async () => {
      try {
        if (document.hidden || job.signal.aborted) return;
        const lock = await navigator.wakeLock?.request("screen");
        if (job.signal.aborted) void lock?.release();
        else awake = lock;
      } catch {
        // Not allowed, on a low battery for one: it works while touched.
      }
    };
    void stayAwake();
    // The browser takes it back whenever the page is hidden.
    document.addEventListener("visibilitychange", stayAwake);
    const began = performance.now();
    let told = 0;
    try {
      const blob = await filmReplay({
        host: screen.current!,
        saved,
        cut,
        shape,
        view,
        orbit,
        sky,
        lowMotion,
        signal: job.signal,
        onProgress: (n, all) => {
          const now = performance.now();
          if (now - told < 250) return;
          told = now;
          const spent = (now - began) / 1000;
          setStage({
            is: "making",
            done: n / all,
            left: spent > 2 ? (spent / n) * (all - n) : null,
          });
        },
      });
      if (job.signal.aborted) return;
      const file = new File([blob], fileName(saved, rate), { type: blob.type });
      setStage({ is: "made", file, url: URL.createObjectURL(file) });
    } catch (e) {
      if (!job.signal.aborted)
        setStage({
          is: "asking",
          problem: e instanceof Error && e.message ? e.message : "動画を作れませんでした。",
        });
    } finally {
      job.abort();
      document.removeEventListener("visibilitychange", stayAwake);
      void awake?.release();
    }
  };
  const stop = () => {
    work.current?.abort();
    setStage({ is: "asking" });
  };
  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file] });
    } catch {
      // Closed without choosing; the file is still here.
    }
  };
  const shareable =
    stage.is === "made" && Boolean(navigator.canShare?.({ files: [stage.file] }));
  const keys = (e: KeyboardEvent) => {
    e.stopPropagation();
    // Work under way is only given up with its own button.
    if (e.key === "Escape" && stage.is !== "making") onClose();
  };
  const able = canFilm();

  return (
    <div
      className="wd-map"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wd-film-title"
      data-testid="wd-film"
      data-stage={stage.is}
      onKeyDown={keys}
    >
      <div ref={card} tabIndex={-1} className="wd-map-card wd-rival-card wd-film">
        <header>
          <h2 id="wd-film-title">動画を保存</h2>
          {stage.is !== "making" && (
            <button className="wd-map-close" onClick={onClose} aria-label="閉じる">
              ×
            </button>
          )}
        </header>
        {stage.is === "asking" && !able && (
          <p role="alert">
            このブラウザーでは動画を作れません。新しい Chrome か Safari でお試しください。
          </p>
        )}
        {stage.is === "asking" && able && (
          <>
            {stage.problem && <p role="alert">{stage.problem}</p>}
            <div className="wd-film-options">
              <label>
                動画の速度
                <select value={rate} onChange={(e) => setRate(Number(e.target.value))}>
                  {rates.map((r) => (
                    <option key={r} value={r}>
                      {r}倍{r < 1 ? "（スロー）" : r > 1 ? "（早送り）" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                範囲
                <select value={part} onChange={(e) => setPart(Number(e.target.value))}>
                  <option value={0}>全部</option>
                  {PARTS.filter((p) => p < end).map((p) => (
                    <option key={p} value={p}>
                      {Math.max(0, Math.min(at, end - p)).toFixed(1)}秒から{p}秒間
                    </option>
                  ))}
                </select>
              </label>
              <label>
                動画の視点
                <select value={view} onChange={(e) => onView(e.target.value as ReplayView)}>
                  {replayOrder.map((k) => (
                    <option key={k} value={k}>
                      {k === "free" ? "自由（回した角度）" : replayViews[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                向き
                <select value={shape} onChange={(e) => setShape(e.target.value as Shape)}>
                  <option value="tall">縦長</option>
                  <option value="wide">横長</option>
                </select>
              </label>
            </div>
            <p data-testid="wd-film-size">
              できる動画: {clock(length)}・約{megabytes((length * BITRATE) / 8)}
              。音は入りません。
              {view !== "free" && "好きな角度で撮るには、閉じてリプレイの画面をドラッグして回します。"}
            </p>
            <button className="wd-film-go" onClick={make}>
              動画を作る
            </button>
          </>
        )}
        {stage.is === "making" && (
          <>
            <div
              ref={screen}
              className="wd-film-screen"
              style={{ aspectRatio: `${shapes[shape].width} / ${shapes[shape].height}` }}
            />
            <progress aria-label="動画の進み具合" max={1} value={stage.done} />
            <p data-testid="wd-film-progress">
              {Math.floor(stage.done * 100)}%
              {stage.left !== null && `・残り 約${clock(stage.left)}`}
              <br />
              できあがるまで、この画面を開いたままにしてください。
            </p>
            <button onClick={stop}>中止</button>
          </>
        )}
        {stage.is === "made" && (
          <>
            <video
              className="wd-film-screen"
              style={{ aspectRatio: `${shapes[shape].width} / ${shapes[shape].height}` }}
              src={stage.url}
              controls
              autoPlay
              playsInline
              muted
              loop
            />
            <p>動画ができました（{megabytes(stage.file.size)}）。</p>
            <div className="wd-film-done">
              <a className="wd-film-go" href={stage.url} download={stage.file.name}>
                端末に保存
              </a>
              {shareable && <button onClick={() => share(stage.file)}>共有</button>}
              <button onClick={() => setStage({ is: "asking" })}>作り直す</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
