/** Bounds deliberately come from CONTRACT.md, not engine constants. */
export const EPSILON = 1e-9;
export function violation(s, before, input, action) {
  const values = [
    s.x,
    s.y,
    s.z,
    s.speed,
    s.heading,
    s.time,
    s.tick,
    s.finishCount,
    s.remaining,
    s.boardHeading,
    s.collisions.boundaryContacts,
    ...Object.values(s.position),
    ...Object.values(s.velocity),
    s.ground.height,
    ...Object.values(s.ground.normal),
  ];
  if (values.some((n) => !Number.isFinite(n))) return "non-finite";
  if (
    s.speed < 0 ||
    s.speed > 28 + EPSILON ||
    (!action &&
      before?.phase === "skiing" &&
      !input.tuck &&
      s.speed > 23 + EPSILON)
  )
    return "speed-limit";
  if (Math.abs(s.x) > 65 || s.z < 0 || s.z > 1800) return "course-bounds";
  if (!s.grounded || Math.abs(s.y - s.ground.height) > EPSILON)
    return "ground-contact";
  if (Math.abs(Math.hypot(...Object.values(s.ground.normal)) - 1) > EPSILON)
    return "ground-normal";
  if (
    s.finishCount > 1 ||
    (s.phase === "finished" &&
      (s.finishCount !== 1 || s.z !== 1800 || s.speed !== 0))
  )
    return "finish-once";
  if (before && !action && before.phase !== "skiing") {
    if (
      ["x", "y", "z", "time", "tick", "finishCount"].some(
        (k) => s[k] !== before[k],
      )
    )
      return before.phase === "paused" ? "pause-freeze" : "inactive-freeze";
  }
  if (
    !Number.isSafeInteger(s.tick) ||
    s.tick < 0 ||
    Math.abs(s.time - s.tick / 120) > EPSILON
  )
    return "virtual-clock";
  if (
    before &&
    !action &&
    before.phase === "skiing" &&
    s.z + EPSILON < before.z
  )
    return "no-reverse";
  if (
    Math.abs(s.remaining - (1800 - s.z)) > EPSILON ||
    ["x", "y", "z"].some((k) => s.position[k] !== s[k]) ||
    s.boardHeading !== s.heading
  )
    return "observation-consistency";
  const releases = [
    "start",
    "retry",
    "reset",
    "pause",
    "resume",
    "blur",
    "resize",
    "hidden",
    "pointercancel",
  ];
  if (
    releases.includes(action) &&
    (s.input.steer !== 0 ||
      s.input.tuck ||
      s.input.brake ||
      s.automation?.enabled)
  )
    return "input-release";
  return null;
}
export function expectedPhase(phase, action) {
  if (action === "start" || action === "retry") return "skiing";
  if (action === "reset") return "ready";
  if (action === "resume") return phase === "paused" ? "skiing" : phase;
  if (["pause", "blur", "resize", "hidden", "pointercancel"].includes(action))
    return phase === "skiing" ? "paused" : phase;
  return phase;
}
export function compareSnapshots(a, b, path = "") {
  if (typeof a !== typeof b || a === null || b === null)
    return a === b ? [] : [path];
  if (typeof a === "number")
    return Number.isFinite(a) &&
      Number.isFinite(b) &&
      Math.abs(a - b) <= EPSILON
      ? []
      : [path];
  if (typeof a !== "object") return a === b ? [] : [path];
  if (Object.keys(a).sort().join() !== Object.keys(b).sort().join())
    return [`${path}.keys`];
  return Object.keys(a).flatMap((k) =>
    compareSnapshots(a[k], b[k], `${path}.${k}`),
  );
}
