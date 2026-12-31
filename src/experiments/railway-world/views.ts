// 6 remains the benchmark boarding shot. Camera coordinates are metres.
export const vistas = [
  { name: '高台から', eye: [4222, 106, -591], aim: [3950, 18, 0], fov: 15 },
  { name: '駅前から', eye: [4000, 46, -40], aim: [4120, 32, -650], fov: 15 },
  { name: '港から', eye: [3982, 18, 184], aim: [3930, 10, -40], fov: 28 },
  { name: '校庭', eye: [4237, 70, -590], aim: [4110, 43, -710], fov: 46 },
  { name: '潮見坂石段', eye: [4171.6, 31.4, -491], aim: [4151, 34, -532], fov: 49 },
  { name: '魚市場', eye: [3604, 17, -142], aim: [3578, 11, -196], fov: 39 },
  { name: '食堂街', eye: [4383, 13, -165], aim: [4421, 9, -190], fov: 46 },
];
export const siteView: Record<string, number> = { school: 7, port: 9, market: 12, shops: 13 };
