import { create } from "zustand";
import type { TankTheme } from "./data";
export type MovementKey =
  | "forward"
  | "backward"
  | "left"
  | "right"
  | "turnLeft"
  | "turnRight";
const emptyControls: Record<MovementKey, boolean> = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  turnLeft: false,
  turnRight: false,
};
interface ControlState {
  pressed: Record<MovementKey, boolean>;
  currentTank: TankTheme | null;
  active: boolean;
  destination: TankTheme | null;
  visitSequence: number;
  reducedMotion: boolean;
  setPressed: (key: MovementKey, pressed: boolean) => void;
  setCurrentTank: (id: TankTheme | null) => void;
  setActive: (active: boolean) => void;
  reset: () => void;
  visit: (id: TankTheme) => void;
  setReducedMotion: (value: boolean) => void;
}
export const useAquariumControls = create<ControlState>((set) => ({
  pressed: { ...emptyControls },
  currentTank: "tropical",
  active: false,
  destination: "tropical",
  visitSequence: 0,
  reducedMotion: false,
  setPressed: (key, pressed) =>
    set((s) => ({ pressed: { ...s.pressed, [key]: pressed } })),
  setCurrentTank: (currentTank) => set({ currentTank }),
  setActive: (active) => set({ active, pressed: { ...emptyControls } }),
  reset: () => set({ pressed: { ...emptyControls } }),
  visit: (destination) =>
    set((s) => ({
      destination,
      visitSequence: s.visitSequence + 1,
      currentTank: destination,
      pressed: { ...emptyControls },
    })),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
}));
