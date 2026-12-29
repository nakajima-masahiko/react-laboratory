/** A six-armed star of ice, with as many arms lit as have been collected. */
export function Flake({ arms }: { arms: number }) {
  return (
    <svg viewBox="-50 -50 100 100" className="wd-flake" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i} transform={`rotate(${i * 60})`} data-lit={i < arms}>
          <path className="wd-flake-dark" d="M0 -9 L-5 -26 L0 -47 Z M0 -20 L-17 -33 L-4 -29 Z" />
          <path className="wd-flake-pale" d="M0 -9 L5 -26 L0 -47 Z M0 -20 L17 -33 L4 -29 Z" />
        </g>
      ))}
      <path className="wd-flake-heart" d="M0 -11 L9.5 -5.5 L9.5 5.5 L0 11 L-9.5 5.5 L-9.5 -5.5 Z" />
    </svg>
  );
}
