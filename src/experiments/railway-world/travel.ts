// Integrated linear speed ramp, measured in metres.
export function travel(t: number, length: number, speed: number) {
  const ramp = 0.48,
    end = length / speed + ramp;
  if (t <= 0) return 0;
  if (t >= end) return length;
  if (t < ramp) return (speed * t * t) / (2 * ramp);
  if (t > end - ramp) return length - (speed * (end - t) ** 2) / (2 * ramp);
  return (t - ramp / 2) * speed;
}

export function roadX(i: number, time: number) {
  const dir = i % 2 ? -1 : 1;
  const walk = i === 6,
    bike = i === 5;
  const speed = walk ? 1.26 : bike ? 4.2 : 8.3;
  return (
    4000 + dir * ((((time - 280) * speed + [674, 843, 1150, 1250, 308, 860, 719][i] + 16000) % 1600) - 800)
  );
}
