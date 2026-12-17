import type { Sky } from "./sky";

export type Edition = {
  cross: boolean;
  expert: boolean;
  sky: Sky;
  music: number;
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
