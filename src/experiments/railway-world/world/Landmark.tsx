// Small original guidebook vignettes, independent of the terrain's orientation.
export function Landmark({ id }: { id: number }) {
  return (
    <svg
      className="city-art"
      aria-hidden="true"
      viewBox="0 0 100 68"
      stroke="var(--map-ink)"
      fill="var(--paper)"
      strokeWidth="1.6"
      strokeLinejoin="round"
    >
      <ellipse cx="50" cy="59" rx="46" ry="6" fill="var(--shadow)" stroke="none" />
      {id === 0 && (
        <>
          <path d="M20 58V20H40V6H62V32H81V58Z" />
          <path fill="var(--glass)" d="M62 32L72 26V57H62ZM40 6L32 13V20H40ZM10 58V27L20 20V58Z" />
          {[12, 20, 28, 36, 44, 52].map((y) => (
            <path key={y} d={'M45 ' + y + 'h12' + (y > 22 ? 'm-32 0h10' : '')} />
          ))}
          <path d="M52 6V0M77 37V53" />
        </>
      )}
      {id === 1 && (
        <>
          <path fill="var(--glass)" d="M12 57V26L49 11L88 26V57Z" />
          <path d="M17 57V25L49 13L82 25V57H64V39A15 15 0 0 0 34 39V57Z" />
          <path fill="var(--tile)" d="M9 33H35V40H6ZM64 33H90L94 40H64Z" />
          <path d="M25 44V57M75 44V57M49 15V25M39 31H59M39 47H59M30 24L38 30M68 24L60 30" />
        </>
      )}
      {id === 2 && (
        <>
          <path d="M10 57V26H90V57ZM39 57V17L50 9L61 17V57Z" />
          <path fill="var(--tile)" d="M5 27L13 19H39V27ZM61 19H86L95 27H61ZM36 18L50 5L64 18L50 11Z" />
          <circle cx="50" cy="25" r="7" />
          <path d="M50 20V25L54 27M45 57V42H55V57" />
          {[15, 24, 32, 65, 74, 83].map((x) => (
            <path key={x} d={'M' + x + ' 32v7m0 5v7'} strokeWidth="4" />
          ))}
        </>
      )}
      {id === 3 && (
        <>
          <path d="M7 55V27L25 18H92V54Z" />
          <path fill="var(--tile)" d="M7 27H78L92 18H25ZM7 30H78V36H7Z" />
          <path fill="var(--glass)" d="M78 27L92 18V46L78 55ZM12 41H73V54H12Z" />
          <path d="M23 40V55M35 40V55M47 40V55M59 40V55M61 21V6H79V21Z" />
          <path d="M66 17V10L70 14L74 10V17" />
        </>
      )}
      {id === 4 && (
        <>
          {[0, 1].map((n) => (
            <g key={n} transform={'translate(' + (n ? 12 : 42) + ' ' + (n ? 26 : 9) + ')'}>
              <path d="M0 32V0H44V32Z" />
              <path fill="var(--glass)" d="M44 0L53 6V32H44Z" />
              {[7, 15, 23].map((y) => (
                <path key={y} strokeWidth="3" strokeDasharray="6 3" d={'M3 ' + y + 'h39'} />
              ))}
            </g>
          ))}
        </>
      )}
      {id === 5 && (
        <>
          <path fill="var(--glass)" d="M12 55V35A38 28 0 0 1 88 35V55Z" />
          <path d="M9 56V38H91V56ZM38 56V43H62V56M50 43V56" />
          <path d="M28 24Q40 11 60 22L70 16V31L60 26Q41 36 28 24Z" />
          <circle cx="37" cy="23" r="1.5" />
        </>
      )}
      {[9, 88].map((x) => (
        <g key={x}>
          <path d={'M' + x + ' 60v-15'} />
          <ellipse cx={x} cy="46" rx="6" ry="10" fill="var(--leaf)" />
        </g>
      ))}
    </svg>
  );
}
