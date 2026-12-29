import { courses, type Course } from "./courses";
import type { CupId } from "./cups";

// The three ways into the game (Entrance.tsx), each for a pleasure of its own:
// a tenth of a second on the open courses, the sights of the world tour, the
// surprises of the secret ones. A map, its courses and its cups belong to one.
export type GroupId = "open" | "world" | "secret";
export const groupOrder: GroupId[] = ["open", "world", "secret"];
export const groups: Record<GroupId, { name: string; joy: string; unit: string; cups: CupId[] }> = {
  open: { name: "通常コース", joy: "0.1秒を縮める、競り勝つ", unit: "コース", cups: ["open", "sky"] },
  world: { name: "世界の山めぐり", joy: "5つの国の景色を旅する", unit: "か国", cups: ["world"] },
  secret: { name: "裏コース", joy: "次に何が出るかわからない", unit: "コース", cups: ["secret"] },
};
export const groupOf = (c: Pick<Course, "secret" | "world">): GroupId => (c.secret ? "secret" : c.world ? "world" : "open");
export const coursesOf = (id: GroupId) => courses.filter((c) => groupOf(c) === id);
