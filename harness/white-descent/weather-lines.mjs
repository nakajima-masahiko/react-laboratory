// Every line on every course in one weather (#153): a file for each, so that
// they run side by side.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { conditions } = core;
const LATE = 120 * 400;
export const everyLine = (w) =>
  test(`${w}: every line finishes on every course; the fast line wins, straight loses (#153)`, () => {
    for (const c of core.courses)
      for (const seed of [147, 23, 339056]) {
        const k = conditions(c, w);
        const by = Object.fromEntries(
          Object.keys(lines).map((name) => [name, ride(k, seed, name, {}, ["crash", "random"].includes(name) && c === core.secretValley ? LATE : undefined)]),
        );
        const at = `${c.id} ${w} ${seed}`;
        for (const r of Object.values(by)) {
          // Beside a drop, whoever keeps steering over the edge is set back
          // before it every time: these two lines aim at it on purpose.
          // (AVALANCHE RUN has a single drop: past it one must come down.)
          // (In SECRET VALLEY whoever falls again and again is put on the way
          // round: into every tree after that one still gets down, late.)
          const looping = c === core.avalancheRun ? [] : c === core.secretValley ? ["boundary"] : ["boundary", "crash"];
          if (c.narrows && looping.includes(r.line)) assert.ok(r.drops > 5, `${at} ${r.line}`);
          else assert.ok(r.finished, `${at} ${r.line}`);
        }
        for (const name of ["safe", "fast"])
          assert.equal(by[name].falls + by[name].strikes + by[name].missed, 0, `${at} ${name}`);
        assert.ok(by.fast.score < by.safe.score, at);
        for (const name of ["straight", "tuck", "boundary", "random"])
          assert.ok(by.safe.score < by[name].score, `${at} ${name}`);
        // The fast line earns gold, the safe line a medal.
        assert.ok(by.fast.score <= k.medals[0][1], `${at} gold ${by.fast.score}`);
        assert.ok(by.safe.score <= k.medals.at(-1)[1], `${at} bronze ${by.safe.score}`);
      }
  });
