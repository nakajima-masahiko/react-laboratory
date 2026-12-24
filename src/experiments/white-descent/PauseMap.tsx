import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { mountOverview, type OverviewView } from "./overview-scene";
import { placePins } from "./overview-pins";
import { courseMarks } from "./ride-map";
import { CourseOverview, OverviewKey, type OverviewProps } from "./RideMap";
import { rivals } from "./rivals";
import "./overview.css";

type Props = OverviewProps & {
  solid: boolean;
  onSolid: (solid: boolean) => void;
};
/** The pause card's map: the 3D model of the course, or the flat one. */
export function PauseMap({ solid, onSolid, ...map }: Props) {
  // No WebGL to spare: the flat map says the same.
  const [failed, setFailed] = useState(false);
  if (failed) return <CourseOverview {...map} />;
  return (
    <div className="wd-pausemap">
      {solid ? <SolidMap {...map} onFail={() => setFailed(true)} /> : <CourseOverview {...map} />}
      <button className="wd-map-switch" onClick={() => onSolid(!solid)}>
        {solid ? "平面で見る" : "3Dで見る"}
      </button>
    </div>
  );
}

// The size of the button over the map (px), kept clear of pins.
const SWITCH = { w: 88, h: 44 };

const Skier = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="14.6" cy="4.6" r="2.6" />
    <path d="M12.6 8L8.4 12.6L13 15.4L10.6 19.4M12 9.4L17.6 12.4M3.4 17.2L19.6 22.2" />
  </svg>
);

function SolidMap({ onFail, ...map }: OverviewProps & { onFail: () => void }) {
  const { race, course, field, gates, sights, found } = map;
  const marks = useMemo(() => courseMarks(race, course), [race, course]);
  // Nobody moves while the run is paused: the places are read once.
  const [skiers] = useState(() => [
    { id: "you", name: "あなた", x: race.x, z: race.z, colour: undefined as string | undefined },
    ...(field?.figures() ?? []).map(({ id, figure }) => ({
      id: id as string,
      name: id === "ghost" ? "ゴースト" : rivals[id].name,
      x: figure.x,
      z: figure.z,
      colour: id === "ghost" ? undefined : rivals[id].colour,
    })),
  ]);
  const host = useRef<HTMLDivElement>(null),
    layer = useRef<HTMLDivElement>(null),
    stems = useRef<SVGSVGElement>(null),
    scene = useRef<ReturnType<typeof mountOverview> | null>(null),
    drag = useRef<{ id: number; x: number } | null>(null),
    fail = useRef(onFail);
  useEffect(() => {
    fail.current = onFail;
  });
  useEffect(() => {
    const pins = [...layer.current!.querySelectorAll<HTMLElement>(".wd-pin")];
    const places = [...layer.current!.querySelectorAll<HTMLElement>(".wd-pin-sight")];
    const lines = [...stems.current!.querySelectorAll("path")],
      dots = [...stems.current!.querySelectorAll("circle")].reverse();
    const draw = ({ spot, width, height }: OverviewView) => {
      const spots = skiers.map((s, i) => ({
        id: s.id,
        ...spot(s),
        w: pins[i].offsetWidth,
        h: pins[i].offsetHeight,
      }));
      // The switch lies over the upper right corner.
      const corner = { left: width - SWITCH.w, top: 0, ...SWITCH };
      placePins(spots, width, height, [corner]).forEach(({ left, top }, i) => {
        const { x, y, w, h } = spots[i];
        pins[i].style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
        lines[i].setAttribute(
          "d",
          `M${x.toFixed(1)} ${y.toFixed(1)}L${(left + w / 2).toFixed(1)} ${(top + h / 2).toFixed(1)}`,
        );
        dots[i].setAttribute("cx", x.toFixed(1));
        dots[i].setAttribute("cy", y.toFixed(1));
      });
      places.forEach((el, i) => {
        const { x, y } = spot(marks.sights[i]);
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -80%)`;
      });
    };
    try {
      scene.current = mountOverview(
        host.current!,
        { race, course, marks, gates, path: field?.recorder.path() ?? [] },
        draw,
        () => fail.current(),
      );
    } catch {
      fail.current();
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [race, course, field, marks, gates, skiers]);
  const move = (e: PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    scene.current?.turn((drag.current.x - e.clientX) * 0.009);
    drag.current.x = e.clientX;
  };
  const release = (e: PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  const keys = (e: KeyboardEvent) => {
    const way = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!way) return;
    e.preventDefault();
    scene.current?.turn(way * 0.16);
  };
  const places = skiers.map((s) => `${s.name} ${Math.round(Math.min(s.z, marks.length))} m`).join("、");
  return (
    <figure className="wd-overview wd-solid" data-testid="wd-overview">
      <div
        className="wd-solid-view"
        role="group"
        tabIndex={0}
        aria-roledescription="回転できる地図"
        aria-label={`コース全体の3D地図。スタートから、${places}。ゴールは ${marks.length} m。左右キーで回転`}
        onPointerDown={(e) => {
          if (drag.current || e.button) return;
          drag.current = { id: e.pointerId, x: e.clientX };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onKeyDown={keys}
      >
        <div ref={host} className="wd-solid-canvas" />
        <svg ref={stems} className="wd-stems" aria-hidden="true">
          {skiers.map((s) => (
            <path key={s.id} style={{ stroke: s.colour }} />
          ))}
          {/* The player's own dot is on top. */}
          {[...skiers].reverse().map((s) => (
            <circle key={s.id} data-id={s.id} r={s.id === "you" ? 5.5 : 4.5} style={{ fill: s.colour }} />
          ))}
        </svg>
        <div ref={layer} aria-hidden="true">
          {sights &&
            marks.sights.map((s) => (
              <span key={s.id} className="wd-pin-sight">
                {found.includes(s.id) ? "★" : "？"}
              </span>
            ))}
          {skiers.map((s) => (
            <span key={s.id} className="wd-pin" data-id={s.id} style={{ background: s.colour }}>
              <Skier />
              {s.name}
            </span>
          ))}
        </div>
      </div>
      <OverviewKey {...map} marks={marks}>
        <span>↔ ドラッグで回転</span>
      </OverviewKey>
    </figure>
  );
}
