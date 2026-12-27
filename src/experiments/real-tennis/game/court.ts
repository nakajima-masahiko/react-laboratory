/** コートの寸法（国際テニス連盟の規則、m）。選手側が +z、相手側が -z、ネットが z = 0 */
export const COURT = {
  halfLength: 11.885,
  halfWidth: 4.115,
  doublesHalfWidth: 5.485,
  serviceLine: 6.4,
  netCentre: 0.914,
  netPost: 1.07,
  netHalfWidth: 5.03,
} as const;

export const BALL_RADIUS = 0.0335;

/** ネットの高さ。中央がいちばん低い */
export const netHeight = (x: number): number =>
  COURT.netCentre + (COURT.netPost - COURT.netCentre) * Math.min(1, Math.abs(x) / COURT.netHalfWidth);

/** ラインに触れていればイン */
export const inSingles = (x: number, z: number): boolean =>
  Math.abs(x) <= COURT.halfWidth + BALL_RADIUS && Math.abs(z) <= COURT.halfLength + BALL_RADIUS;

/** サービスボックス。zSign = 落ちるべき側, xSign = 左右 */
export const inServiceBox = (x: number, z: number, zSign: number, xSign: number): boolean =>
  z * zSign > 0 &&
  z * zSign <= COURT.serviceLine + BALL_RADIUS &&
  x * xSign >= -BALL_RADIUS &&
  x * xSign <= COURT.halfWidth + BALL_RADIUS;
