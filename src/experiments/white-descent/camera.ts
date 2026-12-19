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
