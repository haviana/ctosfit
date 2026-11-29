import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BoardEditor, { DayCards } from "./BoardEditor";
import { applyBoardDrag, filterMovements, sampleDay, sampleLibrary } from "./board-model";

describe("movement library filters", () => {
  it("filters by category and search text", () => {
    expect(filterMovements(sampleLibrary, "row", "").map(item => item.name)).toEqual(["Row"]);
    expect(filterMovements(sampleLibrary, "", "Gymnastics").map(item => item.name)).toEqual(["Pull-Up"]);
    expect(filterMovements(sampleLibrary, "squat", "Cardio")).toEqual([]);
  });
});

describe("board drag model", () => {
  it("reorders sections and moves a movement between them", () => {
    const reordered = applyBoardDrag(sampleDay, "section-metcon", "section-warm", sampleLibrary);
    expect(reordered.map(section => section.name)).toEqual(["Metcon", "Warm-up", "Weightlifting"]);

    const moved = applyBoardDrag(sampleDay, "move-row", "section-warm", sampleLibrary);
    expect(moved[0].movements.map(movement => movement.name)).toEqual(["Row"]);
    expect(moved[2].movements.map(movement => movement.name)).toEqual(["Burpee"]);
  });

  it("drops a library movement into a section", () => {
    const next = applyBoardDrag(sampleDay, "lib-pullup", "section-warm", sampleLibrary);
    expect(next[0].movements.map(movement => movement.name)).toEqual(["Pull-Up"]);
  });
});

describe("board editor", () => {
  it("renders editable sections, the library, and private assignment", () => {
    const markup = renderToStaticMarkup(
      <BoardEditor
        library={sampleLibrary}
        sections={sampleDay}
        onChange={() => undefined}
        title="Monday"
        onTitle={() => undefined}
        visibility="PRIVATE"
        onVisibility={() => undefined}
        athletes={[{ userId: "athlete-1", label: "Ada" }]}
        assignedAthleteIds={["athlete-1"]}
        onAssigned={() => undefined}
        templates={[{ id: "standard", name: "Standard" }]}
      />,
    );
    expect(markup).toContain("Warm-up");
    expect(markup).toContain("Metcon");
    expect(markup).toContain("Movement library");
    expect(markup).toContain("Ada");
    expect(markup).toContain("Add section");
    expect(markup).toContain("Reorder Warm-up");
  });

  it("renders the daily view as section cards", () => {
    const markup = renderToStaticMarkup(<DayCards title="Monday" sections={sampleDay} visibility="PRIVATE" />);
    expect(markup).toContain("day-card");
    expect(markup).toContain("Weightlifting");
    expect(markup).toContain("Private");
  });
});
