import { useLocation } from "react-router-dom";
import { Controls } from "./Controls";
import { useDescent } from "./use-descent";
import { courseById, type Course, type CourseId } from "./courses";
import { CourseMap } from "./CourseMap";
import { Entrance } from "./Entrance";
import { groupOf, type GroupId } from "./groups";
import { RivalPicker } from "./RivalPicker";
import { rivals as cast, rivalOrder, type RivalId } from "./rivals";
import type { FreeView } from "./free-ride";
import type { ShowView } from "./use-descent";
import { wears, type WearId } from "./goals";
import { countStamps, loadStamps, loadWear, recordCup, saveWear } from "./progress";
import { conditions, weathers, type Weather } from "./weather";
import { weatherSky } from "./weather-scene";
import { paced, paces, rateOf, type Pace } from "./pace";
import { alpine } from "./palette";
import { pickSky, skies, skyChoices, type Sky } from "./sky";
import type { Edition } from "./edition";
import { cameraModes, cameraOrder, type CameraMode } from "./camera";
import { qualityModes, qualityOrder, type Quality } from "./quality";
import { loadGhost, loadSettings, saveSettings } from "./records";
import {
  padSides,
  padSizes,
  padZones,
  type PadSide,
  type PadSize,
  type PadZone,
} from "./cross";
import {
  GATE_PENALTY,
  lessonSteps,
  type LessonStep,
  type RunMode,
} from "./trial";
import { RunAnalysis } from "./RunAnalysis";
import { CupStrip, CupTable } from "./Cups";
import { cupById, formOf, lastRace, placeOf, standings, startCup, totalsOf, type CupId, type CupRun, type Totals } from "./cups";
import { Flake } from "./Flake";
import { Handbook, Today } from "./Goals";
import { RunResult } from "./RunResult";
import { HushFireworks } from "./HushFireworks";
import { medal } from "./trial";
import { ReplayList } from "./ReplayList";
import { ReplayPlayer } from "./ReplayPlayer";
import type { SavedRun } from "./replay";
import type { Tape } from "./ghost";
import { PerfPanel } from "./PerfPanel";
import { perfPanelOn } from "./perf";
import { MiniMap } from "./RideMap";
import { PauseMap } from "./PauseMap";
import type { Interruption } from "./session";
import {
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
// The cascade order before the trial pages became lazy (#152): trial.css,
// cross.css, styles.css. Rules of equal specificity (.wd-trial .wd-shade,
// .wd-plus .wd-shade) depend on it, so the CSS stays eager and in order.
import "./trial.css";
import "./cross.css";
import "./styles.css";
// The trial pages load on their own (#152): the full course does not
// download their code.
const BlindTrial = lazy(() =>
  import("./BlindTrial").then((m) => ({ default: m.BlindTrial })),
);
export default function WhiteDescent() {
  const { pathname } = useLocation();
  // Notched screens (#152): draw under the notch and the home indicator
  // while the game is open. The layout keeps clear with safe-area insets.
  // The page's viewport tag is restored on leaving, for other experiments.
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="viewport"]',
    );
    if (!meta || meta.content.includes("viewport-fit")) return;
    const before = meta.content;
    meta.content = before + ", viewport-fit=cover";
    return () => {
      meta.content = before;
    };
  }, []);
  if (pathname.endsWith("/play")) return <BlindTrial key="163" enhanced play />;
  if (pathname.endsWith("/trial-plus"))
    return <BlindTrial key="162" enhanced />;
  return pathname.endsWith("/trial") ? <BlindTrial /> : <FullCourse />;
}
// The course picked on the title (#153). Picking another one builds the
// game afresh for it: terrain, gates and the best run all change.
function FullCourse() {
  // The condition (#153 phase 4) is picked with it and stays through retries.
  const [{ id, weather, pace }, setCourse] = useState<{
    id: CourseId;
    weather: Weather;
    pace: Pace;
  }>(loadCourse);
  // After a pick from the map, focus returns to the course button of the
  // new game (the old one is gone with the old game).
  const [picked, setPicked] = useState(false);
  // The first screen (Entrance.tsx), until a course is chosen or a run begins.
  const [entrance, setEntrance] = useState(true);
  // A saved run on show (#154) takes the game's place, so only one mountain
  // is ever drawn. Closing it goes back to the list it was picked from.
  const [replay, setReplay] = useState<SavedRun | null>(null);
  const [listed, setListed] = useState(false);
  // A grand prix under way (cups.ts). It leaves the saved settings alone.
  const [cup, setCup] = useState<CupRun | null>(null);
  const closeReplay = useCallback(() => setReplay(null), []);
  if (replay) return <ReplayPlayer saved={replay} onClose={closeReplay} />;
  return (
    <CourseGame
      key={cup ? `${cup.id}/${cup.at}` : `${id}.${weather}.${pace}`}
      course={cup ? courseById(cupById(cup.id).courses[cup.at]) : paced(conditions(courseById(id), weather), pace)}
      cup={cup}
      onCup={(id) => {
        setListed(false);
        setEntrance(false);
        setCup(startCup(id));
      }}
      onNext={(totals) => setCup((c) => c && { ...c, at: c.at + 1, totals })}
      onQuit={() => {
        setPicked(true);
        setCup(null);
      }}
      picked={picked}
      entrance={entrance && !cup}
      onEntrance={(open) => {
        setPicked(!open);
        setEntrance(open);
      }}
      listed={listed}
      onReplay={(run) => {
        setEntrance(false);
        setPicked(false);
        setListed(true);
        setReplay(run);
      }}
      onCourse={(id, weather, pace) => {
        setPicked(true);
        setEntrance(false);
        setListed(false);
        setCourse({ id, weather, pace });
      }}
      onCondition={(weather, pace) => setCourse({ id, weather, pace })}
    />
  );
}
const loadCourse = () => {
  const { course: id, weather, pace } = loadSettings();
  return { id, weather, pace };
};
// #162 adopted the cross pad, the sky gradient and the BGM. The full course
// defaults to them; the horizontal handle stays selectable.
function CourseGame({
  course: layout,
  picked,
  entrance,
  onEntrance,
  listed,
  cup,
  onCup,
  onNext,
  onQuit,
  onCourse,
  onCondition,
  onReplay,
}: {
  course: Course;
  picked: boolean;
  entrance: boolean;
  onEntrance: (open: boolean) => void;
  // Opens with the list of saved runs, coming back from one.
  listed: boolean;
  cup: CupRun | null;
  onCup: (id: CupId) => void;
  onNext: (totals: Totals) => void;
  onQuit: () => void;
  onReplay: (run: SavedRun) => void;
  onCourse: (id: CourseId, weather: Weather, pace: Pace) => void;
  onCondition: (weather: Weather, pace: Pace) => void;
}) {
  // Settings come back from the last visit (#151).
  const [saved] = useState(loadSettings);
  const [cross, setCross] = useState(saved.cross);
  const [skyChoice, setSkyChoice] = useState<Sky | "auto">(saved.sky);
  // おまかせ is drawn once per visit from a seed, so retries keep the sky.
  const [skySeed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [music, setMusic] = useState(saved.music);
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState<CameraMode>(saved.camera);
  const [sfx, setSfx] = useState(saved.sfx);
  const [quality, setQuality] = useState<Quality>(saved.quality);
  // The title's mode (#151): a scored race, a Free Ride or the lesson.
  // Only race and Free Ride are remembered between visits.
  const [pick, setPick] = useState<RunMode>(cup ? "race" : saved.mode);
  const [padSize, setPadSize] = useState<PadSize>(saved.padSize);
  const [padSide, setPadSide] = useState<PadSide>(saved.padSide);
  const [padZone, setPadZone] = useState<PadZone>(saved.padZone);
  // Phones (#152) fold the settings under a summary: at 44 px targets
  // they no longer fit above the fold with the start button. Larger
  // screens keep them open (the summary is hidden there).
  const [settingsOpen, setSettingsOpen] = useState(
    () => !shortScreen().matches,
  );
  useEffect(() => {
    const query = shortScreen();
    const change = () => setSettingsOpen(!query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  const [perfOn] = useState(perfPanelOn);
  // The colour of the ski wear, earned with stamps.
  const [wear, setWear] = useState<WearId>(() => loadWear(countStamps(loadStamps())));
  const [bookOpen, setBookOpen] = useState(false);
  // The course map (#153 phase 3) on show, one for each group of courses.
  const [map, setMap] = useState<GroupId | null>(null);
  // Who skis along (#153 phase 5).
  const [along, setAlong] = useState<RivalId[]>(saved.rivals);
  const [ghost, setGhost] = useState(saved.ghost);
  // The small map while riding.
  const [miniMap, setMiniMap] = useState(saved.map);
  // The pause card's map, in 3D or flat.
  const [solidMap, setSolidMap] = useState(saved.solidMap);
  // The snow crystals to pick up: off unless asked for.
  const [crystals, setCrystals] = useState(saved.crystals);
  const [rivalsOpen, setRivalsOpen] = useState(false);
  const [replaysOpen, setReplaysOpen] = useState(listed);
  // The analysis of a finished race; closed again by the next run.
  const [analysed, setAnalysed] = useState<Tape | null>(null);
  const coursePick = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (picked && !entrance) coursePick.current?.focus();
  }, [picked, entrance]);
  // The chosen background belongs to clear weather; the other conditions
  // bring their own sky.
  const weather = layout.weather ?? "clear";
  const pace = layout.pace ?? "standard";
  const night = layout.hour ?? weather;
  const sky =
    night !== "clear"
      ? weatherSky[night]
      : skyChoice === "auto"
        ? pickSky(skySeed)
        : skyChoice;
  const edition = useMemo<Edition>(
    () => ({
      cross,
      expert: false,
      sky,
      music,
      camera,
      effects: sfx,
      quality,
      course: layout,
      rivals: cup ? rivalOrder : along,
      form: cup ? formOf(cup) : undefined,
      ghost: cup ? false : ghost,
      wear: wears[wear].colour,
      crystals,
    }),
    [cross, sky, music, camera, sfx, quality, layout, along, ghost, wear, cup, crystals],
  );
  // V cycles the view, also mid-run; the scene reads it every frame.
  useEffect(() => {
    const cycle = (e: KeyboardEvent) => {
      if (e.code !== "KeyV" || e.repeat) return;
      if (
        e.target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)
      )
        return;
      setCamera(
        (c) => cameraOrder[(cameraOrder.indexOf(c) + 1) % cameraOrder.length],
      );
    };
    window.addEventListener("keydown", cycle);
    return () => window.removeEventListener("keydown", cycle);
  }, []);
  const {
    host,
    view,
    error,
    begin,
    count,
    result,
    unsaved,
    course,
    placing,
    free,
    show,
    mode,
    choose,
    home,
    lesson,
    learnt,
    probe,
    pause,
    stopped,
    resume,
    touch,
    interrupt,
    configure,
    pad,
    toggleMute,
    hushFireworks,
    race: descent,
    field,
  } = useDescent(undefined, undefined, false, muted, edition);
  // The run's clock and speed as the player reads them (pace.ts).
  const rate = rateOf(layout);
  const clock = view.time / rate;
  const condition =
    [weather !== "clear" && weathers[weather].label, layout.pace && paces[pace].label]
      .filter(Boolean)
      .join("・") + (weather === "clear" && !layout.pace ? "" : "の ");
  const playing = view.phase === "skiing";
  const race = mode === "race";
  const finished = view.phase === "finished";
  // The table of the cup with this race in it, and the trophy at its end.
  const table = cup && finished && result.ranking.length > 0 ? standings(cup.totals, result.ranking) : null;
  const trophyFor = cup && table && lastRace(cup) ? cup.id : null,
    trophyPlace = table ? placeOf(table) : 0;
  useEffect(() => {
    if (trophyFor) recordCup(trophyFor, trophyPlace);
  }, [trophyFor, trophyPlace]);
  const toTitle = () => {
    onEntrance(false);
    home();
    choose(pick);
  };
  const atEntrance = entrance && view.phase === "ready" && !count;
  const lessonStep: LessonStep | undefined = lessonSteps[lesson.step];
  // Card buttons (#151): the second tap of a double tap lands on whatever
  // the first one brought up in the same place (タイトルへ, then 滑走を
  // はじめる under the finger). A tap at the same spot within 0.45 s of an
  // accepted one is dropped; keyboard clicks (detail 0) always go through.
  const lastTap = useRef({ x: 0, y: 0, t: -Infinity });
  const card = (act: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) {
      const last = lastTap.current;
      if (
        e.timeStamp - last.t < 450 &&
        Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40
      )
        return;
      lastTap.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    }
    act();
  };
  // Run time at the last gate against the best run's time there.
  const bestSplit = result.best?.splits[course.gate - 1];
  const delta = bestSplit === undefined ? undefined : course.split - bestSplit;
  const { assistance, sensitivity, lowMotion } = view.options;
  // The engine options were built before the saved ones were read.
  useEffect(() => {
    configure({
      assistance: saved.assistance,
      sensitivity: saved.sensitivity,
      lowMotion: saved.lowMotion,
    });
    choose(cup ? "race" : saved.mode);
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    saveSettings({
      cross,
      sky: skyChoice,
      music,
      sfx,
      camera,
      quality,
      assistance,
      sensitivity,
      lowMotion,
      mode: cup ? saved.mode : pick === "free" ? "free" : "race",
      padSize,
      padSide,
      padZone,
      ...(cup ? { course: saved.course, weather: saved.weather, pace: saved.pace } : { course: layout.id, weather, pace }),
      rivals: along,
      ghost,
      map: miniMap,
      solidMap,
      crystals,
    });
  }, [
    cross,
    skyChoice,
    music,
    sfx,
    camera,
    quality,
    assistance,
    sensitivity,
    lowMotion,
    pick,
    padSize,
    padSide,
    padZone,
    layout.id,
    weather,
    pace,
    along,
    ghost,
    miniMap,
    solidMap,
    crystals,
    cup,
    saved,
  ]);
  return (
    <main
      className="white-descent"
      data-testid="white-descent"
      data-phase={view.phase}
      data-mode={mode}
      data-course={layout.id}
      data-weather={weather}
      data-pace={pace}
      data-cup={cup ? cup.id : undefined}
      data-entrance={atEntrance}
      data-map={playing && miniMap}
      data-party={finished && Boolean(layout.pipe)}
      data-hand={padSide}
      style={
        Object.fromEntries(
          Object.entries(alpine).map(([k, v]) => [`--wd-${k}`, v]),
        ) as CSSProperties
      }
    >
      <div ref={host} className="wd-scene" />
      <div className="wd-shade" />
      <header className="wd-header">
        <a href="#/" aria-label="実験一覧へ戻る" className="wd-brand">
          W<span>╱</span>D <small>WHITE DESCENT</small>
        </a>
        <span className="wd-location">
          {layout.name} <i /> {weather === "clear" ? "02" : weathers[weather].label}
          {layout.pace && ` · ${paces[pace].label}`}
        </span>
        {atEntrance && (
          <a
            className="wd-guide-open"
            data-testid="wd-guide-open"
            href={`${import.meta.env.BASE_URL}white-descent-guide/index.html`}
          >
            参考マニュアル
          </a>
        )}
        {(view.phase === "ready" || finished) && !count && (
          <button
            className="wd-replays-open"
            aria-haspopup="dialog"
            onClick={card(() => setReplaysOpen(true))}
          >
            リプレイ
          </button>
        )}
        <button
          className="wd-mute"
          aria-label="ミュート"
          aria-pressed={muted}
          onClick={() => {
            toggleMute();
            setMuted(!muted);
          }}
        >
          {muted ? "消" : "♪"}
          <span>{muted ? "消音中" : "音あり"}</span>
        </button>
        {playing && (
          <button onClick={pause} aria-label="一時停止">
            Ⅱ <span>PAUSE</span>
          </button>
        )}
      </header>
      <div className="wd-course-label">
        <span>白銀の滑降</span>
        <small>THE MOUNTAIN IS YOURS.</small>
      </div>
      {view.phase !== "ready" && (
        <section className="wd-hud" aria-label="滑走情報">
          <div className="wd-speed">
            <strong data-testid="wd-speed">
              {Math.round(view.speed * rate * 3.6)}
            </strong>
            <span>KM/H</span>
          </div>
          {race ? (
            <div>
              <span>GATES</span>
              <b data-testid="wd-gates">
                {course.gate}
                <small>/{layout.gates.length}</small>
                {course.missed > 0 && (
                  <small className="wd-miss"> · MISS {course.missed}</small>
                )}
              </b>
            </div>
          ) : (
            <div>
              <span>{free ? `FREE RIDE · 発見 ${free.found.length}/${layout.sights.length}` : "MODE"}</span>
              <b data-testid="wd-mode">
                {mode === "free" ? (
                  <>
                    {(free?.score ?? 0).toLocaleString("en-US")} <small>点</small>
                  </>
                ) : (
                  <>
                    LESSON{" "}
                    <small>
                      {Math.min(lesson.step + 1, lessonSteps.length)}/
                      {lessonSteps.length}
                    </small>
                  </>
                )}
              </b>
            </div>
          )}
          {placing && (
            <div className="wd-place" data-testid="wd-place">
              <span>
                {placing.gap > 0
                  ? `${placing.other} まで ${placing.gap} m`
                  : `先頭 · ${placing.other} と ${-placing.gap} m`}
              </span>
              <b>
                {placing.place}
                <small>/{placing.total} 位</small>
              </b>
            </div>
          )}
          <div>
            <span>TO FINISH</span>
            <b data-testid="wd-remaining">
              {Math.ceil(view.remaining)} <small>m</small>
            </b>
          </div>
          <div className="wd-time">
            <span>RUN TIME</span>
            <b>
              {clock.toFixed(1)} <small>s</small>
            </b>
          </div>
          <div
            className="wd-progress"
            role="progressbar"
            aria-label="コース進捗"
            aria-valuenow={Math.round((view.z / layout.length) * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <i style={{ width: `${(view.z / layout.length) * 100}%` }} />
          </div>
          {playing && miniMap && (
            <MiniMap
              race={descent}
              course={layout}
              field={field}
              gates={race}
              gate={course.gate}
              sights={mode === "free"}
              found={free?.found ?? noneFound}
            />
          )}
        </section>
      )}
      {playing && (
        <div className="wd-feel" role="status">
          <i style={{ transform: `rotate(${view.edgeAngle}rad)` }} />
          <span>
            {view.valley?.slipping
              ? "落下 · 難所の手前に戻ります"
              : view.traps?.pit
              ? (layout.lake ? "湖に落ちた" : "落とし穴") + " · 復帰中"
              : view.fallRemaining > 0
                ? (view.traps?.ball ? "雪玉に激突" : "転倒") + " · 自動復帰中"
                : view.valley?.hare
                  ? "白ウサギと接触 · 減速"
                  : view.bearTricks?.mother
                    ? "母グマが来る！"
                  : view.traps?.bear
                    ? "クマと接触 · 減速"
                  : view.traps?.fish
                    ? "魚とごつん · 減速"
                  : view.traps?.lord
                    ? "湖の主とごつん · 減速"
                  : view.traps?.foxes
                    ? "キツネのペアとごつん · 減速"
                  : view.traps?.reindeer
                    ? "トナカイと接触 · 減速"
                  : view.traps?.snowman
                    ? "雪だるまに激突 · 減速"
                  : view.traps?.slide
                    ? "雪崩に巻かれた · 減速"
                  : view.traps?.eagle
                    ? "イヌワシと接触 · 減速"
                  : view.traps?.owl
                    ? "フクロウと接触 · 減速"
                  : view.traps?.boarder
                    ? "ごつん！ 減速"
                  : view.traps?.hare
                    ? "ユキウサギと接触 · 減速"
                  : view.bells?.ringing
                    ? `♪ 鐘 ${view.bells.rung} / ${view.bells.all}`
                  : view.hint
                    ? view.hint
                  : view.monkey
                    ? (layout.throwers ? "子グマ" : "サル") + "の雪玉が命中 · 減速"
                  : view.bearTricks?.snow
                    ? "枝の雪をかぶった · 減速"
                  : view.bearTricks?.ram
                    ? "クマと接触 · 減速"
                  : view.bearTricks?.dash
                    ? "クマが横切る！"
                  : view.bearTricks?.bounce
                    ? "ボヨーン！"
                  : view.fork === "ahead"
                    ? "← 林道 ／ 近道 →"
                  : view.fork
                    ? (view.fork.road ? "林道 " : "近道 ") + view.fork.seconds.toFixed(1) + " 秒"
                  : view.bearTricks?.roar
                    ? "ガオー！ クマだ！"
                  : view.traps?.leap && view.grounded
                    ? view.traps.leap === "poised"
                      ? "踏み切り準備よし"
                      : "谷だ！ ジャンプ"
                  : !view.grounded
                    ? "AIR · " +
                      (view.valley?.air ?? view.traps?.air ?? view.y - view.ground.height).toFixed(1) +
                      " m"
                    : (view.snow === "ice"
                        ? "氷雪"
                        : view.snow === "powder"
                          ? "粉雪"
                          : "圧雪") +
                      "  /  " +
                      Math.round((Math.abs(view.edgeAngle) * 180) / Math.PI) +
                      "°"}
          </span>
        </div>
      )}
      {playing && (
        <Controls
          pad={cross ? pad : undefined}
          expert={view.options.assistance === "expert"}
          touch={touch}
          interrupt={() => interrupt("pointercancel")}
          side={padSide}
          scale={padSizes[padSize].scale}
          zone={padZones[padZone].zone}
        />
      )}
      {count > 0 && (
        <div className="wd-countdown" role="status" aria-live="assertive">
          <span key={count} data-testid="wd-countdown">
            {count}
          </span>
        </div>
      )}
      {playing && clock < 0.7 && (
        <div className="wd-countdown wd-go" aria-hidden="true">
          <span>GO</span>
        </div>
      )}
      {playing &&
        mode === "lesson" &&
        clock >= 0.7 &&
        (lessonStep || clock - lesson.doneAt < 4) && (
          <LessonPrompt step={lessonStep} lesson={lesson} cross={cross} />
        )}
      {playing && free?.next && (
        <div
          className={`wd-near wd-near-${free.next.side < 0 ? "left" : "right"}`}
          data-testid="wd-near"
        >
          <b>{free.next.name}</b> {free.next.metres} m
        </div>
      )}
      {playing && free && <FreeNews view={free} time={clock} pace={rate} cross={cross} />}
      {playing && mode !== "lesson" && crystals && <Collected show={show} time={clock} pace={rate} />}
      {playing && mode !== "lesson" && <Cheer show={show} time={clock} pace={rate} />}
      {playing && race && course.gate > 0 && clock - course.split < 1.6 && (
        <div
          className={"wd-split" + (course.lastMissed ? " wd-split-miss" : "")}
          role="status"
          data-testid="wd-split"
        >
          GATE {course.gate}
          {course.lastMissed ? (
            <b> MISS +{GATE_PENALTY}s</b>
          ) : (
            <>
              {delta !== undefined && <b> {(delta < 0 ? "−" : "+") + Math.abs(delta).toFixed(2)}</b>}
              {show.chain > 1 && <small> {show.chain}連続</small>}
            </>
          )}
        </div>
      )}
      {atEntrance && (
        <Entrance
          crystals={crystals}
          press={card}
          onGroup={setMap}
          onDaily={onCourse}
          onBook={() => setBookOpen(true)}
          onReady={() => onEntrance(false)}
          start={
            <button className="wd-primary" aria-labelledby="wd-go" aria-describedby="wd-go-course" onClick={card(begin)}>
              <span>
                <small id="wd-go-course">
                  {result.best ? "前回の続き" : "まずは一本"} · {layout.name}
                </small>
                <b id="wd-go">{pick === "free" ? "フリーライドへ" : "滑走をはじめる"}</b>
              </span>
              <i aria-hidden="true">↗</i>
            </button>
          }
        />
      )}
      {view.phase !== "skiing" && !count && !atEntrance && (
        <div className="wd-overlay">
          <section className="wd-card" aria-labelledby="wd-title">
            <span className="wd-eyebrow">
              {finished
                ? result.mode === "race"
                  ? "DESCENT COMPLETE"
                  : result.mode === "free"
                    ? "FREE RIDE COMPLETE"
                    : "LESSON COMPLETE"
                : view.phase === "paused"
                  ? "TAKE A BREATH"
                  : "AN ALPINE ESCAPE / 02"}
            </span>
            <h1 id="wd-title">
              {trophyFor && trophyPlace === 1 ? (
                "表彰台の、いちばん上。"
              ) : view.phase === "finished" ? (
                <>
                  その一本を、
                  <br />
                  もう一度。
                </>
              ) : view.phase === "paused" ? (
                "雪山は、待っている。"
              ) : (
                <>
                  WHITE{" "}
                  <br />
                  <em>DESCENT</em>
                </>
              )}
            </h1>
            <p>
              {view.phase === "ready" ? (
                result.best ? (
                  <span data-testid="wd-best">
                    自己ベスト {result.best.score.toFixed(2)}{" "}
                    秒。もう一度、白い斜面へ。
                  </span>
                ) : (
                  "深呼吸して、白い斜面へ。"
                )
              ) : finished ? (
                result.mode === "race" ? (
                  `${condition}${metres(layout.length)} m の滑降を完走`
                ) : result.mode === "free" ? (
                  `${condition}${metres(layout.length)} m を自由に滑り降りました`
                ) : lesson.doneAt >= 0 ? (
                  "練習完了。次はゲートに挑戦しよう。"
                ) : (
                  "麓に着きました。練習はいつでもやり直せます。"
                )
              ) : (
                <span data-testid="wd-stopped">
                  {stopped ? stopNote[stopped] : "入力を解放して一時停止しました。"}
                </span>
              )}
            </p>
            {view.phase === "paused" && (
              <PauseMap
                solid={solidMap}
                onSolid={setSolidMap}
                race={descent}
                course={layout}
                field={field}
                gates={race}
                sights={mode === "free"}
                found={free?.found ?? noneFound}
              />
            )}
            {finished && (
              <RunResult
                run={result.run}
                best={result.best}
                improved={result.improved}
                scored={result.mode === "race"}
                course={layout}
                ranking={result.ranking}
                bells={result.bells}
                reward={result.reward}
                cup={cup && table && <CupTable run={cup} table={table} ranking={result.ranking} />}
                tricks={result.mode === "free" ? result.tricks : undefined}
                found={free?.found}
              />
            )}
            {cup && view.phase === "ready" && <CupStrip run={cup} press={card} onQuit={onQuit} />}
            {view.phase === "ready" && (
              <>
                {!cup && <>
                <div className="wd-picks">
                <button
                  ref={coursePick}
                  className="wd-course-pick"
                  data-testid="wd-course-open"
                  aria-haspopup="dialog"
                  onClick={card(() => setMap(groupOf(layout)))}
                >
                  <small>
                    {layout.difficulty} · {layout.stats.km} km · {weathers[weather].label} · {paces[pace].label}
                  </small>
                  <b>{layout.name}</b>
                  <span>コース・天候・速さ ›</span>
                </button>
                <button
                  className="wd-course-pick wd-rival-pick"
                  data-testid="wd-rivals-open"
                  aria-haspopup="dialog"
                  onClick={card(() => setRivalsOpen(true))}
                >
                  <small>一緒に滑る相手</small>
                  <b>{company(along, ghost)}</b>
                </button>
                </div>
                <Today key={`${layout.id}/${weather}/${pace}/${crystals}`} course={layout} crystals={crystals} />
                <div className="wd-modes" role="group" aria-label="モード">
                  {modes(layout).map(([m, name, note]) => (
                    <button
                      key={m}
                      aria-pressed={pick === m}
                      data-testid={`wd-mode-${m}`}
                      onClick={card(() => {
                        setPick(m);
                        choose(m);
                      })}
                    >
                      <b>{name}</b>
                      <small>
                        {m === "lesson" && !learnt ? "はじめての方へ" : note}
                      </small>
                    </button>
                  ))}
                </div>
                </>}
                <div className="wd-stats">
                  <span>
                    <b>{layout.stats.km}</b> KM
                  </span>
                  <span>
                    <b>{layout.stats.drop}</b> M DROP
                  </span>
                  <span>
                    <b>~{layout.stats.seconds}</b> SEC
                  </span>
                </div>
                <p className="wd-help">
                  {pick === "free"
                    ? "空中で左右を押すとスピン、前傾でグラブ、制動でスプレッド。コース脇の「？」に近づくと発見。"
                    : touchHelp(cross, padSide)}
                  <span className="wd-keys">
                    <br />
                    矢印 / WASD · Space ジャンプ · Shift エッジ · V 視点
                    <br />
                    {view.options.assistance === "expert"
                      ? "旋回中はエッジを長押し。着地前に姿勢を戻そう。"
                      : "エッジと回避を補助します。Esc で停止・R で再挑戦。"}
                  </span>
                </p>
              </>
            )}
            {view.phase !== "finished" && (
              <details
                className="wd-settings-box"
                open={settingsOpen}
                onToggle={(e) => setSettingsOpen(e.currentTarget.open)}
              >
                <summary>滑走設定</summary>
                <fieldset className="wd-settings wd-settings-full">
                  <legend>滑走設定</legend>
                  <label>
                    操作{" "}
                    <select
                      aria-label="操作方式"
                      value={view.options.assistance}
                      onChange={(e) =>
                        configure({
                          assistance: e.target.value as "beginner" | "expert",
                        })
                      }
                    >
                      <option value="beginner">簡易 / 自動エッジ</option>
                      <option value="expert">上級 / 手動エッジ</option>
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={view.options.lowMotion}
                      onChange={(e) =>
                        configure({ lowMotion: e.target.checked })
                      }
                    />
                    低モーション
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      aria-label="滑走中の地図"
                      checked={miniMap}
                      onChange={(e) => setMiniMap(e.target.checked)}
                    />
                    地図
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      aria-label="結晶を集める"
                      checked={crystals}
                      onChange={(e) => setCrystals(e.target.checked)}
                    />
                    結晶
                  </label>
                  <label>
                    感度
                    <select
                      aria-label="操作感度"
                      value={view.options.sensitivity}
                      onChange={(e) =>
                        configure({ sensitivity: Number(e.target.value) })
                      }
                    >
                      <option value={0.75}>穏やか</option>
                      <option value={1}>標準</option>
                      <option value={1.2}>俊敏</option>
                    </select>
                  </label>
                  <label>
                    ハンドル
                    <select
                      aria-label="ハンドル"
                      value={cross ? "cross" : "horizontal"}
                      onChange={(e) => setCross(e.target.value === "cross")}
                    >
                      <option value="cross">十字</option>
                      <option value="horizontal">横＋ボタン</option>
                    </select>
                  </label>
                  <label>
                    空
                    <select
                      aria-label="空"
                      // The other conditions bring their own sky.
                      disabled={weather !== "clear"}
                      value={skyChoice}
                      onChange={(e) =>
                        setSkyChoice(e.target.value as Sky | "auto")
                      }
                    >
                      {skyChoices.map((k) => (
                        <option key={k} value={k}>
                          {skies[k].label}
                        </option>
                      ))}
                      <option value="auto">
                        おまかせ（{skies[pickSky(skySeed)].label}）
                      </option>
                    </select>
                  </label>
                  <label>
                    BGM
                    <select
                      aria-label="BGM"
                      value={music}
                      onChange={(e) => setMusic(Number(e.target.value))}
                    >
                      <option value={0}>オフ</option>
                      <option value={0.1}>小さめ</option>
                      <option value={0.18}>標準</option>
                    </select>
                  </label>
                  <label>
                    効果音
                    <select
                      aria-label="効果音"
                      value={sfx}
                      onChange={(e) => setSfx(Number(e.target.value))}
                    >
                      <option value={0}>オフ</option>
                      <option value={0.6}>小さめ</option>
                      <option value={1}>標準</option>
                    </select>
                  </label>
                  <label>
                    視点
                    <select
                      aria-label="視点"
                      value={camera}
                      onChange={(e) => setCamera(e.target.value as CameraMode)}
                    >
                      {cameraOrder.map((k) => (
                        <option key={k} value={k}>
                          {cameraModes[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    画質
                    <select
                      aria-label="画質"
                      value={quality}
                      onChange={(e) => setQuality(e.target.value as Quality)}
                    >
                      {qualityOrder.map((k) => (
                        <option key={k} value={k}>
                          {qualityModes[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {/* #152: the touch layout folds away; most players never
                    change it, and short landscape cards have no room. */}
                  <details className="wd-touch-setup">
                    <summary>タッチ操作の調整</summary>
                    <label>
                      配置
                      <select
                        aria-label="操作の配置"
                        value={padSide}
                        onChange={(e) => setPadSide(e.target.value as PadSide)}
                      >
                        {(Object.keys(padSides) as PadSide[]).map((k) => (
                          <option key={k} value={k}>
                            {padSides[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      大きさ
                      <select
                        aria-label="操作部の大きさ"
                        value={padSize}
                        onChange={(e) => setPadSize(e.target.value as PadSize)}
                      >
                        {(Object.keys(padSizes) as PadSize[]).map((k) => (
                          <option key={k} value={k}>
                            {padSizes[k].label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {cross && (
                      <label>
                        中央の遊び
                        <select
                          aria-label="十字の中央の遊び"
                          value={padZone}
                          onChange={(e) =>
                            setPadZone(e.target.value as PadZone)
                          }
                        >
                          {(Object.keys(padZones) as PadZone[]).map((k) => (
                            <option key={k} value={k}>
                              {padZones[k].label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </details>
                </fieldset>
              </details>
            )}
            {view.phase === "paused" ? (
              <>
                <button className="wd-primary" onClick={card(resume)}>
                  滑走を再開 <span aria-hidden="true">↗</span>
                </button>
                <div className="wd-actions">
                  <button className="wd-secondary" onClick={card(begin)}>
                    リトライ
                  </button>
                  <button className="wd-secondary" onClick={card(toTitle)}>
                    タイトルへ
                  </button>
                </div>
              </>
            ) : finished ? (
              <>
                {result.mode === "lesson" ? (
                  <button
                    className="wd-primary"
                    onClick={card(() => {
                      setPick("race");
                      choose("race");
                      begin();
                    })}
                  >
                    レースに挑戦 <span aria-hidden="true">↗</span>
                  </button>
                ) : cup && table ? (
                  <button
                    className="wd-primary"
                    data-testid="wd-cup-next"
                    onClick={card(() => (lastRace(cup) ? onQuit() : onNext(totalsOf(table))))}
                  >
                    {lastRace(cup) ? "グランプリを終える" : "次のコースへ"} <span aria-hidden="true">↗</span>
                  </button>
                ) : (
                  <button className="wd-primary" onClick={card(begin)}>
                    リトライ <span aria-hidden="true">↗</span>
                  </button>
                )}
                <div className="wd-actions">
                  {cup && (
                    <button className="wd-secondary" onClick={card(begin)}>
                      リトライ
                    </button>
                  )}
                  {result.tape && (
                    <button
                      className="wd-secondary wd-analyse"
                      aria-haspopup="dialog"
                      onClick={card(() => setAnalysed(result.tape))}
                    >
                      滑りを分析
                    </button>
                  )}
                  {!cup && (
                    <button className="wd-secondary" onClick={card(toTitle)}>
                      タイトルへ
                    </button>
                  )}
                </div>
              </>
            ) : (
              <button className="wd-primary" onClick={card(begin)}>
                {pick === "race"
                  ? "滑走をはじめる"
                  : pick === "free"
                    ? "フリーライドへ"
                    : "練習をはじめる"}{" "}
                <span aria-hidden="true">↗</span>
              </button>
            )}
          </section>
        </div>
      )}
      {finished && layout.pipe && result.mode === "race" && !view.options.lowMotion && medal(result.run.score, layout.medals) === "gold" && (
        <HushFireworks onHush={hushFireworks} />
      )}
      <footer className="wd-footer">
        <span>
          {layout.coords} <i /> {layout.name}
        </span>
        <span>CARVE YOUR OWN LINE</span>
      </footer>
      {map && view.phase === "ready" && (
        <CourseMap
          group={map}
          current={layout.id}
          weather={weather}
          pace={pace}
          onPick={(id, w, p) => {
            setMap(null);
            onCourse(id, w, p);
          }}
          onCondition={onCondition}
          onCup={onCup}
          onHome={entrance ? undefined : () => { setMap(null); onEntrance(true); }}
          onClose={() => setMap(null)}
        />
      )}
      {bookOpen && atEntrance && (
        <Handbook
          crystals={crystals}
          wear={wear}
          onWear={(id) => {
            saveWear(id);
            setWear(id);
          }}
          onClose={() => setBookOpen(false)}
        />
      )}
      {finished && unsaved && (
        <div className="wd-unsaved" role="status">
          この滑りはリプレイに保存できませんでした
        </div>
      )}
      {replaysOpen && (view.phase === "ready" || finished) && !count && (
        <ReplayList onPick={onReplay} onClose={() => setReplaysOpen(false)} />
      )}
      {rivalsOpen && view.phase === "ready" && (
        <RivalPicker
          course={layout}
          seed={view.seed}
          chosen={along}
          ghost={ghost}
          tape={loadGhost(layout)?.score ?? null}
          onChange={(next, haunted) => {
            setAlong(next);
            setGhost(haunted);
          }}
          onClose={() => setRivalsOpen(false)}
        />
      )}
      {finished && analysed && analysed === result.tape && (
        <RunAnalysis
          course={layout}
          tape={analysed}
          before={result.before}
          onClose={() => setAnalysed(null)}
        />
      )}
      {perfOn && <PerfPanel probe={probe} />}
      {error && (
        <div className="wd-error" role="alert">
          {error}
          <a href="#/">実験一覧へ戻る</a>
        </div>
      )}
    </main>
  );
}

const modes = (c: Course): [RunMode, string, string][] => [
  ["race", "レース", `${c.gates.length}ゲート・メダル`],
  ["free", "フリーライド", "技と探索"],
  ["lesson", "練習", "操作を覚える"],
];
// The title's short name for who skis along.
const company = (ids: RivalId[], ghost: boolean) =>
  [
    ids.length > 1 ? `AI ${ids.length}人` : ids.length ? cast[ids[0]].name : "",
    ghost ? "ゴースト" : "",
  ]
    .filter(Boolean)
    .join("＋") || "なし";
const metres = (m: number) => m.toLocaleString("en-US");
const lessonText: Record<LessonStep, [string, string, string, string]> = {
  steer: [
    "左右に曲がってみよう",
    "十字の ◀ と ▶",
    "左のスティックを左右に",
    "← → / A D",
  ],
  tuck: [
    "前傾で加速しよう",
    "十字の ▲ を押し続ける",
    "「前傾」を押し続ける",
    "↑ / W",
  ],
  brake: [
    "制動で減速しよう",
    "十字の ▼ を押し続ける",
    "「ブレーキ」を押し続ける",
    "↓ / S",
  ],
  jump: [
    "ジャンプしてみよう",
    "「ジャンプ」をタップ",
    "「ジャンプ」をタップ",
    "Space",
  ],
};
// The lesson's current step (#151), or its completion for a moment.
function LessonPrompt({
  step,
  lesson,
  cross,
}: {
  step: LessonStep | undefined;
  lesson: { step: number; left: boolean; right: boolean };
  cross: boolean;
}) {
  const [title, padHint, stickHint, keys] = step
    ? lessonText[step]
    : ["練習完了！", "麓まで自由に滑ろう", "麓まで自由に滑ろう", ""];
  return (
    <div
      className={"wd-lesson" + (step ? "" : " wd-lesson-done")}
      role="status"
      data-testid="wd-lesson"
      data-step={step ?? "done"}
    >
      <ol aria-label="練習の進み具合">
        {lessonSteps.map((s, i) => (
          <li key={s} data-done={i < lesson.step} aria-current={s === step} />
        ))}
      </ol>
      <b>{title}</b>
      <span>
        {cross ? padHint : stickHint}
        {keys && <small> · キー {keys}</small>}
      </span>
      {step === "steer" && (
        <span className="wd-lesson-sides" aria-label="曲がった向き">
          <i data-done={lesson.left}>◀ 左</i>
          <i data-done={lesson.right}>右 ▶</i>
        </span>
      )}
    </div>
  );
}

// Free Ride's news (#153 phase 6): a landed trick, a place reached, or in
// the first seconds how to do either.
function FreeNews({
  view,
  time,
  pace,
  cross,
}: {
  view: FreeView;
  time: number;
  pace: number;
  cross: boolean;
}) {
  const { last, sight, sightAt } = view;
  const place = sight && time - sightAt / pace < 3.2 && (!last || sightAt >= last.at - 1.2);
  if (place)
    return (
      <div className="wd-lesson wd-news" role="status" data-testid="wd-sight">
        <small>発見</small>
        <b>{sight.name}</b>
        <span>{sight.note}</span>
      </div>
    );
  if (last && time - last.at / pace < 2)
    return (
      <div className="wd-split" role="status" data-testid="wd-trick">
        {last.name} <b>+{last.points}</b>
        {last.bonus && <small> {last.bonus}</small>}
        {last.repeat > 0 && <small> {last.repeat + 1}回目</small>}
      </div>
    );
  if (!last && time > 0.7 && time < 7)
    return (
      <div className="wd-lesson wd-news">
        <b>ジャンプして技を決めよう</b>
        <span>
          {cross ? "空中で ◀▶ スピン · ▲ グラブ · ▼ スプレッド" : "空中で 左右 スピン · 前傾 グラブ · 制動 スプレッド"}
        </span>
      </div>
    );
  return null;
}

// The six crystals of a string are the six arms of one star of ice.
function Collected({ show: { found, taken }, time, pace }: { show: ShowView; time: number; pace: number }) {
  if (!found || time - found.at / pace > 2.4) return null;
  return (
    <div key={found.string} className="wd-found" data-whole={found.got >= 6} data-testid="wd-found" role="img" aria-label={`結晶 ${found.got}/6`}>
      <Flake arms={found.got} />
      <b>{taken}</b>
    </div>
  );
}
// A moment worth a cheer (highlights.ts), for a second and a half.
function Cheer({ show: { last }, time, pace }: { show: ShowView; time: number; pace: number }) {
  if (!last || time - last.at / pace > 1.5) return null;
  return (
    <div key={last.at} className="wd-cheer" role="status" data-testid="wd-cheer">
      {last.text}
      {last.points > 0 && <b> +{last.points}</b>}
      {last.chain > 1 && <small> {last.chain}連続</small>}
    </div>
  );
}

const noneFound: string[] = [];
// Why the run stopped by itself.
const stopNote: Record<Interruption, string> = {
  blur: "通知やほかのアプリに操作が移ったため、自動で一時停止しました。",
  hidden: "画面が隠れたため、自動で一時停止しました。",
  resize: "画面の向きや大きさが変わったため、自動で一時停止しました。",
  pointercancel: "タッチが中断されたため、自動で一時停止しました。",
};
// The title's one-line touch help follows the chosen layout (#152).
function touchHelp(cross: boolean, side: PadSide) {
  if (side === "one")
    return cross
      ? "右下の十字で旋回・前傾・制動、そのすぐ上でジャンプ。"
      : "右下で旋回、そのすぐ上で前傾・制動・ジャンプ。";
  const [steer, rest] = side === "right" ? ["右", "左"] : ["左", "右"];
  return cross
    ? `${steer}の十字で旋回・前傾・制動、${rest}でジャンプ。`
    : `${steer}で旋回、${rest}で前傾・制動・ジャンプ。`;
}

// Landscape phones and narrow portrait phones (#152 phase 3).
const foldQuery = "(max-height: 500px), (max-width: 600px)";
const shortScreen = () => matchMedia(foldQuery);
