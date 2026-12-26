import { memo, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { Course } from "./courses";
import type { Descent } from "./engine";
import type { Field } from "./field";
import { rivals } from "./rivals";
import { deerAt } from "./traps";
import { eagleAt, owlAt, rollerAt } from "./comers";
import { pairAt } from "./lake-life";
import { dashAt } from "./dash";
import { ballAt, DOWN } from "./monkeys";
import {
  MAP_AHEAD,
  MAP_BEHIND,
  courseMarks,
  gateState,
  MARGIN,
  type GateState,
  type Marks,
} from "./ride-map";

type Props = {
  race: Descent;
  course: Course;
  field: Field | null;
  // Race: the gates. gate and missed change as the run passes them.
  gates: boolean;
  gate: number;
  // Free Ride: the places, "？" until found.
  sights: boolean;
  found: readonly string[];
};
const dot = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
// A round head with two ears.
const bearMark = (x: number, y: number, r: number) =>
  dot(x, y, r) + dot(x - r * 0.8, y - r * 0.8, r * 0.42) + dot(x + r * 0.8, y - r * 0.8, r * 0.42);

// A bear on its side, asleep: long, with its head at one end.
const nap = (x: number, y: number, r: number) =>
  `M${x - 1.5 * r} ${y}a${1.5 * r} ${r * 0.8} 0 1 0 ${3 * r} 0a${1.5 * r} ${r * 0.8} 0 1 0 ${-3 * r} 0` + bearMark(x - 1.9 * r, y, r * 0.7);
// A mother and two cubs, as they stand on the page.
const kinMark = (at: readonly { x: number; y: number }[], r: number) =>
  at.map((k, i) => bearMark(k.x, k.y, i ? r * 0.55 : r)).join("");
// And where they do not move: side by side.
const familyMark = (x: number, y: number, r: number) =>
  kinMark([{ x, y }, { x: x - r * 1.9, y: y + r * 0.5 }, { x: x + r * 1.9, y: y + r * 0.5 }], r);

// Two foxes, paw in paw.
const pairMark = (x: number, y: number, r: number) => bearMark(x - r * 1.1, y, r * 0.8) + bearMark(x + r * 1.1, y, r * 0.8);

// A round head with an ear on each side.
const monkeyMark = (x: number, y: number, r: number) => dot(x, y, r) + dot(x - r, y, r * 0.42) + dot(x + r, y, r * 0.42);

// A narrow head under two antlers.
const deerMark = "M-2.4 0L2.4 0L1.4 7L-1.4 7ZM-1.6 0L-6 -3L-5.4 -8L-3.6 -4L0 -1L3.6 -4L5.4 -8L6 -3L1.6 0Z";

// A bird from above, its head down the map: toward the skier.
const eagleMark = "M0 6L-2 2L-9 3L-11 -1L-3 -3L-3 -7L3 -7L3 -3L11 -1L9 3L2 2Z";

// What stands still on the small map: metres, x to the right, downhill up.
const Ground = memo(function Ground({ marks }: { marks: Marks }) {
  const { half, length, rocks, trees, cracks, pits, bears, monkeys, snowmen, bridges, furrows, slides, kickers, floor, drops, sleepers, shakers, road, roadHalf, cubs } = marks;
  return (
    <>
      <rect className="wd-rm-snow" x={-half} y={-length} width={2 * half} height={length + 60} />
      {floor.length > 0 && (
        <polyline className="wd-rm-floor" points={floor.map((p) => `${p.x},${-p.z}`).join(" ")} />
      )}
      {road.length > 0 && (
        <polyline className="wd-rm-floor" style={{ strokeWidth: 2 * roadHalf }} points={road.map((p) => `${p.x},${-p.z}`).join(" ")} />
      )}
      {drops.map((d, i) => (
        <polygon key={i} className="wd-rm-drop" points={d.map((p) => `${p.x},${-p.z}`).join(" ")} />
      ))}
      {slides.map((s, i) => (
        <polygon key={i} className="wd-rm-slide" points={s.map((p) => `${p.x},${-p.z}`).join(" ")} />
      ))}
      {furrows.map((f, i) => (
        <path key={i} className="wd-rm-furrow" strokeWidth={f.r} d={`M${f.from.x} ${-f.from.z}L${f.to.x} ${-f.to.z}`} />
      ))}
      {bridges.map((b) => (
        <rect key={b.start} className="wd-rm-bridge" x={b.x - b.half} y={-b.end} width={2 * b.half} height={b.end - b.start} />
      ))}
      <path className="wd-rm-snowman" d={snowmen.map((s) => dot(s.x, -s.z, Math.max(1.3, s.r * 1.6))).join("")} />
      <path className="wd-rm-tree" d={trees.map((t) => dot(t.x, -t.z, 2.4)).join("")} />
      <path className="wd-rm-rock" d={rocks.map((r) => dot(r.x, -r.z, Math.max(3.2, r.r))).join("")} />
      <path className="wd-rm-pit" d={pits.map((p) => dot(p.x, -p.z, p.r)).join("")} />
      <path className="wd-rm-bear" d={bears.map((b) => bearMark(b.x, -b.z, 5)).join("")} />
      <path className="wd-rm-bear" d={sleepers.map((s) => nap(s.x, -s.z, 4)).join("") + shakers.map((s) => bearMark(s.x, -s.z, 4)).join("")} />
      <path className={cubs ? "wd-rm-bear" : "wd-rm-monkey"} d={monkeys.map((m) => (cubs ? bearMark : monkeyMark)(m.x, -m.z, 5)).join("")} />
      {cracks.map((c) => (
        <rect
          key={c.start}
          className="wd-rm-crack"
          x={c.left}
          y={-c.end}
          width={c.right - c.left}
          height={Math.max(6, c.end - c.start)}
        />
      ))}
      {kickers.map((z) => (
        <path key={z} className="wd-rm-kicker" d={`M-13 ${-z + 6}L0 ${-z - 4}L13 ${-z + 6}`} />
      ))}
      <line className="wd-rm-goal" x1={-half} x2={half} y1={-length} y2={-length} />
    </>
  );
});
function GateMark({ x, y, w, state }: { x: number; y: number; w: number; state: GateState }) {
  return (
    <g className="wd-rm-gate" data-state={state}>
      {state === "missed" ? (
        <path d={`M${x - 6} ${y - 6}l12 12m0 -12l-12 12`} />
      ) : (
        <path d={`M${x - w} ${y}h${2 * w}`} />
      )}
    </g>
  );
}

/** The course from just behind the skier to 300 m ahead. */
export function MiniMap({ race, course, field, gates, gate, sights, found }: Props) {
  const marks = useMemo(() => courseMarks(race, course), [race, course]);
  const world = useRef<SVGGElement>(null),
    me = useRef<SVGGElement>(null),
    others = useRef<SVGGElement>(null),
    herd = useRef<SVGGElement>(null),
    flock = useRef<SVGGElement>(null),
    thrown = useRef<SVGGElement>(null),
    bears = useRef<SVGGElement>(null),
    foxes = useRef<SVGGElement>(null);
  const movers = useMemo(() => (course.comers ?? []).filter((o) => o.kind === "ball" || o.kind === "eagle" || o.kind === "owl"), [course]);
  const reindeer = course.reindeer ?? [],
    monkeys = course.monkeys ?? [],
    families = course.families ?? [],
    broods = course.broods ?? [],
    dashers = course.dashers ?? [],
    pairs = course.pairs ?? [];
  const width = marks.half + MARGIN;
  // Its own clock, 30 times a second, straight into the SVG: the page does
  // not render again for it.
  useEffect(() => {
    let frame = 0,
      last = -Infinity;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 32) return;
      last = now;
      world.current?.setAttribute("transform", `translate(0 ${race.z.toFixed(1)})`);
      me.current?.setAttribute(
        "transform",
        `translate(${race.x.toFixed(1)} 0) rotate(${((race.travelHeading * 180) / Math.PI).toFixed(0)})`,
      );
      [...(herd.current?.children ?? [])].forEach((el, i) => {
        const at = deerAt(course.reindeer![i], race.z);
        el.setAttribute("transform", `translate(${at.x.toFixed(1)} ${(-at.z).toFixed(1)})`);
      });
      [...(flock.current?.children ?? [])].forEach((el, i) => {
        const o = movers[i],
          come = race.come(o),
          at = o.kind === "ball" ? rollerAt(o, come) : o.kind === "owl" ? owlAt(o, come) : eagleAt(o, come);
        // An eagle shows once it is on its way, a ball until it is gone.
        const shown = o.kind === "ball" ? !("u" in at && at.u >= 1) : come !== null;
        el.setAttribute("visibility", shown ? "visible" : "hidden");
        el.setAttribute("transform", `translate(${at.x.toFixed(1)} ${(-at.z).toFixed(1)})`);
      });
      [...(thrown.current?.children ?? [])].forEach((el, i) => {
        const t = race.thrown(course.monkeys![i]),
          at = t && ballAt(t);
        el.setAttribute("visibility", at && at.u < DOWN ? "visible" : "hidden");
        if (at) el.setAttribute("transform", `translate(${at.x.toFixed(1)} ${(-at.z).toFixed(1)})`);
      });
      [...(bears.current?.children ?? [])].forEach((el, i) => {
        const walking = course.families?.length ?? 0,
          dasher = course.dashers?.[i - walking - (course.broods?.length ?? 0)],
          kin = i < walking ? race.kin(course.families![i]) : dasher ? [dashAt(dasher, race.dashed(dasher))] : race.brood(course.broods![i - walking]).kin,
          gone = i < walking ? race.absent : race.alone;
        el.setAttribute("d", gone ? "" : kinMark(kin.map((k) => ({ x: k.x, y: -k.z })), 4));
      });
      [...(foxes.current?.children ?? [])].forEach((el, i) => {
        const p = course.pairs![i],
          at = pairAt(p, race.dance(p));
        el.setAttribute("d", race.calm ? "" : pairMark(at.x, -at.z, 4));
      });
      const list = field?.figures() ?? [];
      [...(others.current?.children ?? [])].forEach((el, i) => {
        const f = list[i]?.figure;
        if (f) el.setAttribute("transform", `translate(${f.x.toFixed(1)} ${(-f.z).toFixed(1)})`);
      });
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [race, course, field, movers]);
  return (
    <svg
      className="wd-minimap"
      data-testid="wd-minimap"
      viewBox={`${-width} ${-MAP_AHEAD} ${2 * width} ${MAP_AHEAD + MAP_BEHIND}`}
      // Phones give it a fixed shape beside the figures: the skier's end stays.
      preserveAspectRatio="xMidYMax slice"
      role="img"
      aria-label="この先の地図"
    >
      <g ref={world} transform={`translate(0 ${race.z.toFixed(1)})`}>
        <Ground marks={marks} />
        {gates &&
          marks.gates.map((g, i) => (
            <GateMark key={g.z} x={g.x} y={-g.z} w={g.half} state={gateState(i, gate, race.missed)} />
          ))}
        {sights &&
          marks.sights.map((s) => (
            <text key={s.id} className="wd-rm-sight" x={s.x - Math.sign(s.x) * 12} y={-s.z + 9} data-found={found.includes(s.id)}>
              {found.includes(s.id) ? "★" : "？"}
            </text>
          ))}
        {reindeer.length > 0 && (
          <g ref={herd}>
            {reindeer.map((d, i) => (
              <path key={i} className="wd-rm-bear" d={deerMark} transform={`translate(${d.x} ${-deerAt(d, race.z).z})`} />
            ))}
          </g>
        )}
        {movers.length > 0 && (
          <g ref={flock}>
            {movers.map((o, i) =>
              o.kind === "ball" ? (
                <circle key={i} className="wd-rm-snowman" r={Math.max(4, o.r * 1.5)} visibility="hidden" />
              ) : (
                <path key={i} className="wd-rm-bear" d={eagleMark} visibility="hidden" />
              ),
            )}
          </g>
        )}
        {families.length + broods.length + dashers.length > 0 && (
          <g ref={bears}>
            {[...families, ...broods, ...dashers.map((d) => d.way)].map((f, i) => (
              <path key={i} className="wd-rm-bear" d={familyMark(f.x, -f.z, 4)} />
            ))}
          </g>
        )}
        {pairs.length > 0 && (
          <g ref={foxes}>
            {pairs.map((p, i) => (
              <path key={i} className="wd-rm-bear" d={pairMark(p.x, -p.z, 4)} />
            ))}
          </g>
        )}
        {monkeys.length > 0 && (
          <g ref={thrown}>
            {monkeys.map((_, i) => (
              <circle key={i} className="wd-rm-snowman" r={4} visibility="hidden" />
            ))}
          </g>
        )}
        <g ref={others}>{field && <Others field={field} r={7} />}</g>
      </g>
      <g ref={me} className="wd-rm-me">
        <path d="M0 -18L12 12L0 5L-12 12Z" />
      </g>
    </svg>
  );
}
function Others({ field, r }: { field: Field; r: number }) {
  return field.figures().map(({ id }) => (
    <circle
      key={id}
      className="wd-rm-other"
      data-id={id}
      r={r}
      style={id === "ghost" ? undefined : { fill: rivals[id].colour }}
    />
  ));
}

// The pause card's map: the whole course lying down, start on the left. It
// is drawn wider than it is, or left and right could not be told apart.
const LONG = 1000,
  TALL = 230;
export type OverviewProps = Omit<Props, "gate">;
export function CourseOverview(props: OverviewProps) {
  const { race, course, field, gates, sights, found } = props;
  const marks = useMemo(() => courseMarks(race, course), [race, course]);
  const across = (TALL / 2 - 8) / (marks.half + MARGIN);
  const X = (z: number) => 24 + (Math.min(z, marks.length + 10) / marks.length) * (LONG - 60);
  // Skiing to the right, the skier's right hand is down the page.
  const Y = (x: number) => TALL / 2 + x * across;
  const states = marks.gates.map((_, i) => gateState(i, race.gate, race.missed));
  const edge = marks.half * across;
  return (
    <figure className="wd-overview" data-testid="wd-overview">
      <svg
        viewBox={`0 0 ${LONG} ${TALL}`}
        role="img"
        aria-label={`コース全体の地図。ゴールまで ${Math.ceil(Math.max(0, marks.length - race.z))} m`}
      >
        <rect className="wd-rm-snow" x={X(0)} y={TALL / 2 - edge} width={X(marks.length) - X(0)} height={2 * edge} />
        {marks.floor.length > 0 && (
          <polyline
            className="wd-rm-floor"
            style={{ strokeWidth: 34 * across }}
            points={marks.floor.map((p) => `${X(p.z)},${Y(p.x)}`).join(" ")}
          />
        )}
        {marks.road.length > 0 && (
          <polyline
            className="wd-rm-floor"
            style={{ strokeWidth: 2 * marks.roadHalf * across }}
            points={marks.road.map((p) => `${X(p.z)},${Y(p.x)}`).join(" ")}
          />
        )}
        {marks.drops.map((d, i) => (
          <polygon key={i} className="wd-rm-drop" points={d.map((p) => `${X(p.z)},${Y(p.x)}`).join(" ")} />
        ))}
        <rect className="wd-rm-done" x={X(0)} y={TALL / 2 - edge} width={X(race.z) - X(0)} height={2 * edge} />
        {marks.cracks.map((c) => (
          <rect key={c.start} className="wd-rm-crack" x={X(c.start)} y={Y(c.left)} width={9} height={(c.right - c.left) * across} />
        ))}
        {marks.slides.map((s, i) => (
          <polygon key={i} className="wd-rm-slide" points={s.map((p) => `${X(p.z)},${Y(p.x)}`).join(" ")} />
        ))}
        {marks.furrows.map((f, i) => (
          <g key={i}>
            <path className="wd-rm-furrow" strokeWidth={f.r * across} d={`M${X(f.from.z)} ${Y(f.from.x)}L${X(f.to.z)} ${Y(f.to.x)}`} />
            <circle className="wd-rm-snowman" cx={X(f.from.z)} cy={Y(f.from.x)} r={3 + f.r} />
          </g>
        ))}
        {marks.bridges.map((b) => (
          <rect key={b.start} className="wd-rm-bridge" x={X(b.start)} y={Y(b.x - b.half)} width={X(b.end) - X(b.start)} height={2 * b.half * across} />
        ))}
        <path className="wd-rm-snowman" d={marks.snowmen.map((s) => dot(X(s.z), Y(s.x), Math.max(1.6, s.r * across))).join("")} />
        <path className="wd-rm-pit" d={marks.pits.map((p) => dot(X(p.z), Y(p.x), p.r * across)).join("")} />
        <path className="wd-rm-bear" d={marks.bears.map((b) => bearMark(X(b.z), Y(b.x), 7)).join("")} />
        <path className="wd-rm-bear" d={marks.dashers.map((d) => bearMark(X(d.z), Y(d.x), 6)).join("")} />
        <path className="wd-rm-bear" d={marks.families.map((f) => familyMark(X(f.z), Y(f.x), 6)).join("")} />
        <path className="wd-rm-bear" d={marks.sleepers.map((s) => nap(X(s.z), Y(s.x), 6)).join("") + marks.shakers.map((s) => bearMark(X(s.z), Y(s.x), 6)).join("")} />
        <path className={marks.cubs ? "wd-rm-bear" : "wd-rm-monkey"} d={marks.monkeys.map((m) => (marks.cubs ? bearMark : monkeyMark)(X(m.z), Y(m.x), 7)).join("")} />
        <path className="wd-rm-bear" d={marks.pairs.map((f) => pairMark(X(f.z), Y(f.x), 7)).join("")} />
        {marks.kickers.map((z) => (
          <path key={z} className="wd-rm-kicker" d={`M${X(z) - 10} ${Y(-13)}L${X(z)} ${Y(0)}L${X(z) - 10} ${Y(13)}`} />
        ))}
        <line className="wd-rm-goal" x1={X(marks.length)} x2={X(marks.length)} y1={TALL / 2 - edge} y2={TALL / 2 + edge} />
        {gates &&
          marks.gates.map((g, i) => {
            const x = X(g.z),
              y = Y(g.x),
              w = Math.max(15, g.half * across);
            return (
              <g key={g.z} className="wd-rm-gate" data-state={states[i]}>
                <path d={states[i] === "missed" ? `M${x - 11} ${y - 11}l22 22m0 -22l-22 22` : `M${x} ${y - w}v${2 * w}`} />
              </g>
            );
          })}
        {sights &&
          marks.sights.map((s) => (
            <text key={s.id} className="wd-rm-sight" x={X(s.z)} y={Y(s.x - Math.sign(s.x) * 14) + 14} data-found={found.includes(s.id)}>
              {found.includes(s.id) ? "★" : "？"}
            </text>
          ))}
        {field?.figures().map(({ id, figure }) => (
          <circle
            key={id}
            className="wd-rm-other"
            data-id={id}
            r={11}
            cx={X(figure.z)}
            cy={Y(figure.x)}
            style={id === "ghost" ? undefined : { fill: rivals[id].colour }}
          />
        ))}
        <path className="wd-rm-me" d="M20 0L-14 -14L-7 0L-14 14Z" transform={`translate(${X(race.z)} ${Y(race.x)})`} />
      </svg>
      <OverviewKey {...props} marks={marks}>
        <span className="wd-key-me">▶ 現在地</span>
      </OverviewKey>
    </figure>
  );
}
/** The line under both maps of the pause card: what the marks mean. */
export function OverviewKey({
  race,
  marks,
  gates,
  sights,
  children,
}: Pick<Props, "race" | "gates" | "sights"> & { marks: Marks; children: ReactNode }) {
  const states = marks.gates.map((_, i) => gateState(i, race.gate, race.missed));
  const count = (s: GateState) => states.filter((v) => v === s).length;
  return (
    <figcaption>
      {children}
      {gates && (
        <>
          <span className="wd-key-passed">┃ 通過 {count("passed")}</span>
          <span className="wd-key-missed">✕ 不通過 {count("missed")}</span>
          <span>残り {count("next") + count("later")}</span>
        </>
      )}
      {sights && <span>？ 未発見 · ★ 発見済み</span>}
    </figcaption>
  );
}
