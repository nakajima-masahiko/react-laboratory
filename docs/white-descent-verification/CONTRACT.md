# WHITE DESCENT verification contract v1

Frozen from #156/#147 before implementation, on main b6d6af0. Existing #148 tests remain authoritative and must not be weakened. Changing a bound/expected result requires independent review and owner approval, not editing it until green. This file is a specification, not a security boundary.

## Independent oracles

- All numeric physical values are finite. Metres/seconds, 120 Hz. Active `time = tick / 120` within absolute 1e-9 s for a bounded run. No active step in ready/paused/finished.
- Scalar speed is in [0,28] m/s; ordinary posture <=23. x within [-65,65], z within [0,1800]. Never reverse. Contact position equals the triangulated rendered surface within 1e-9 m. Ground normal is unit length within 1e-9.
- Finish at z=1800 exactly, finishCount=1, then time/position/tick/count stay frozen. No score or falling mechanism exists: score, falls and gates are null/unsupported, never reported as verified zero.
- ready -> start/retry -> skiing; skiing -> pause/interruption -> paused; paused -> resume -> skiing; active steps reach finished; reset -> ready. pause/resume in other phases do not invent transitions. start/retry reset the run through normal initialization.
- start/retry/reset/pause/resume/blur/resize/hidden/pointercancel release all input. UI rotation/interruption must pause a running game. Owner-approved exception (2026-12-23), full-course UI only: a pointercancel releases that control and the run goes on, and a resize no larger than an address bar (width within 3%, height within 20%) does not pause; the trial pages still pause on both. Keyboard and pointer input share the same input state as tests, not a parallel implementation.
- Same seed + ordered input/events + fixed ticks gives exactly equal semantic state and digest on the same Node/runtime. Node vs browser floating values use absolute tolerance 1e-9; integer ticks, enums, input and event counts match exactly. No tolerance is used to forgive NaN, bounds or wrong phases.

## Evaluation sets and outcomes

Fixed set: terrain seeds [1,23,42,147,2026,65537] x [none,straight,turn,alternating,brake,autopilot] = 36 complete bounded attempts. Exploration: 100 distinct seeds starting at 100000, policy=random, PRNG seed separate from terrain. Exploration never replaces a failing fixed case. tick limit 21600 (180 virtual seconds). Brake is a negative control expected to time out; timeout remains an unsuccessful finish, and is reported separately from invariant failure, invalid input, crash, and harness wall timeout. It is never counted as a finish.

36 attempts <=10 process seconds is an exploratory performance target, not permission to shorten an attempt, skip physics or loosen checks. Record actual process/compile/simulation time, virtual seconds/real seconds, completed/total, maximum speed, bounds contacts, anomalies, exit reasons, and input/state digests. Preserve failed input/event fixtures, provenance and exact replay commands.

## Required independent checks

1. Existing physical tests; same-seed repetition; exhaustive short state/event paths plus finished-state suffixes; reset/pause/finish invariants.
2. Isolated mutations: paused clock advances, input release omitted, NaN position, finish double-counted. Every mutant must actually execute and produce the expected oracle violation; compiler errors/timeouts are not kills.
3. Deterministic fixture replay and reduction retaining the same failure classification. Failure CLI exits nonzero; expected negative controls are explicitly named in the benchmark, not silently accepted.
4. Browser manual-clock comparisons against Node at matching ticks and initial conditions, separate from real keyboard/touch UI E2E.
5. PC/tablet/phone UI completion, pause/resume/retry, rotation/blur/pointercancel; screenshots/video/errors and telemetry linked under one run ID. API-only checks cannot certify UI operation. Release build exposes no test control hooks.
6. Single Verify entry: type/lint/core/benchmark/E2E/release guard/evidence, explicit passed/failed/not-run, failures nonzero, locked acceptance fixtures unchanged. Lightweight CI and opt-in full checks.

## Scope and claims

No #149 carving or #150 artwork changes. No TLA+ claim: the executable state model is bounded property/model testing, not formal verification. Chromium touch emulation is not real iPhone/iPad/Android/Safari verification. Original source is a secondary case analysis, not measured evidence for this project: https://github.com/nakajima-masahiko/ai-dev-playbook/blob/main/docs/principles/verification-driven-autonomous-development.md (blob 239c311a3eb87fd255551982afacc2c90338b045).
