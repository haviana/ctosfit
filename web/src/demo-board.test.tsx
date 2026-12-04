import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readDemoBoard, saveDemoBoard } from "./demo-board";
import type { BoardSection } from "./board-model";
import { TodaySurface } from "./WorkoutSurfaces";

const section: BoardSection = { id: "local-section", name: "AMRAP", format: "AMRAP", timeCapSeconds: "", timeSlot: "", movements: [] };

describe("signed-out coach board", () => {
  it("keeps edited sections and title across a board reload", () => {
    const items = new Map<string, string>();
    const storage = { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => { items.set(key, value); } };
    const board = { title: "Friday WOD", sections: [section], visibility: "BOX" as const, athleteIds: [] };
    saveDemoBoard(board, storage);
    expect(readDemoBoard(storage)).toEqual(board);
    const restored = readDemoBoard(storage)!;
    expect(renderToStaticMarkup(<TodaySurface title={restored.title} sections={restored.sections} />)).toContain("Friday WOD");
    expect(renderToStaticMarkup(<TodaySurface title={restored.title} sections={restored.sections} />)).toContain("AMRAP");
  });

  it("ignores invalid browser data and reports failed saves", () => {
    const storage = { getItem: () => "{broken", setItem: () => { throw new Error("quota"); } };
    expect(readDemoBoard(storage)).toBeNull();
    expect(readDemoBoard({ getItem: () => JSON.stringify({ title: "WOD", sections: [{ id: "bad", name: "Missing format", timeCapSeconds: "", timeSlot: "", movements: [] }], visibility: "BOX", athleteIds: [] }), setItem: () => undefined })).toBeNull();
    expect(() => saveDemoBoard({ title: "WOD", sections: [section], visibility: "BOX", athleteIds: [] }, storage))
      .toThrow("Browser storage is unavailable");
  });
});
