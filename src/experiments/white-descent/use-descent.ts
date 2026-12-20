import type { Edition } from "./edition";
import type { PadInput } from "./CrossPad";
import { skiAudio } from "./ski-audio";
import {
  advanceLesson,
  effects,
  GATE_PENALTY,
  lessonSteps,
  startLesson,
  type Lesson,
  type RunMode,
  type Variant,
} from "./trial";
import { useCallback, useEffect, useRef, useState } from "react";
import { STEP, type Input } from "./engine";
import { SkiSession, type Interruption, type TouchAction } from "./session";
import { mountDescent } from "./scene";
import { PerfProbe, type PerfSummary } from "./perf";
import type { Quality } from "./quality";
import {
  lessonDone,
  loadBest,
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
};
declare global {
  interface Window {
    __WHITE_DESCENT__?: TestAPI;
  }
}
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
  }>(() => ({
    run: { score: 0, time: 0, missed: 0, topSpeed: 0, falls: 0, splits: [] },
    best: full ? loadBest(edition?.course) : null,
    improved: false,
    mode: "race",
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
    (music = edition?.music ?? 0) => {
      const level = full ? (edition?.effects ?? 0) : 0;
      const sound = effects(variant).sound || level > 0;
      if (!sound && !music && !audio.current) return;
      try {
        audio.current ??= skiAudio(sound, full, level);
        audio.current.effects(level);
        void audio.current.resume(music).then(
          () => setAudioFailed(false),
          () => setAudioFailed(true),
        );
      } catch {
        setAudioFailed(true);
      }
    },
    [variant, edition?.music, edition?.effects, full],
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
    const dt = Math.max(0, race.time - clock.time);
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
    setLesson({ ...after, doneAt: done ? race.time : -1 });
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
              split: race.splits.at(-1) ?? 0,
              lastMissed: race.missed.at(-1) === race.gate - 1,
            },
      );
    if (race.phase !== "finished") recorded.current = false;
    else if (full && !recorded.current) {
      recorded.current = true;
      const kind = modeRef.current;
      const run = {
        score: race.time + race.missed.length * GATE_PENALTY,
        time: race.time,
        missed: race.missed.length,
        topSpeed: race.topSpeed * 3.6,
        falls: race.falls,
        splits: [...race.splits],
      };
      // Only a race is scored; Free Ride and the lesson keep the best.
      const improved = kind === "race" && recordRun(run, race.course);
      setResult({ run, improved, best: improved ? run : loadBest(race.course), mode: kind });
    }
    setView(race.snapshot());
  }, [race, session, enhanced, full, trackLesson]);
  const pause = useCallback(() => {
    stopCount();
    session.dispatch("pause");
    sync();
  }, [session, sync, stopCount]);
  const interrupt = useCallback(
    (why: Interruption) => {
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
    if (!muted) enable();
    onStart?.();
    session.dispatch("start");
    sync();
  }, [session, sync, onStart, muted, enable, stopCount, freshLesson]);
  // A start from the full-course UI counts 3, 2, 1 at the start line first.
  // Test drivers on the manual clock, the test API and the trial pages
  // start at once, as before.
  const begin = useCallback(() => {
    if (!full || session.manualClock) return start();
    if (counting.current) return;
    if (!muted) enable();
    session.dispatch("reset");
    freshLesson();
    let n = 3;
    setCount(n);
    counting.current = setInterval(() => {
      if (--n > 0) return setCount(n);
      stopCount();
      onStart?.();
      session.dispatch("start");
      sync();
    }, 750);
    sync();
  }, [full, session, start, muted, enable, stopCount, onStart, sync, freshLesson]);
  useEffect(() => stopCount, [stopCount]);
  // Picks the mode for the next run: on the title or the result card only.
  const choose = useCallback(
    (next: RunMode) => {
      if (counting.current || race.phase === "skiing" || race.phase === "paused")
        return;
      modeRef.current = next;
      race.scoring = next === "race";
      setMode(next);
    },
    [race],
  );
  // Back to the title from the pause or result card.
  const home = useCallback(() => {
    stopCount();
    session.dispatch("reset");
    freshLesson();
    sync();
  }, [session, sync, stopCount, freshLesson]);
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
                onFrame: () => {
                  trackLesson();
                  if (race.phase === "skiing")
                    audio.current?.update(race, session.input.brake);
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
  }, [race, session, sync, edition?.sky, full, trackLesson, probe]);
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
    const blur = () => interrupt("blur"),
      resize = () => interrupt("resize");
    const hidden = () => {
      if (document.hidden) interrupt("hidden");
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
  }, [race, session, pause, resume, begin, interrupt, sync]);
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
    };
    window.__WHITE_DESCENT__ = api;
    return () => {
      cancelAnimationFrame(frame);
      if (window.__WHITE_DESCENT__ === api) delete window.__WHITE_DESCENT__;
    };
  }, [session, race, start, sync, probe]);
  const configure = (options: Parameters<typeof race.configure>[0]) => {
    race.configure(options);
    sync();
  };
  const pad: PadInput = (id, value) => session.cross(id, value);
  return {
    pad,
    musicVolume: (volume: number) => {
      if (!muted && race.phase === "skiing") enable(volume);
    },
    audioFailed,
    toggleMute: () => {
      if (!muted) audio.current?.pause();
      else if (race.phase === "skiing") enable();
    },
    host,
    view,
    error,
    start,
    begin,
    count,
    result,
    course,
    mode,
    choose,
    home,
    lesson,
    learnt,
    probe,
    pause,
    resume,
    touch,
    interrupt,
    configure,
  };
}
