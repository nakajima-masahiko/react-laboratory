import type { Sky } from "./sky";
import type { CameraMode } from "./camera";
import type { Quality } from "./quality";

export type Edition = {
  cross: boolean;
  expert: boolean;
  sky: Sky;
  music: number;
  // Full course only (#150). Trial pages leave these unset.
  camera?: CameraMode;
  effects?: number;
  quality?: Quality;
};

export const initialEdition: Edition = {
  cross: true,
  expert: false,
  sky: "sunrise",
  music: 0.1,
};

export function readEdition(data: FormData): Edition {
  return {
    cross: data.get("steering") === "cross",
    expert: data.has("expert"),
    sky: data.get("sky") as Sky,
    music: Number(data.get("music")),
  };
}
