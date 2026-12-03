export const C = {
  wall: '#f5f2ec',
  wallInner: '#f8f6f1',
  floor: '#ebe6dc',
  floorDark: '#e0d9cc',
  wood: '#c4b49a',
  woodDark: '#a89074',
  linen: '#f3efe8',
  ink: '#3f3c38',
  sage: '#8a9790',
  sageDeep: '#6d7a74',
  glass: '#d5e0e3',
  water: '#b7c9cc',
  stone: '#d9d4cb',
  metal: '#c8cbc9',
  pillow: '#faf8f4',
  rug: '#ddd6ca',
  night: '#dfe7ea',
} as const;

// Neutral studio illumination is part of the character artwork in every UI theme.
export const CONCIERGE_LIGHT = {
  neutral: '#ffffff',
  soft: '#fffaf6',
  warm: '#fff7ef',
  bounce: '#eae6e2',
} as const;

// Physical materials and light colors remain stable across the guide's UI themes.
export const HALL = {
  frame: C.woodDark,
  linen: C.linen,
  porcelain: C.pillow,
  upholstery: C.rug,
  leaf: C.sageDeep,
  runner: C.sage,
  garden: '#b1c7b5',
  daylight: '#fff4e1',
  lamp: '#ffe2b4',
  white: '#ffffff',
} as const;
