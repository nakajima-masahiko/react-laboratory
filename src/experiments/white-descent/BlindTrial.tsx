import { initialEdition, readEdition, type Edition } from "./edition";
import { TrialOptions } from "./TrialOptions";
import { useCallback, useState, type CSSProperties } from "react";
import { useDescent } from "./use-descent";
import { Controls } from "./Controls";
import { assignment, type Rating } from "./order";
import { RatingPanel, Results } from "./RatingPanel";
import { alpine } from "./palette";
import { trialLength, type Variant } from "./trial";
import "./trial.css";
import "./cross.css";

function hint(z: number, fox: boolean) {
  if (z > 28 && z < 100)
    return z < 85
      ? "沢まで " + Math.ceil(100 - z) + " m　左右に迂回可"
      : "沢　ジャンプ！";
  if (z > 146 && z < 195)
    return z < 180
      ? "低い岩まで " + Math.ceil(195 - z) + " m"
      : "岩　ジャンプ！";
  if (z > 195 && z < 274) return fox ? "キツネにびっくり！" : "キツネが横断中";
  return "";
}
const defaults = () => ({
  seed: (crypto.getRandomValues(new Uint32Array(1))[0] % 90000) + 10000,
  reverse: false,
  device:
    navigator.maxTouchPoints === 0
      ? "PC"
      : Math.min(innerWidth, innerHeight) >= 600
        ? "タブレット"
        : "スマートフォン",
});
type Setup = ReturnType<typeof defaults>;
const digits = (n: number) => String(n).padStart(2, "0");
function setupVariant(variant: Variant) {
  if (import.meta.env.DEV || import.meta.env.VITE_WHITE_DESCENT_TEST === "1") {
    const v = new URLSearchParams(location.search).get("wdTrial");
    if (v && ["B0", "A", "B", "C", "camera", "spray", "sound"].includes(v))
      return v as Variant;
  }
  return variant;
}

export function BlindTrial({
  enhanced = false,
  play = false,
}: {
  enhanced?: boolean;
  play?: boolean;
}) {
  const [edition, setEdition] = useState<Edition | undefined>(
    enhanced ? initialEdition : undefined,
  );
  const [practice, setPractice] = useState(enhanced);
  const [setup, setSetup] = useState(defaults);
  const [ratings, save] = useState<Rating[]>([]);
  const [muted, setMuted] = useState(false);
  const [lowMotion, setLow] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const order = assignment(setup.seed, setup.reverse);
  return (
    <main
      className={"white-descent wd-trial" + (edition ? " wd-plus" : "")}
      style={
        Object.fromEntries(
          Object.entries(alpine).map(([k, v]) => ["--wd-" + k, v]),
        ) as CSSProperties
      }
    >
      {ratings.length === 4 ? (
        <Results {...setup} ratings={ratings} order={order} edition={edition} />
      ) : (
        <Run
          play={play}
          key={[
            setup.seed,
            setup.reverse,
            ratings.length,
            practice,
            edition?.expert,
            edition?.cross,
            edition?.sky,
          ].join("/")}
          edition={edition}
          setEdition={setEdition}
          practice={practice}
          begin={() => setPractice(false)}
          setup={setup}
          setSetup={setSetup}
          muted={muted}
          setMuted={setMuted}
          lowMotion={lowMotion}
          setLow={setLow}
          number={ratings.length + 1}
          variant={setupVariant(practice ? "sound" : order[ratings.length])}
          onRate={(rating) => save([...ratings, rating])}
        />
      )}
    </main>
  );
}

type RunProps = {
  play: boolean;
  edition?: Edition;
  setEdition: (settings: Edition) => void;
  practice: boolean;
  begin: () => void;
  setup: Setup;
  setSetup: (s: Setup) => void;
  muted: boolean;
  setMuted: (v: boolean) => void;
  lowMotion: boolean;
  setLow: (v: boolean) => void;
  number: number;
  variant: Variant;
  onRate: (r: Rating) => void;
};
function Run({
  play,
  practice,
  begin,
  edition,
  setEdition,
  setup,
  setSetup,
  muted,
  setMuted,
  lowMotion,
  setLow,
  number,
  variant,
  onRate,
}: RunProps) {
  const [muteHistory, logMute] = useState<boolean[][]>([]);
  const [runs, count] = useState(0);
  const [lastVolume, rememberVolume] = useState(0.1);
  const [screen, change] = useState<"ride" | "rate" | "setup">("ride");
  const record = useCallback(() => {
    if (edition && !practice) logMute((history) => [...history, [muted]]);
    count((n) => n + 1);
    change("ride");
  }, [edition, practice, muted]);
  const {
    host,
    view: v,
    start,
    resume,
    pause,
    interrupt,
    touch,
    configure,
    toggleMute,
    pad,
    musicVolume,
    error,
    audioFailed,
  } = useDescent(variant, record, lowMotion, muted, edition, play);
  const playing = v.phase === "skiing",
    ready = v.phase === "ready",
    finished = v.phase === "finished";
  return (
    <div
      data-testid="white-descent"
      data-phase={v.phase}
      className={play ? "wd-run wd-play" : "wd-run"}
    >
      <div ref={host} className="wd-scene" />
      <div className="wd-shade" />
      <header className="wd-pass">
        <a
          href="#/experiments/white-descent"
          aria-label="通常コースへ"
          className="wd-brand"
        >
          W<span>╱</span>D
        </a>
        <span>
          {practice ? (
            play ? (
              "雪の冒険"
            ) : (
              "フリー滑走"
            )
          ) : (
            <>
              試遊 <b>{digits(number)}</b> / 04
            </>
          )}
        </span>
        <div className="wd-stamps" aria-hidden>
          {!practice &&
            [1, 2, 3, 4].map((n) => (
              <i key={n} data-done={n < number} data-now={n === number} />
            ))}
        </div>
        {practice && edition && !(play && finished) && (
          <button
            aria-label="BGM切替"
            disabled={screen === "setup"}
            aria-pressed={!!edition.music}
            onClick={() => {
              if (edition.music) rememberVolume(edition.music);
              const music = edition.music ? 0 : lastVolume;
              setEdition({ ...edition, music });
              musicVolume(music);
            }}
          >
            ♫ {edition.music ? "ON" : "OFF"}
          </button>
        )}
        <button
          aria-label="ミュート"
          aria-pressed={muted}
          disabled={finished && !play}
          onClick={() => {
            if (edition && !practice && !ready) {
              logMute((history) =>
                history.map((events, i) =>
                  i === history.length - 1 ? [...events, !muted] : events,
                ),
              );
            }
            toggleMute();
            setMuted(!muted);
          }}
        >
          {muted ? "消音中" : "音あり"}
        </button>
        {playing && (
          <button onClick={pause} aria-label="一時停止">
            Ⅱ
          </button>
        )}
      </header>
      {playing ? (
        <>
          <div className="wd-instruments" aria-label="滑走情報">
            <strong data-testid="wd-speed">{Math.round(v.speed * 3.6)}</strong>{" "}
            km/h
            <span>残り {Math.ceil(v.remaining)} m</span>
            <progress value={v.z} max={trialLength} aria-label="コース進捗" />
          </div>
          <div role="status" className="wd-air">
            {v.adventure?.plungeTicks
              ? "沢に落下！"
              : v.adventure?.drops && v.fallRemaining > 0 && v.z === 66
                ? "手前の雪道から復帰"
                : v.fallRemaining > 0
                  ? "転倒 · 自動復帰中"
                  : !v.grounded
                    ? "AIR"
                    : play
                      ? hint(v.z, !!v.adventure?.startled)
                      : ""}
          </div>
          <Controls
            key={runs}
            preventTapThrough={!!edition}
            pad={edition?.cross ? pad : undefined}
            expert={edition?.expert}
            touch={touch}
            interrupt={() => interrupt("pointercancel")}
          />
        </>
      ) : (
        <div className="wd-sheet" key={screen + v.phase}>
          {screen === "rate" ? (
            <RatingPanel
              number={number}
              onBack={() => change("ride")}
              onRate={(scores, comment) =>
                onRate({
                  number,
                  scores,
                  comment,
                  runs,
                  time: v.tick / 120,
                  size: [innerWidth, innerHeight],
                  muted,
                  ...(edition && { muteHistory }),
                  lowMotion,
                })
              }
            />
          ) : screen === "setup" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                if (edition) setEdition(readEdition(data));
                if (!play)
                  setSetup({
                    seed: Number(data.get("seed")),
                    device: String(data.get("device")),
                    reverse: data.has("reverse"),
                  });
                change("ride");
              }}
            >
              <h2>試遊の設定</h2>
              {edition && <TrialOptions edition={edition} play={play} />}
              {!play && (
                <>
                  <p>別の端末では同じシードで順序を反転できます。</p>
                  <label>
                    端末
                    <select name="device" defaultValue={setup.device}>
                      {["スマートフォン", "タブレット", "PC"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    順序シード
                    <input
                      type="number"
                      min={0}
                      max={99999}
                      name="seed"
                      required
                      defaultValue={setup.seed}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      name="reverse"
                      defaultChecked={setup.reverse}
                    />{" "}
                    順序を反転
                  </label>
                </>
              )}
              <button className="wd-go">設定を保存</button>
            </form>
          ) : (
            <article className="wd-ticket">
              <small>
                {finished ? "FINISH" : ready ? "WHITE DESCENT" : "PAUSED"} /{" "}
                {play ? "02.7" : practice ? "02.6" : digits(number)}
              </small>
              <h1>
                {ready
                  ? play
                    ? "雪の冒険"
                    : "霧氷の沢"
                  : finished
                    ? play
                      ? "やった！"
                      : "滑走完了"
                    : "ひと休み"}
              </h1>
              <div className="wd-distance">
                {!(play && finished) && (
                  <>
                    {trialLength} <small>m</small> <i />
                  </>
                )}{" "}
                {ready
                  ? "約15秒"
                  : finished
                    ? v.time.toFixed(2) + " 秒"
                    : Math.ceil(v.remaining) + " m 先まで"}
              </div>
              <div className="wd-trial-actions">
                {finished ? (
                  <>
                    <button className="wd-go" onClick={start}>
                      もう一本 ↻
                    </button>
                    {!practice && (
                      <button onClick={() => change("rate")}>評価へ</button>
                    )}
                  </>
                ) : (
                  <>
                    <button className="wd-go" onClick={ready ? start : resume}>
                      {ready ? "滑走をはじめる" : "滑走を再開"}{" "}
                      <span aria-hidden="true">↗</span>
                    </button>
                    {!ready && <button onClick={start}>リトライ</button>}
                  </>
                )}
              </div>
              {ready ? (
                <p>
                  {play
                    ? "青い沢は跳ぶか左右へ。低い岩も跳べます。"
                    : edition?.cross
                      ? "左の十字で旋回。上で前傾、下で制動。"
                      : "左で旋回、右で前傾・制動・ジャンプ。"}
                  <br />
                  {edition?.cross
                    ? "斜めで同時操作。右でジャンプ。"
                    : "横画面推奨。PC は矢印キーと Space。"}
                </p>
              ) : finished ? (
                <p>
                  {practice ? "フリー滑走" : "試遊 " + digits(number)} ・ {runs}{" "}
                  回目の滑走
                  <br />
                  {practice
                    ? "設定を変えてもう一度試せます。"
                    : "同じ番号は何度でも滑れます。"}
                </p>
              ) : (
                <p>入力を解除しました。Esc で再開、R でリトライ。</p>
              )}
              {(!finished || practice) && (
                <div className="wd-preferences">
                  <label>
                    <input
                      type="checkbox"
                      disabled={!!edition && !practice}
                      checked={lowMotion}
                      onChange={(e) => {
                        setLow(e.target.checked);
                        configure({ lowMotion: e.target.checked });
                      }}
                    />{" "}
                    低モーション
                  </label>
                  {((ready && number === 1 && !edition) ||
                    (practice && (ready || finished))) && (
                    <button onClick={() => change("setup")}>
                      {edition ? "操作・空・音の設定" : "端末・順序設定"}
                    </button>
                  )}
                </div>
              )}
              {play && (ready || finished) && (
                <a
                  className="wd-link"
                  href="#/experiments/white-descent/trial-plus"
                >
                  霧氷の沢へ戻る
                </a>
              )}
              {!play && practice && ready && (
                <a className="wd-link" href="#/experiments/white-descent/play">
                  02.7 雪の冒険へ ↗
                </a>
              )}
              {!play && practice && (ready || finished) && (
                <button className="wd-start-rating" onClick={begin}>
                  この設定で4本を評価
                </button>
              )}
              {ready && !play && (
                <small>
                  {setup.device} {setup.seed} ・{" "}
                  {setup.reverse ? "逆順" : "正順"}
                </small>
              )}
            </article>
          )}
        </div>
      )}
      {audioFailed && (
        <div className="wd-air" role="alert">
          端末の音声を利用できません
        </div>
      )}
      {error && (
        <div className="wd-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
