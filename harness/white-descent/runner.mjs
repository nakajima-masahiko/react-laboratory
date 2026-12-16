import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { violation, expectedPhase } from "./oracle.mjs";
export class InputError extends Error {}
export const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const actions = [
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
export function validateFixture(f) {
  if (
    !f ||
    typeof f !== "object" ||
    f.schemaVersion !== 1 ||
    !Number.isSafeInteger(f.seed) ||
    f.seed < 0 ||
    f.seed > 0xffffffff ||
    !Number.isSafeInteger(f.maxTicks) ||
    f.maxTicks < 1 ||
    f.maxTicks > 120000 ||
    !Array.isArray(f.events)
  )
    throw new InputError("Invalid fixture header/tick budget");
  if (f.model !== undefined && !["sidecut", "relaxation"].includes(f.model))
    throw new InputError("Invalid model");
  if (
    f.assistance !== undefined &&
    !["beginner", "expert"].includes(f.assistance)
  )
    throw new InputError("Invalid assistance");
  let previous = -1;
  for (const e of f.events) {
    if (
      !e ||
      typeof e !== "object" ||
      !Number.isSafeInteger(e.at) ||
      e.at < previous ||
      e.at < 0 ||
      e.at >= f.maxTicks
    )
      throw new InputError(
        "Fixture events must be ordered and inside the tick budget",
      );
    previous = e.at;
    if (actions.includes(e.action)) continue;
    if (
      e.action === "input" &&
      e.input &&
      Number.isFinite(e.input.steer) &&
      Math.abs(e.input.steer) <= 1 &&
      typeof e.input.tuck === "boolean" &&
      typeof e.input.brake === "boolean" &&
      (e.input.jump === undefined || typeof e.input.jump === "boolean") &&
      (e.input.edge === undefined ||
        (Number.isFinite(e.input.edge) &&
          e.input.edge >= 0 &&
          e.input.edge <= 1))
    )
      continue;
    if (
      e.action === "key" &&
      typeof e.code === "string" &&
      typeof e.down === "boolean"
    )
      continue;
    if (
      e.action === "touch" &&
      Number.isSafeInteger(e.id) &&
      ["steer", "tuck", "brake", "edge", "jump"].includes(e.control) &&
      (e.value === null || (Number.isFinite(e.value) && Math.abs(e.value) <= 1))
    )
      continue;
    if (e.action === "auto" && typeof e.enabled === "boolean") continue;
    throw new InputError(`Invalid fixture action: ${e.action}`);
  }
  return f;
}
export function applyEvent(session, e) {
  if (actions.includes(e.action)) session.dispatch(e.action);
  else if (e.action === "input") session.setInput(e.input);
  else if (e.action === "key") session.key(e.code, e.down);
  else if (e.action === "touch") session.touch(e.id, e.control, e.value);
  else if (e.action === "auto") session.auto = e.enabled;
}
export function run(core, config, options = {}) {
  const began = performance.now();
  const session = new core.SkiSession(config.seed);
  const fixture = config.fixture && validateFixture(config.fixture);
  if (fixture?.model) session.race.configure({ model: fixture.model });
  if (fixture?.assistance)
    session.race.configure({ assistance: fixture.assistance });
  const policy = fixture
    ? null
    : core.controller(config.controller, config.inputSeed ?? config.seed);
  const events = fixture?.events ?? [{ at: 0, action: "start" }];
  const recordedEvents = fixture
    ? structuredClone(events)
    : [{ at: 0, action: "start" }];
  const inputHash = createHash("sha256");
  const trace = [],
    recent = [];
  let before = session.snapshot(),
    eventIndex = 0,
    failure = null,
    maximumSpeed = 0,
    pathExcursions = 0,
    firstFinish = null,
    scheduledTicks = 0,
    lastInput = "";
  const maxTicks = fixture?.maxTicks ?? config.maxTicks;
  for (let wallTick = 0; wallTick < maxTicks; wallTick++) {
    scheduledTicks = wallTick + 1;
    try {
      while (eventIndex < events.length && events[eventIndex].at === wallTick) {
        const event = events[eventIndex++],
          prior = session.snapshot();
        before = prior;
        applyEvent(session, event);
        const after = session.snapshot();
        failure = violation(after, prior, session.input, event.action);
        if (
          !failure &&
          after.phase !== expectedPhase(prior.phase, event.action)
        )
          failure = "phase-model";
        if (failure) break;
      }
      if (failure) break;
      if (policy) {
        const input = policy(wallTick, { x: session.race.x });
        session.setInput(input);
        const json = JSON.stringify(input);
        if (json !== lastInput) {
          recordedEvents.push({
            at: wallTick,
            action: "input",
            input: { ...input },
          });
          lastInput = json;
        }
      }
      session.updateAuto();
      const usedInput = { ...session.input };
      inputHash.update(JSON.stringify(usedInput));
      before = session.snapshot();
      session.race.step(usedInput);
      const state = session.snapshot();
      scheduledTicks = wallTick + 1;
      if (Math.abs(state.x) > 65 || state.z < 0 || state.z > 1800)
        pathExcursions++;
      maximumSpeed = Math.max(maximumSpeed, state.speed);
      failure = violation(state, before, usedInput);
      recent.push({ wallTick, input: usedInput, state });
      if (recent.length > 16) recent.shift();
      if (options.trace) trace.push({ wallTick, input: usedInput, state });
      if (failure) break;
      if (state.phase === "finished") {
        firstFinish ??= wallTick;
        if (!fixture && wallTick - firstFinish >= 8) break;
      }
    } catch (error) {
      failure = `crash:${error.message}`;
      break;
    }
  }
  const final = session.snapshot();
  const reason = failure
    ? failure.startsWith("crash:")
      ? "crash"
      : "invariant-violation"
    : final.phase === "finished"
      ? "finished"
      : "tick-limit";
  const replay = {
    schemaVersion: 1,
    seed: config.seed,
    model: session.race.options.model,
    assistance: session.race.options.assistance,
    maxTicks: Math.max(1, scheduledTicks),
    events: recordedEvents.filter((e) => e.at < Math.max(1, scheduledTicks)),
  };
  const elapsedMs = performance.now() - began;
  return {
    seed: config.seed,
    inputSeed: config.inputSeed ?? config.seed,
    controller: config.controller ?? "fixture",
    maxTicks,
    scheduledTicks,
    terminationReason: reason,
    failureKind: failure,
    completed: reason === "finished",
    virtualSeconds: final.time,
    elapsedMs,
    realtimeRatio: final.time / (elapsedMs / 1000),
    maximumSpeed,
    falls: final.falls,
    jumps: final.jumps,
    crests: final.crests,
    landings: final.landings,
    strikes: final.collisions.strikes,
    gates: null,
    score: null,
    pathExcursions,
    boundaryContacts: final.collisions.boundaryContacts,
    stateDigest: digest(final),
    inputDigest: inputHash.digest("hex"),
    final,
    ...(failure || reason === "tick-limit"
      ? { failure: { before, after: final, recent, replay } }
      : {}),
    ...(options.trace ? { trace } : {}),
    replay,
  };
}
