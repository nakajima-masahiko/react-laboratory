# Candidate comparison contract

Compare sidecut and relaxation with identical terrain seeds, input programs and 21600-tick budgets. Fixed evaluation: seeds 1,23,42,147,2026,65537 × straight,carve,brake,avoid,jump,alternating = 36 attempts per candidate. Exploration: seeds100000..100099, seeded random input, separate input RNG. Do not tune on exploration then report it as held-out.

Record finishes, timeouts, finite/bounds/penetration violations, speed, falls, jumps, landings, path length and turning radius derived from velocity direction differences. Report braking stopping distance separately for packed/powder/ice. A timeout is not a finish. Never choose solely by fastest finish; weigh predictable radius, retained speed, recovery and maneuverability. Human enjoyment remains unverified until human play.

Acceptance: finite state; 0≤speed≤28; |x|≤65; 0≤z≤1800; y≥ground height; grounded contact tolerance1e-9; pause frozen; fixed input deterministic across30/60/120fps. Flat gravity cannot create speed. Brake reduces speed and holds rest. Jump rising edge only, landing/recovery observed. Swept obstacle query must catch crossing with endpoints outside obstacle.

# #149 additions to the locked v1 contract

All original bounds, frozen seeds, negative controls and UI completion requirements stand. With flight, test exact contact on every grounded tick, positive clearance on every airborne tick, and reconcile every liftoff against landings. Always record actual falls. Reject penetration even mid-jump. Preserve the original v1 lock, tests and fixtures.

The primary choice is a predictable, responsive linked turn. Compare the median radius during direction changes and side slip, retained speed relative to an upright straight reference, edge control, obstacle strikes, boundaries and falls. Prefer a tighter responsive arc at comparable speed and safety. Include a low-motion camera option. Compare both beginners' automatic and experts' manual edging. Braking holds to the budget as a negative control. Run exploration once the design is fixed and label subsequent reruns as regressions.
