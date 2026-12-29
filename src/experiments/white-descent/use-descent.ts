import type { Edition } from "./edition";
import type { PadInput } from "./CrossPad";
import { skiAudio } from "./ski-audio";
import {
  advanceLesson,
  effects,
  GATE_PENALTY,
  medal,
  lessonSteps,
  startLesson,
  type Lesson,
  type RunMode,
  type Variant,
} from "./trial";
import { useCallback, useEffect, useRef, useState } from "react";
import { ENGINE_VERSION, STEP, type Input } from "./engine";
import { LONGEST, MoveRecorder } from "./replay";
import { saveRun } from "./replay-store";
import { SkiSession, smallResize, type Interruption, type TouchAction } from "./session";
import { mountDescent } from "./scene";
import { Field, type Placing, type Ranked } from "./field";
import { forecast, rivals } from "./rivals";
import { FreeRide, type FreeView } from "./free-ride";
import type { Tape } from "./ghost";
import { Highlights, type Moment } from "./highlights";
import { earned, nextGoal, wears, type StampId } from "./goals";
import { addDay, addStamps, countStamps, loadDays, loadStamps, recordShow } from "./progress";
import { courses } from "./courses";
import { dailyOf, dayOf, isDaily, meets, streak } from "./daily";
import type { Landing } from "./tricks";
import { PerfProbe, type PerfSummary } from "./perf";
import type { Quality } from "./quality";
import {
  lessonDone,
  loadBest,
  loadGhost,
  loadSights,
  loadTricks,
  recordTricks,
  saveSights,
  markLessonDone,
  recordRun,
  type Best,
} from "./records";
export type TestAPI = {
  snapshot: SkiSession["snapshot"];
  setInput: (input: Input) => void;
  step: (seconds: number) => void;
  stepTicks: (count: number) => void;
  clock: (mode: "manual" | "realtime") => void;
  restart: () => void;
  auto: (enabled: boolean) => void;
  // Full course (#152): frame-time and renderer summary since the last reset.
  perf: () => PerfSummary;
  perfReset: () => void;
  // The AI skiers and the ghost (#153 phase 5), as they are drawn.
  others: () => { id: string; x: number; z: number; falls: number; done: boolean }[];
};
declare global {
  interface Window {
    __WHITE_DESCENT__?: TestAPI;
  }
}
/** The highlights as the screen shows them. */
export type ShowView = { last: Moment | null; chain: number; found: Highlights["found"]; taken: number };
/** What a finished run brought beyond its time. */
export type Reward = {
  score: number;
  record: boolean;
  chain: number;
  crystals: number;
  all: number;
  // Stamps earned just now, and how many there were before.
  stamps: StampId[];
  had: number;
  goal: string | null;
  // The run of the day: done now or not, and for how many days in a row.
  daily: { done: boolean; days: number } | null;
};
// The slowest rival still ahead, or Falcon while there is no one along.
const chase = (ranking: Ranked[]) => {
  const me = ranking.findIndex((r) => r.id === "you");
  return me < 0 ? rivals.falcon.name : me > 0 ? ranking[me - 1].name : null;
};
const noShow: ShowView = { last: null, chain: 0, found: null, taken: 0 };
export function useDescent(
  variant?: Variant,
  onStart?: () => void,
  lowMotion = false,
  muted = false,
  edition?: Edition,
  play = false,
) {
  const audio = useRef<ReturnType<typeof skiAudio> | null>(null);
  // The full course has its own effects bus and camera views (#150).
  const full = !variant && !!edition;
  const camera = useRef(edition?.camera ?? "chase");
  camera.current = edition?.camera ?? "chase";
  const quality = useRef<Quality>(edition?.quality ?? "auto");
  quality.current = edition?.quality ?? "auto";
  const wear = useRef(edition?.wear ?? wears.coral.colour);
  wear.current = edition?.wear ?? wears.coral.colour;
  const [audioFailed, setAudioFailed] = useState(false);
  // Full course (#151): the countdown before a run started from the UI, and
  // the confirmed result of the run.
  const [count, setCount] = useState(0);
  const counting = useRef<ReturnType<typeof setInterval> | null>(null);
  // The confirmed result, recorded once when a full-course run finishes.
  const [result, setResult] = useState<{
    run: Best;
    best: Best | null;
    improved: boolean;
    mode: RunMode;
    // The final order when AI skiers were along.
    ranking: Ranked[];
    // A race's own tape and the best one before it, for the analysis (#154).
    tape: Tape | null;
    before: Tape | null;
    // Free Ride: the trick score, its best landing and the record.
    tricks: { score: number; top: Landing | null; best: number; improved: boolean };
    // The bells rung on the way, where there are any.
    bells: { rung: number; all: number } | null;
    reward: Reward | null;
  }>(() => ({
    run: { score: 0, time: 0, missed: 0, topSpeed: 0, falls: 0, splits: [] },
    best: full ? loadBest(edition?.course) : null,
    improved: false,
    mode: "race",
    ranking: [],
    tape: null,
    before: null,
    tricks: { score: 0, top: null, best: 0, improved: false },
    bells: null,
    reward: null,
  }));
  // The run mode: chosen on the title, kept by retries (#151).
  const [mode, setMode] = useState<RunMode>("race");
  const modeRef = useRef<RunMode>("race");
  // Lesson progress, sampled every frame from the held input; doneAt is
  // the run time it was completed (-1 until then).
  const [lesson, setLesson] = useState({ ...startLesson(), doneAt: -1 });
  const lessonRef = useRef<Lesson>(startLesson());
  const lessonClock = useRef({ time: 0, jumps: 0 });
  // Whether the lesson was ever completed (stored), past any reset.
  const [learnt, setLearnt] = useState(lessonDone);
  const recorded = useRef(false);
  // The fireworks of the festival, sent away by a press.
  const hushed = useRef(false);
  // Gate progress for the HUD: next gate, misses, the last split.
  const [course, setCourse] = useState({
    gate: 0,
    missed: 0,
    split: 0,
    lastMissed: false,
  });
  const stopCount = useCallback(() => {
    if (counting.current) clearInterval(counting.current);
    counting.current = null;
    setCount(0);
  }, []);
  const enable = useCallback(
    (music = edition?.music ?? 0, then?: () => void) => {
      const level = full ? (edition?.effects ?? 0) : 0;
      const sound = effects(variant).sound || level > 0;
      if (!sound && !music && !audio.current) return;
      try {
        audio.current ??= skiAudio(sound, full, level, Boolean(full && edition?.course?.pipe));
        audio.current.effects(level);
        void audio.current.resume(music).then(
          () => {
            setAudioFailed(false);
            then?.();
          },
          () => setAudioFailed(true),
        );
      } catch {
        setAudioFailed(true);
      }
    },
    [variant, edition?.music, edition?.effects, edition?.course, full],
  );
  const [session] = useState(() => {
    const testing =
      import.meta.env.DEV || import.meta.env.VITE_WHITE_DESCENT_TEST === "1";
    const requested = testing
      ? new URLSearchParams(location.search).get("wdSeed")
      : null;
    const seed = requested === null ? 147 : Number(requested);
    const session = new SkiSession(
      Number.isSafeInteger(seed) ? seed : 147,
      variant ? { variant, layout: play ? "play" : "grove" } : undefined,
      edition?.course,
    );
    if (variant) session.race.configure({ lowMotion });
    if (edition?.expert) session.race.configure({ assistance: "expert" });
    const model = testing
      ? new URLSearchParams(location.search).get("wdModel")
      : null;
    if (model === "sidecut" || model === "relaxation")
      session.race.configure({ model });
    return session;
  });
  const race = session.race;
  // The other skiers (#153 phase 5): full course only.
  const [field] = useState(() => (full ? new Field(race) : null));
  // Tricks and places (#153 phase 6), on in Free Ride.
  const [free] = useState(() => {
    if (!full) return null;
    const ride = new FreeRide(race, loadSights());
    ride.onFind = () => saveSights(ride.found);
    return ride;
  });
  // The best moments and the crystals on the way: in races and Free Ride.
  const [highlights] = useState(() => {
    if (!full) return null;
    const show = new Highlights(race);
    show.on = true;
    return show;
  });
  const gather = edition?.crystals ?? false;
  useEffect(() => {
    if (highlights) highlights.gather = gather;
  }, [highlights, gather]);
  const [showView, setShowView] = useState<ShowView>(noShow);
  // What a replay needs beyond the ghost's tape (#154), and whether the
  // last run could not be kept.
  const [moves] = useState(() => new MoveRecorder());
  const [unsaved, setUnsaved] = useState(false);
  // One follower of the run for all of them; an effect, as state set-up may
  // run twice in development.
  useEffect(() => {
    if (!field || !free) return;
    race.onStep = (input) => {
      field.follow(input);
      free.follow(input);
      highlights?.follow(field.runs);
      moves.sample(race, free.on ? free.judge : null);
    };
  }, [race, field, free, moves, highlights]);
  const [freeView, setFreeView] = useState<FreeView | null>(null);
  const [placing, setPlacing] = useState<Placing | null>(null);
  const others = edition?.rivals,
    haunted = edition?.ghost,
    form = edition?.form;
  const lineUp = useCallback(() => {
    const along = modeRef.current !== "lesson";
    field?.select(
      along ? (others ?? []) : [],
      along && haunted ? loadGhost(race.course) : null,
      form,
    );
  }, [field, others, haunted, form, race]);
  useEffect(() => {
    lineUp();
    // Their finishing times, before the run rather than at its end.
    const warm = (others ?? []).map((id, i) =>
      setTimeout(() => forecast(id, race.course, race.seed, form?.[id]), 300 + i * 100),
    );
    return () => warm.forEach(clearTimeout);
  }, [lineUp, others, form, race]);
  const [probe] = useState(() => new PerfProbe());
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(race.snapshot());
  const [error, setError] = useState("");
  // Trial pages (a variant with settings) release held input at the finish.
  // The full course also takes settings since #150 but keeps its original
  // finish behaviour, which the Node/browser parity fixture pins.
  const enhanced = !!edition && !!variant;
  const trackLesson = useCallback(() => {
    if (modeRef.current !== "lesson" || race.phase !== "skiing") return;
    const clock = lessonClock.current;
    const dt = Math.max(0, race.time - clock.time) / race.pace;
    const jumped = race.jumps > clock.jumps;
    lessonClock.current = { time: race.time, jumps: race.jumps };
    const before = lessonRef.current;
    const after = advanceLesson(before, session.input, dt, jumped);
    if (after === before) return;
    lessonRef.current = after;
    const done = after.step === lessonSteps.length;
    if (done) {
      markLessonDone();
      setLearnt(true);
    }
    setLesson({ ...after, doneAt: done ? race.time / race.pace : -1 });
  }, [race, session]);
  // Every run starts its lesson (and its clock) afresh.
  const freshLesson = useCallback(() => {
    lessonRef.current = startLesson();
    lessonClock.current = { time: 0, jumps: 0 };
    setLesson({ ...startLesson(), doneAt: -1 });
  }, []);
  const sync = useCallback(() => {
    trackLesson();
    if (enhanced && race.phase === "finished") session.release();
    if (race.phase === "skiing") {
      // The full course updates its effects every frame (see onFrame).
      if (!full) audio.current?.update(race, session.input.brake);
    }
    else if ((race.playful || full) && race.phase === "finished")
      audio.current?.finish();
    // The countdown keeps the sound that its tap started running.
    else if (audio.current && !counting.current) audio.current.pause();
    if (full)
      setCourse((c) =>
        c.gate === race.gate && c.missed === race.missed.length
          ? c
          : {
              gate: race.gate,
              missed: race.missed.length,
              split: (race.splits.at(-1) ?? 0) / race.pace,
              lastMissed: race.missed.at(-1) === race.gate - 1,
            },
      );
    if (race.phase !== "finished") {
      hushed.current = false;
      recorded.current = false;
      setUnsaved(false);
    } else if (full && !recorded.current) {
      recorded.current = true;
      const kind = modeRef.current;
      // On the clock, whatever the pace; the tape stays on the engine's.
      const time = race.time / race.pace;
      const run = {
        score: time + race.missed.length * GATE_PENALTY,
        time,
        missed: race.missed.length,
        topSpeed: race.topSpeed * race.pace * 3.6,
        falls: race.falls,
        splits: race.splits.map((t) => t / race.pace),
      };
      // Read before this run is noted: what it adds is new.
      const book = kind === "lesson" ? null : loadStamps();
      // Only a race is scored; Free Ride and the lesson keep the best.
      const tape = (kind === "race" && field?.recorder.tape(run.score, race.time)) || null;
      const before = tape && loadGhost(race.course);
      const improved =
        kind === "race" && recordRun(run, race.course, tape ?? undefined);
      const ranking =
        kind === "race" && field?.runs.length ? field.ranking(run.score) : [];
      const { score, best: top } = free?.judge ?? { score: 0, best: null };
      const better = kind === "free" && recordTricks(score, race.course);
      const tricks = { score, top, best: loadTricks(race.course), improved: better };
      let reward: Reward | null = null;
      if (book && highlights) {
        const { id } = race.course,
          crystals = highlights.taken.size;
        const all = kind === "race" ? earned(run, race.course, crystals) : [];
        if (race.course.sights.length && race.course.sights.every((s) => free?.found.has(s.id))) all.push("sights");
        const today = dailyOf(dayOf(new Date()), courses.map((c) => c.id), highlights.gather);
        const done = kind === "race" && meets(today, race.course, run, crystals);
        if (done) addDay(today.date);
        reward = {
          score: highlights.score,
          record: kind === "race" && recordShow(highlights.score, race.course, crystals > 0) && highlights.score > 0,
          chain: highlights.best,
          crystals,
          all: highlights.crystals.length,
          had: countStamps(book),
          stamps: addStamps(book, id, all),
          goal: kind === "race" ? nextGoal(run, race.course, [...book[id], ...all, ...(highlights.gather ? [] : (["crystals"] as const))], crystals, chase(ranking)) : null,
          daily: kind === "race" && isDaily(today, race.course) ? { done, days: streak(loadDays(), today.date) } : null,
        };
      }
      if (field && kind !== "lesson" && race.time <= LONGEST)
        saveRun({
          v: 1,
          at: Date.now(),
          engine: ENGINE_VERSION,
          course: race.course.id,
          weather: race.course.weather ?? "clear",
          ...(race.course.pace ? { pace: race.course.pace } : {}),
          seed: race.seed,
          mode: kind,
          run,
          tricks: kind === "free" ? score : 0,
          tape: field.recorder.tape(run.score, race.time),
          moves: moves.moves,
          monkeys: true,
          families: true,
          bearTricks: true,
          lake: true,
        }).catch(() => setUnsaved(true));
      setResult({ reward, bells: race.snapshot().bells ?? null, tricks, ranking, tape, before, run, improved, best: improved ? run : loadBest(race.course), mode: kind });
    }
    if (highlights) {
      const { last, found } = highlights,
        chain = highlights.alive ? highlights.chain : 0;
      setShowView((was) => (was.last === last && was.chain === chain && was.found === found ? was : { last, chain, found, taken: highlights.taken.size }));
    }
    setFreeView(free?.on ? free.view() : null);
    if (field)
      setPlacing((was) => {
        const now = race.phase === "ready" || race.phase === "finished"
            ? null
            : field.placing();
        return was && now && was.place === now.place && was.gap === now.gap && was.other === now.other
          ? was
          : now;
      });
    setView(race.snapshot());
  }, [race, session, enhanced, full, trackLesson, field, free, moves, highlights]);
  // Why the run stopped by itself; null after the player's own pause.
  const [stopped, setStopped] = useState<Interruption | null>(null);
  const pause = useCallback(() => {
    stopCount();
    setStopped(null);
    session.dispatch("pause");
    sync();
  }, [session, sync, stopCount]);
  const interrupt = useCallback(
    (why: Interruption) => {
      // The full course rides on when the system takes a touch away (a palm
      // on a tablet): the control has let go already, press again to steer.
      if (full && why === "pointercancel") return;
      if (race.phase === "skiing") setStopped(why);
      if (counting.current) {
        // Leaving mid-count goes back to the start card, silent.
        stopCount();
        audio.current?.pause();
      }
      if ((race.playful || full) && race.phase === "finished")
        audio.current?.pause();
      session.dispatch(why);
      sync();
    },
    [session, sync, race, full, stopCount],
  );
  const start = useCallback(() => {
    stopCount();
    freshLesson();
    if (race.phase !== "skiing" && race.phase !== "paused") lineUp();
    if (!muted) enable();
    onStart?.();
    session.dispatch("start");
    sync();
  }, [session, sync, onStart, muted, enable, stopCount, freshLesson, race, lineUp]);
  // A start from the full-course UI counts 3, 2, 1 at the start line first.
  // Test drivers on the manual clock, the test API and the trial pages
  // start at once, as before.
  const begin = useCallback(() => {
    if (!full || session.manualClock) return start();
    if (counting.current) return;
    if (!muted) enable(undefined, () => audio.current?.count(3));
    session.dispatch("reset");
    lineUp();
    freshLesson();
    let n = 3;
    setCount(n);
    counting.current = setInterval(() => {
      if (--n > 0) {
        audio.current?.count(n);
        return setCount(n);
      }
      stopCount();
      audio.current?.count(0);
      onStart?.();
      session.dispatch("start");
      sync();
    }, 750);
    sync();
  }, [full, session, start, muted, enable, stopCount, onStart, sync, freshLesson, lineUp]);
  useEffect(() => stopCount, [stopCount]);
  // Picks the mode for the next run: on the title or the result card only.
  const choose = useCallback(
    (next: RunMode) => {
      if (counting.current || race.phase === "skiing" || race.phase === "paused")
        return;
      modeRef.current = next;
      race.scoring = next === "race";
      setMode(next);
      free?.switch(next === "free");
      if (highlights) {
        highlights.on = next !== "lesson";
        highlights.reset();
      }
      lineUp();
    },
    [race, lineUp, free, highlights],
  );
  // Back to the title from the pause or result card.
  const home = useCallback(() => {
    stopCount();
    session.dispatch("reset");
    lineUp();
    freshLesson();
    sync();
  }, [session, sync, stopCount, freshLesson, lineUp]);
  const resume = useCallback(() => {
    if (!muted) enable();
    session.dispatch("resume");
    sync();
  }, [session, sync, muted, enable]);
  const touch = (id: number, action: TouchAction, value: number | null) =>
    session.touch(id, action, value);
  useEffect(
    () => () => {
      audio.current?.close();
      audio.current = null;
    },
    [],
  );
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    const scheduled = requestAnimationFrame(() => {
      try {
        cleanup = mountDescent(
          host.current!,
          race,
          session.input,
          sync,
          setError,
          () => !session.manualClock,
          edition?.sky,
          full
            ? {
                camera: () => camera.current,
                quality: () => quality.current,
                gates: () => modeRef.current === "race",
                probe,
                field: field ?? undefined,
                free: free ?? undefined,
                highlights: highlights ?? undefined,
                wear: () => wear.current,
                party: {
                  gold: () =>
                    modeRef.current === "race" &&
                    medal(race.time / race.pace + race.missed.length * GATE_PENALTY, race.course.medals) === "gold",
                  hushed: () => hushed.current,
                  onBurst: () => audio.current?.burst(),
                },
                onFrame: () => {
                  trackLesson();
                  const heard = highlights?.hear();
                  if (race.phase !== "skiing") return;
                  audio.current?.update(race, session.input.brake);
                  if (heard?.length) audio.current?.chime(heard);
                  if (highlights) audio.current?.flow(highlights.alive ? highlights.chain : 0);
                },
              }
            : {},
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
      session.release();
    };
  }, [race, session, sync, edition?.sky, full, trackLesson, probe, field, free, highlights]);
  useEffect(() => {
    const movement = [
      "Space",
      "ShiftLeft",
      "ShiftRight",
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
    ];
    const down = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)
      )
        return;
      if (e.code === "Escape" && !e.repeat) {
        e.preventDefault();
        if (counting.current) interrupt("blur");
        else if (race.phase === "paused") resume();
        else pause();
      }
      if (
        e.code === "KeyR" &&
        !e.repeat &&
        (!race.trial || race.phase !== "ready")
      ) {
        e.preventDefault();
        begin();
      }
      if (movement.includes(e.code) && race.phase === "skiing") {
        e.preventDefault();
        session.key(e.code, true);
      }
    };
    const up = (e: KeyboardEvent) => session.key(e.code, false);
    const blur = () => interrupt("blur");
    let size: [number, number] = [innerWidth, innerHeight];
    const resize = () => {
      const next: [number, number] = [innerWidth, innerHeight];
      // Against the size at the last big change, so small steps add up.
      if (full && smallResize(size, next)) return;
      size = next;
      interrupt("resize");
    };
    const hidden = () => {
      if (document.hidden) interrupt("hidden");
      audio.current?.away(document.hidden);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [race, session, pause, resume, begin, interrupt, sync, full]);
  useEffect(() => {
    if (!(
      import.meta.env.DEV || import.meta.env.VITE_WHITE_DESCENT_TEST === "1"
    ))
      return;
    let frame = 0;
    const tick = () => {
      if (!session.manualClock) session.updateAuto();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const api: TestAPI = {
      snapshot: () => session.snapshot(),
      setInput: (i) => session.setInput(i),
      step: (seconds) => {
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 180)
          throw new RangeError("step seconds must be finite in [0,180]");
        session.stepTicks(Math.ceil(seconds / STEP));
        sync();
      },
      stepTicks: (count) => {
        if (!session.manualClock)
          throw new Error("Select manual clock before exact stepping");
        session.stepTicks(count);
        sync();
      },
      clock: (mode) => {
        session.manualClock = mode === "manual";
        race.accumulator = 0;
        session.release();
      },
      restart: start,
      auto: (enabled) => {
        session.auto = enabled;
        if (!enabled) session.release();
      },
      perf: () => probe.summary(),
      perfReset: () => probe.reset(),
      others: () =>
        (field?.figures() ?? []).map(({ id, figure }) => {
          const run = field!.runs.find((r) => r.id === id)?.race;
          return {
            id,
            x: figure.x,
            z: figure.z,
            falls: run?.falls ?? 0,
            done: run ? run.phase === "finished" : figure.z >= race.length,
          };
        }),
    };
    window.__WHITE_DESCENT__ = api;
    return () => {
      cancelAnimationFrame(frame);
      if (window.__WHITE_DESCENT__ === api) delete window.__WHITE_DESCENT__;
    };
  }, [session, race, start, sync, probe, field]);
  const configure = (options: Parameters<typeof race.configure>[0]) => {
    race.configure(options);
    sync();
  };
  const pad: PadInput = (id, value) => session.cross(id, value);
  return {
    pad,
    hushFireworks: () => {
      hushed.current = true;
    },
    musicVolume: (volume: number) => {
      if (!muted && race.phase === "skiing") enable(volume);
    },
    audioFailed,
    toggleMute: () => {
      if (!muted) audio.current?.pause();
      else if (race.phase === "skiing") enable();
    },
    host,
    race,
    field,
    view,
    error,
    start,
    begin,
    count,
    result,
    unsaved,
    course,
    placing,
    free: freeView,
    show: showView,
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
  };
}
