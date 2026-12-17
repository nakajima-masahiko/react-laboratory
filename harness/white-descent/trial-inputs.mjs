// Schedule independent of skier state. One tick is 1/120 s. Record changes only.
export const budget = 5400,
  seeds = [1, 23, 42, 147, 2026, 65537];
export const variants = ["B0", "A", "B", "spray", "sound", "camera", "C"];
export const original = [
  "coast",
  "tuck",
  "brake",
  "tuck-brake",
  "stop",
  "link",
  "tuck-link",
  "safe",
  "tuck-safe",
  "early",
  "late",
  "over",
  "wrong",
  "correct",
  "left",
  "right",
  "boundary-left",
  "boundary-right",
  "novice",
  "jump",
];
export const fixed = [
  ...original,
  "arc",
  "arc-upright",
  "shelf",
  "shelf-tuck",
  "counter",
  "drift",
  "offset",
  "offset-left",
  "absorb",
];
export function actions(policy, seed, randomSequence) {
  const rng = randomSequence(seed ^ 0xa341316c);
  const events = [];
  const variable = policy === "variable";
  const amplitude = variable
    ? 0.15 + rng() * 0.44
    : policy === "over"
      ? 0.85
      : 0.31;
  const delay = variable
    ? Math.round((rng() - 0.5) * 200)
    : policy === "early"
      ? -88
      : policy === "late"
        ? 102
        : 0;
  const span = variable ? 340 + Math.floor(rng() * 220) : 442;
  const tuck = ![
    "arc-upright",
    "shelf",
    "coast",
    "brake",
    "link",
    "safe",
    "novice",
  ].includes(policy);
  let steer = 0;
  for (let i = 0; i < budget; i++) {
    const t = i - delay;
    // First quarter arc heads to the right, then release and roll to the other side.
    let brake = false,
      jump = false;
    if (policy === "arc" || policy === "arc-upright") {
      steer =
        i < 350
          ? 0.26
          : i < 880
            ? -0.26
            : i < 1410
              ? 0.26
              : i < 1585
                ? -0.26
                : 0;
    } else if (policy === "offset" || policy === "offset-left") {
      steer = i < 200 ? (policy === "offset" ? 0.22 : -0.22) : 0;
    } else if (policy === "shelf" || policy === "shelf-tuck") {
      steer = i < 295 ? -0.76 : 0;
      brake = i >= 336 && i < 376;
    } else if (["drift", "counter", "absorb"].includes(policy)) {
      steer = i < 108 ? 0.72 : policy === "counter" && i < 156 ? -0.78 : 0;
      brake = policy === "absorb" && i >= 108 && i < 148;
    } else if (
      [
        "link",
        "tuck-link",
        "safe",
        "tuck-safe",
        "early",
        "late",
        "over",
        "wrong",
        "correct",
        "variable",
      ].includes(policy)
    ) {
      steer =
        t < 0
          ? 0
          : t < 235
            ? amplitude
            : t < 235 + span
              ? -amplitude
              : t < 235 + span * 2
                ? amplitude
                : t < 235 + span * 3
                  ? -amplitude
                  : 0;
      if (policy === "wrong" || policy === "correct") {
        if (i >= 120 && i < 230) steer = -0.85;
        if (policy === "correct" && i >= 230 && i < 365) steer = 0.88;
      }
      if (policy.includes("safe")) brake = i >= 360 && i < 395;
    } else if (policy === "left" || policy === "right")
      steer = i < 280 ? (policy === "left" ? -0.73 : 0.73) : 0;
    else if (policy.startsWith("boundary"))
      steer = policy.endsWith("left") ? -1 : 1;
    else if (policy === "novice" || policy === "random") {
      if (i % 133 === 0)
        steer = (rng() * 2 - 1) * (policy === "novice" ? 0.48 : 1);
      brake = policy === "random" && i % 841 > 813;
      jump = policy === "random" && i % 677 === 44;
    } else if (policy === "stop") brake = i >= 240;
    else if (policy.includes("brake")) brake = i >= 360 && i < 395;
    else if (policy === "jump") jump = [392, 808, 1220].includes(i);
    const prev = events.at(-1);
    if (
      !prev ||
      prev.steer !== steer ||
      prev.brake !== brake ||
      prev.jump !== jump
    )
      events.push({ at: i, steer, tuck, brake, jump });
  }
  return events;
}
