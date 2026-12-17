/** Bounds deliberately come from CONTRACT.md, not engine constants. */
export const EPSILON = 1e-9;
export function violation(s, before, input, action, length = 1800) {
  const values = [
    s.edgeAngle,
    s.travelHeading,
    s.slipAngle,
    s.airPitch,
    s.verticalSpeed,
    s.airTime,
    s.fallRemaining,
    s.falls,
    s.jumps,
    s.crests,
    s.landings,
    s.lastImpactSpeed,
    s.lastLandingAngle,
    s.collisions.strikes,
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
  if (Math.abs(s.x) > 65 || s.z < 0 || s.z > length) return "course-bounds";
  if (
    s.grounded
      ? Math.abs(s.y - s.ground.height) > EPSILON
      : s.y <= s.ground.height
  )
    return "ground-contact";
  if (
    s.jumps + s.crests - s.landings !== Number(!s.grounded) ||
    (s.grounded
      ? s.airTime !== 0 || s.verticalSpeed !== 0
      : s.airTime <= 0 || s.airTime > 2)
  )
    return "flight-balance";
  if (before && !action && before.phase === "skiing" && !s.grounded) {
    if (
      before.grounded &&
      !(input.jump || before.jumpQueued || s.crests === before.crests + 1)
    )
      return "uncommanded-flight";
    if (
      !before.grounded &&
      (Math.abs(s.verticalSpeed - before.verticalSpeed + 9.81 / 120) >
        EPSILON ||
        Math.abs(s.y - before.y - before.verticalSpeed / 120 + 4.905 / 14400) >
          EPSILON)
    )
      return "ballistic-flight";
  }
  if (before && !action && before.phase === "skiing") {
    if (Math.hypot(s.x - before.x, s.z - before.z) * 120 > 28 + EPSILON)
      return "excess-displacement";
    if (
      !before.grounded &&
      s.grounded &&
      before.y + before.verticalSpeed / 120 - 4.905 / 14400 >
        s.ground.height + EPSILON
    )
      return "premature-landing";
  }
  if (
    s.fallRemaining < 0 ||
    s.fallRemaining > 1.4 ||
    (s.fallRemaining > 0 && (!s.grounded || s.speed !== 0))
  )
    return "fall-state";
  if (Math.abs(Math.hypot(...Object.values(s.ground.normal)) - 1) > EPSILON)
    return "ground-normal";
  if (
    s.finishCount > 1 ||
    (s.phase === "finished" &&
      (s.finishCount !== 1 || s.z !== length || s.speed !== 0))
  )
    return "finish-once";
  if (before && !action && before.phase !== "skiing") {
    if (
      [
        "x",
        "y",
        "z",
        "time",
        "tick",
        "finishCount",
        "airTime",
        "fallRemaining",
        "verticalSpeed",
        "edgeAngle",
        "falls",
        "jumps",
        "landings",
      ].some((k) => s[k] !== before[k])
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
    Math.abs(s.remaining - (length - s.z)) > EPSILON ||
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
      s.jumpQueued ||
      s.input.jump ||
      s.input.edge ||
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
