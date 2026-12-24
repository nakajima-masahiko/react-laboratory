// Full-course camera views (#150). Trial pages keep the chase view their
// blind-trial records were taken with.
export type CameraMode = "chase" | "action" | "first" | "drone";
export const cameraModes: Record<CameraMode, string> = {
  chase: "追従",
  action: "アクション",
  first: "一人称",
  drone: "ドローン",
};
export const cameraOrder = Object.keys(cameraModes) as CameraMode[];
// Views for watching a saved run only (#154): riding along beside the skier,
// or anywhere round them.
export type ReplayView = CameraMode | "left" | "right" | "free";
export const replayViews: Record<ReplayView, string> = {
  ...cameraModes,
  left: "横（左から）",
  right: "横（右から）",
  free: "自由（回す）",
};
export const replayOrder = Object.keys(replayViews) as ReplayView[];
