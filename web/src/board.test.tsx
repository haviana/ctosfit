import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BoardEditor, { DayCards } from "./BoardEditor";
import { addLibraryMovement, applyBoardDrag, filterMovements, movementReps, sampleDay, sampleLibrary, setMovementReps, setSectionReps } from "./board-model";
import { blocksToSections, workoutBlocks } from "./WorkoutSurfaces";

describe("movement library filters", () => {
  it("filters by category and search text", () => {
    expect(filterMovements(sampleLibrary, "row", "").map(item => item.name)).toEqual(["Row"]);
    expect(filterMovements(sampleLibrary, "", "Gymnastics").map(item => item.name)).toEqual(["Pull-Up", "Toes-to-Bar", "Bar Muscle-Up", "Handstand Walk"]);
    expect(filterMovements(sampleLibrary, "squat", "Cardio")).toEqual([]);
  });
});

describe("board drag model", () => {
  it("reorders sections and moves a movement between them", () => {
    const reordered = applyBoardDrag(sampleDay, "section-metcon", "section-warm", sampleLibrary);
    expect(reordered.map(section => section.name)).toEqual(["Metcon", "Warm-up", "Weightlifting"]);
    expect(applyBoardDrag(sampleDay, "section-metcon", "move-squat", sampleLibrary).map(section => section.name)).toEqual(["Warm-up", "Metcon", "Weightlifting"]);

    const moved = applyBoardDrag(sampleDay, "move-row", "section-warm", sampleLibrary);
    expect(moved[0].movements.map(movement => movement.name)).toEqual(["Row"]);
    expect(moved[2].movements.map(movement => movement.name)).toEqual(["Burpee"]);
  });

  it("drops a library movement into a section", () => {
    const next = applyBoardDrag(sampleDay, "library:lib-pullup", "section-warm", sampleLibrary);
    expect(next[0].movements.map(movement => movement.name)).toEqual(["Pull-Up"]);
  });

  it("keeps repeated additions independently draggable", () => {
    const first = addLibraryMovement(sampleDay, "section-warm", sampleLibrary[0]);
    const next = addLibraryMovement(first, "section-warm", sampleLibrary[0]);
    expect(new Set(next[0].movements.map(item => item.id)).size).toBe(2);
    const moved = applyBoardDrag(next, next[0].movements[1].id, "section-metcon", sampleLibrary);
    expect(moved[0].movements).toHaveLength(1);
    expect(moved[2].movements.at(-1)?.exerciseId).toBe("lib-squat");
  });
});

describe("sets and reps editing", () => {
  it("applies section reps to existing and newly added movements", () => {
    const section = setSectionReps({ ...sampleDay[1], formatDetails: { kind: "SETS_AND_REPS", sets: 4 } }, "8");
    expect(section.reps).toBe("8");
    expect(movementReps(section.movements[0])).toBe("8");
    const added = addLibraryMovement([section], section.id, sampleLibrary[2])[0];
    expect(movementReps(added.movements[1])).toBe("8");
    const block = workoutBlocks([added])[0];
    expect(block.format).toEqual({ kind: "SETS_AND_REPS", sets: 4 });
    expect(block.movements[0].variants.RX).toEqual([{ kind: "REPETITIONS", value: "8" }]);
    expect(block.movements[1].variants.RX).toEqual([{ kind: "REPETITIONS", value: "8" }]);
    expect(blocksToSections([block])[0].reps).toBe("8");
  });

  it("preserves a custom RX target when reordering within a section", () => {
    const section = setSectionReps({ ...sampleDay[1] }, "8");
    const next = addLibraryMovement([section], section.id, sampleLibrary[2])[0];
    const customized = { ...next, movements: [setMovementReps(next.movements[0], "5"), next.movements[1]] };
    const reordered = applyBoardDrag([customized], customized.movements[0].id, customized.movements[1].id, sampleLibrary)[0];
    expect(movementReps(reordered.movements[1])).toBe("5");
  });

  it("does not show shared reps when a loaded movement has no RX reps", () => {
    const section = setSectionReps({ ...sampleDay[1], formatDetails: { kind: "SETS_AND_REPS", sets: 4 } }, "8");
    const block = workoutBlocks([section])[0];
    const mixed = { ...block, movements: [...block.movements, { exerciseId: "load-only", movementName: "Carry", variants: { RX: [{ kind: "LOAD", value: "20", unit: "KILOGRAMS" }] } }] };
    expect(blocksToSections([mixed])[0].reps).toBe("");
  });

  it("updates RX reps in each existing set group", () => {
    const movement = setMovementReps(sampleDay[1].movements[0], "8");
    const detail = movement.variantDetails!.RX;
    const complex = { ...movement, variantDetails: { ...movement.variantDetails, RX: { ...detail, setGroups: [...detail.setGroups, { id: "second", sets: 1, targets: [{ kind: "REPETITIONS", value: "5" }] }] } } };
    const section = setSectionReps({ ...sampleDay[1], movements: [complex] }, "6");
    expect(section.movements[0].variantDetails?.RX.setGroups.flatMap(group => group.targets).map(target => target.value)).toEqual(["6", "6"]);
  });

  it("rejects blank and fractional reps", () => {
    const section = { ...sampleDay[1], formatDetails: { kind: "SETS_AND_REPS" as const, sets: 3 } };
    expect(() => workoutBlocks([{ ...section, movements: [setMovementReps(sampleDay[1].movements[0], "")] }])).toThrow("RX reps for Back Squat");
    expect(() => workoutBlocks([{ ...section, movements: [setMovementReps(sampleDay[1].movements[0], "1.5")] }])).toThrow("RX reps for Back Squat");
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
    expect(markup).toContain("Reps for Weightlifting");
    expect(markup).not.toContain("RX reps for Back Squat");
    expect(markup).toContain("Add Pull-Up to selected section");
  });

  it("renders the daily view as section cards", () => {
    const markup = renderToStaticMarkup(<DayCards title="Monday" sections={sampleDay} visibility="PRIVATE" />);
    expect(markup).toContain("day-card");
    expect(markup).toContain("Weightlifting");
    expect(markup).toContain("Private");
  });
});
