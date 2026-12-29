import type { Sky } from "./sky";
import type { CameraMode } from "./camera";
import type { Quality } from "./quality";
import type { Course } from "./courses";
import type { Form, RivalId } from "./rivals";

export type Edition = {
  cross: boolean;
  expert: boolean;
  sky: Sky;
  music: number;
  // Full course only (#150). Trial pages leave these unset.
  camera?: CameraMode;
  effects?: number;
  quality?: Quality;
  // The course to ski (#153), read once when the game is created.
  course?: Course;
  // Who skis along (#153 phase 5).
  rivals?: RivalId[];
  // A grand prix gives each of them good and bad days.
  form?: Form;
  ghost?: boolean;
  // The colour of the jacket and the skis.
  wear?: string;
  // Whether there are snow crystals to pick up.
  crystals?: boolean;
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
