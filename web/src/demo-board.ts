import type { BoardSection } from "./board-model";

export type DemoBoard = {
  title: string;
  sections: BoardSection[];
  visibility: "BOX" | "PRIVATE";
  athleteIds: string[];
};

type DemoStorage = Pick<Storage, "getItem" | "setItem">;
const storageKey = "ctosfit.demo.board.v1";

function isBoardSection(section: unknown): section is BoardSection {
  if (!section || typeof section !== "object") return false;
  const value = section as Partial<BoardSection>;
  return typeof value.id === "string" && typeof value.name === "string" && typeof value.format === "string" &&
    typeof value.timeCapSeconds === "string" && typeof value.timeSlot === "string" &&
    (value.formatDetails == null || typeof value.formatDetails.kind === "string") &&
    Array.isArray(value.movements) && value.movements.every(movement => movement && typeof movement.id === "string" &&
      typeof movement.exerciseId === "string" && typeof movement.name === "string" &&
      (movement.variants == null || Object.values(movement.variants).every(Array.isArray)));
}

export function readDemoBoard(storage?: DemoStorage): DemoBoard | null {
  try {
    const source = storage ?? (typeof window === "undefined" ? null : window.localStorage);
    if (!source) return null;
    const raw = source.getItem(storageKey);
    if (!raw) return null;
    const board: unknown = JSON.parse(raw);
    if (!board || typeof board !== "object") return null;
    const value = board as Partial<DemoBoard>;
    if (typeof value.title !== "string" || !Array.isArray(value.sections) ||
        !value.sections.every(isBoardSection) ||
        !["BOX", "PRIVATE"].includes(value.visibility ?? "") || !Array.isArray(value.athleteIds)) return null;
    return value as DemoBoard;
  } catch {
    return null;
  }
}

export function saveDemoBoard(board: DemoBoard, storage?: DemoStorage): void {
  try {
    const destination = storage ?? (typeof window === "undefined" ? null : window.localStorage);
    if (!destination) throw new Error("Browser storage is unavailable.");
    destination.setItem(storageKey, JSON.stringify(board));
  } catch {
    throw new Error("Browser storage is unavailable. Sign in to save to your box.");
  }
}
