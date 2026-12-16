import { useCallback, useEffect, useRef, useState } from "react";
import { Descent, emptyInput, type Input } from "./engine";
import { mountDescent } from "./scene";
export type TestAPI = {
  snapshot: () => ReturnType<Descent["snapshot"]> & { input: Input };
  setInput: (input: Input) => void;
  step: (seconds: number) => void;
  auto: (enabled: boolean) => void;
};
declare global {
  interface Window {
    __WHITE_DESCENT__?: TestAPI;
  }
}
export function useDescent() {
  const [race] = useState(() => {
    const testing =
      import.meta.env.DEV || import.meta.env.VITE_WHITE_DESCENT_TEST === "1";
    const requested = testing
      ? new URLSearchParams(location.search).get("wdSeed")
      : null;
    const seed = requested === null ? 147 : Number(requested);
    return new Descent(Number.isSafeInteger(seed) ? seed : 147);
  });
  const input = useRef(emptyInput()),
    keys = useRef(new Set<string>());
  const touches = useRef(
    new Map<number, { action: "steer" | "tuck" | "brake"; value: number }>(),
  );
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(race.snapshot());
  const [error, setError] = useState("");
  const sync = useCallback(() => setView(race.snapshot()), [race]);
  const refresh = useCallback(() => {
    const has = (a: string, b: string) =>
      keys.current.has(a) || keys.current.has(b);
    let steer =
      Number(has("ArrowRight", "KeyD")) - Number(has("ArrowLeft", "KeyA"));
    let tuck = has("ArrowUp", "KeyW"),
      brake = has("ArrowDown", "KeyS");
    for (const touch of touches.current.values()) {
      if (touch.action === "steer") steer = touch.value;
      if (touch.action === "tuck") tuck = true;
      if (touch.action === "brake") brake = true;
    }
    Object.assign(input.current, { steer, tuck, brake });
  }, []);
  const release = useCallback(() => {
    keys.current.clear();
    touches.current.clear();
    Object.assign(input.current, emptyInput());
  }, []);
  const pause = useCallback(() => {
    release();
    race.pause();
    sync();
  }, [race, release, sync]);
  const start = useCallback(() => {
    release();
    race.start();
    sync();
  }, [race, release, sync]);
  const resume = useCallback(() => {
    release();
    race.resume();
    sync();
  }, [race, release, sync]);
  const touch = (
    id: number,
    action: "steer" | "tuck" | "brake",
    value: number | null,
  ) => {
    if (value === null) touches.current.delete(id);
    else if (race.phase === "skiing") {
      // One owner for the stick; other fingers can independently use the right controls.
      if (
        action === "steer" &&
        [...touches.current.entries()].some(
          ([owner, t]) => owner !== id && t.action === "steer",
        )
      )
        return;
      touches.current.set(id, { action, value });
    }
    refresh();
  };
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    const scheduled = requestAnimationFrame(() => {
      try {
        cleanup = mountDescent(
          host.current!,
          race,
          input.current,
          sync,
          setError,
        );
      } catch {
        setError(
          "3D描画を開始できません。WebGLを有効にしてページを再読み込みしてください。",
        );
      }
    });
    const movement = [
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
        if (race.phase === "paused") resume();
        else pause();
      }
      if (e.code === "KeyR" && !e.repeat) {
        e.preventDefault();
        start();
      }
      if (movement.includes(e.code) && race.phase === "skiing") {
        e.preventDefault();
        keys.current.add(e.code);
        refresh();
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.code);
      refresh();
    };
    const hidden = () => {
      if (document.hidden) pause();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", pause);
    window.addEventListener("resize", pause);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      cancelAnimationFrame(scheduled);
      cleanup?.();
      release();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", pause);
      window.removeEventListener("resize", pause);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [race, refresh, release, pause, resume, start, sync]);
  useEffect(() => {
    if (!(
      import.meta.env.DEV || import.meta.env.VITE_WHITE_DESCENT_TEST === "1"
    ))
      return;
    let auto = false,
      frame = 0;
    const tick = () => {
      if (auto && race.phase === "skiing")
        Object.assign(input.current, {
          steer: Math.max(-1, Math.min(1, -race.x * 0.02)),
          tuck: true,
          brake: false,
        });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const api: TestAPI = {
      snapshot: () => ({ ...race.snapshot(), input: { ...input.current } }),
      setInput: (i) => {
        Object.assign(input.current, i);
      },
      step: (seconds) => {
        for (let s = 0; s < Math.min(180, seconds); s += 1 / 120)
          race.step(input.current);
        sync();
      },
      auto: (enabled) => {
        auto = enabled;
        if (!auto) release();
      },
    };
    window.__WHITE_DESCENT__ = api;
    return () => {
      cancelAnimationFrame(frame);
      if (window.__WHITE_DESCENT__ === api) delete window.__WHITE_DESCENT__;
    };
  }, [race, release, sync]);
  return { host, view, error, start, pause, resume, touch };
}
