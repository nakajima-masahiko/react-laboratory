# WHITE DESCENT verification workbench

The game and the development harness are two products. The [#149 addendum](../white-descent-carving/EXPLORATION.md) extends the locked #156 baseline with carving, airborne and recovery tests. Requirements: [#156](https://github.com/nakajima-masahiko/react-laboratory/issues/156), [#147](https://github.com/nakajima-masahiko/react-laboratory/issues/147), and [original principle](https://github.com/nakajima-masahiko/ai-dev-playbook/blob/main/docs/principles/verification-driven-autonomous-development.md). Prerequisite #148 was merged as PR #157, main b6d6af0.

## One verification entry

```sh
npm ci
# No WebGL, browser, audio, private CandleCore source or real-time waiting required:
npm run ski:verify -- --level core --run-id my-core-001
# Full acceptance. First prepare existing CandleCore as documented in vendor/candle-core/README.md.
npx playwright install chromium
npm run ski:verify -- --level full --run-id my-full-001
# Optional installed-browser selection, e.g. on this Cloud:
PW_EXECUTABLE_PATH=/usr/bin/chromium npm run ski:verify -- --level full --run-id cloud-full-001
```

IDs must be unique. Reports are in `validation-artifacts/white-descent/<id>/verify.json`; existing directories/files are rejected. Each stage records its actual command, wall duration, exit code, log, selected status and timeout. A failed stage exits nonzero and subsequent dependent work is `not-run`. An instrumented build is followed by a release-build cleanup attempt even on E2E failure. A core-only pass explicitly lists browser/exploration/release/video as unverified. Full output is gitignored; copy only reviewed, compact evidence into `artifacts/white-descent-verification/<id>/`.

Stages: locked contract -> checks without a browser, all at once (focused strict core type check, whole-repo lint, existing physical tests, model/mutation/replay tests, carving tests, full-only matched comparison, fixed 36, full-only exploration 100, existing kart physics) -> instrumented whole-project build/type -> actual UI plus manual-clock parity -> normal build -> API non-exposure -> affected existing browser regressions -> demo. Full browser results are separated into `browser/ui`, `browser/release`, `browser/regression`; they never overwrite each other. Browser screenshots/telemetry/Trace and demo all share the same run ID. CI uses core on PRs; opt-in workflow_dispatch full requires the existing CandleCore read secret. CI enforcement still depends on repository branch/review settings: the Skill/hash lock cannot authorize or protect itself.

### Time and parallel runs

Target: full under 15 minutes on 4 CPUs. The browser tests ride in real time, so one at a time left about 60% of the CPU idle. Now:

- The checks without a browser run at once, as many as there are CPUs. A `node --test` stage counts as the number of files it runs side by side (up to CPUs - 1); counted as one, such stages crowded each other out and reached their 120 s limit on slow GitHub machines (2026-12-26).
- Browser tests run 3 at a time (`playwright.white-descent.config.ts`), 1 at a time below 4 CPUs. The two trial groups run side by side, with 3 and 2 pages. `WD_WORKERS` overrides the count; the GitHub workflow sets 1, because its machines draw 2-3 times slower and 5 of 55 tests failed there with 3. One at a time, the browser group does not finish there within its 30 minutes, so run full in a Cloud session. The game keeps real time only above 10 frames a second, so do not raise the count without checking the CPU load.
- `verify.mjs` turns the Playwright trace off: recording every test cost about a quarter of the CPU. When a browser stage fails, its failed tests run once more, one by one, with the trace on, into `diagnosis/<stage>/`. This never changes the stage's status: a failure stays a failure even if `diagnosis.passedAlone` is true in `verify.json`. There are still no retries.
- The demo runs alone because its video is evidence of motion.

A new browser test must open its own page and write files under names of its own. Press the buttons of the start, pause and result card with `pressCard` (`tests/browser/white-descent-card.ts`): the card drops a second tap at the same spot within 0.45 s.

## Direct headless CLI

```sh
npm run ski:simulate -- --seed 42 --controller autopilot --runs 36 --out validation-artifacts/first.json
npm run ski:simulate -- --matrix fixed --out validation-artifacts/fixed.json
npm run ski:simulate -- --matrix exploration --out validation-artifacts/exploration.json
npm run ski:simulate -- --matrix all --run-id research-001 --out validation-artifacts/research.json
npm run ski:simulate -- --seed 147 --controller brake --max-ticks 120 --out validation-artifacts/brake.json
# The last command is a deliberate negative control and exits 2 (not a successful finish).
```

Controllers: `none` (gravity without commands), `straight` (constant tuck), `turn`, `alternating`, `brake`, `random`, `autopilot`. Controllers write only the human Input fields. The runner calls the exact production `Descent.step`; it does not implement another physics engine. TypeScript is transpiled into an ephemeral CommonJS directory, removed immediately; production/browser builds still use Vite/TypeScript normally. No DOM, Three.js, WebGL, audio or sleeps are imported by the CLI. Input RNG and terrain seeds are separate. Fixed acceptance seeds and exploration seeds come from the reviewed [contract](CONTRACT.md).

Every attempt runs up to 21600 ticks unless finished/violated, including brake's 180 virtual seconds. Eight post-finish ticks test that finish/time/position remain frozen. Fixed timeout negative controls remain in the denominator and are labelled, never counted as finishes. Reports include compilation/process/simulation time, virtual/real ratio, end reason, max speed, boundary contacts, input/state SHA-256, last 16 failure frames and a replay fixture. Optional `--trace` retains every frame and can be large; default traces are off. In #149, falls and obstacle impacts are measured. Gates and score remain null. `pathExcursions` counts observed out-of-bounds states; boundary contact is the existing clamp, not a tree collision.

## Reproduce and reduce

A fixture has `{schemaVersion:1, seed, maxTicks, events}` and can specify model and assistance. Input accepts optional jump (boolean) and edge (0..1). Events are ordered by `at` (scheduler tick), can share a tick, and are applied before that tick's actual engine step. Scheduler ticks keep advancing during pause while engine tick/time stay frozen. Available actions: start/retry/reset/pause/resume/blur/resize/hidden/pointercancel, input, key, touch, auto. No event sets position or finished state. Identical held inputs are stored only when they change.

```sh
npm run ski:simulate -- --fixture <run>/fault-input-leak.fixture.json --mutation input-leak --minimize --out validation-artifacts/reproduce.json
npm run ski:simulate -- --fixture <run>/input-leak.minimal.fixture.json --mutation input-leak --out validation-artifacts/replay.json
# Without --mutation the fixed product must survive the same fixture:
npm run ski:simulate -- --fixture <run>/input-leak.minimal.fixture.json --out validation-artifacts/baseline.json
```

A paused fixture ending before the goal still exits 2 for tick-limit on the non-mutated baseline; compare **failureKind**, not just process success. Exit 0 means requested validation succeeded (named matrix negative controls excepted), 2 invariant violation/crash/unexpected tick-limit, 1 invalid input or harness/artifact error. Artifact numbers that are NaN/Infinity are explicitly tagged, not silently replaced with zero. Minimization removes event chunks, then bisects the time prefix while retaining the exact failure category. It is bounded delta debugging, not a proof of globally minimal numerical input.

Isolated mutation names: paused-clock, input-leak, nan-position, double-finish, auto-retention. Only temporary copied source is modified. Mutation anchors must match exactly once or fail as harness errors; compile errors do not count as detected semantic faults. Do not ship a faulty engine or change criteria to make a mutant die.

## Browser and interpretation

The development/test-only API preserves snapshot/setInput/step/auto, and adds `clock('manual')`, exact `stepTicks(n)`, and `restart()` through normal initialization. In manual mode the actual scene renders but RAF cannot advance physics; Node and browser compare the actual game state at fixed tick checkpoints. Browser parity uses 3 terrain seeds, full snapshots, 1e-9 absolute float tolerance, exact tick/phase/input/counts. Same Node/runtime replays require exact semantic digests. Replay/observation schema and engine version are recorded; matching a digest across different V8/architectures is not promised.

Parity/diagnostic tests are clearly separate from UI certification. Existing #148 PC/tablet/phone tests still use real keyboard/two-finger touch and real-time RAF to finish, pause/resume/retry and interrupt; they only read snapshots. Normal build is separately tested for absent API hooks. Images/video must be read back; nonempty files and DOM canvas presence alone are insufficient. Demo CLI uses its own bounded preview on 4180, closes only its own browser/server, and saves final frames for manual review.

See [ADR](ADR.md), [improvement ledger](IMPROVEMENTS.md), and the run evidence for measurements, independent review and remaining constraints. This is bounded executable model testing, not TLA+/formal verification. Physical iPhone/iPad/Android, Safari, battery/thermal performance and human judgments of fun/beauty are unverified unless explicitly measured.

## Retest the affected stages without hiding skipped work

For a harness/media-only correction with unchanged production source hashes, use a **new** run ID:

```sh
PW_EXECUTABLE_PATH=/usr/bin/chromium npm run ski:verify -- --level full --only build-release,release-guard,demo --run-id media-retest-001
```

`--only` accepts known, unique stage names at full level. It does not automatically satisfy dependencies: include every prerequisite (as above), and run full UI verification again if production/UI source changed. Success is `passed-selected`, never `passed`; every other stage stays `not-run` and is listed in `unverified`. The contract lock still runs. This is not a way to convert a failed full run into a pass: preserve the failed run and show source-hash correspondence and the new evidence together. For core changes, repeat core and the affected simulations. UI/physics/art changes still require their actual browser acceptance.
