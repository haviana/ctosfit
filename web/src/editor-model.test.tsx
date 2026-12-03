import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blocksToSections, copyBenchmark, workoutBlocks } from "./WorkoutSurfaces";
import { BlockPrescription, type WorkoutBlock } from "./workout-prescription";
import { moveItem } from "./board-model";

const block: WorkoutBlock = {
  id: "lift", title: "Strength", intent: "STRENGTH", scoreType: "LOAD",
  format: { kind: "SETS_AND_REPS", sets: 5, restSeconds: 90 },
  variantFormats: { SCALED: { kind: "SETS_AND_REPS", sets: 5, restSeconds: 120 } },
  movements: [{ exerciseId: "squat", movementName: "Back squat", variants: {
    RX: [{ kind: "REPETITIONS", value: "5" }], BEGINNER: [{ kind: "REPETITIONS", value: "3" }],
  }, variantDetails: { RX: { exerciseId: "squat", movementName: "Back squat", notes: "Controlled descent", setGroups: [
    { id: "a", sets: 2, targets: [{ kind: "REPETITIONS", value: "5" }, { kind: "PERCENTAGE_1RM", value: "60", exerciseId: "squat" }], restSeconds: 90 },
    { id: "b", sets: 2, targets: [{ kind: "REPETITIONS", value: "5" }, { kind: "PERCENTAGE_1RM", value: "70", exerciseId: "squat" }] },
    { id: "c", sets: 1, targets: [{ kind: "REPETITIONS", value: "3" }, { kind: "PERCENTAGE_1RM", value: "80", exerciseId: "squat" }] },
  ] } } }],
};

describe("structured editor", () => {
  it("round trips set groups, legacy variants, notes and explicit timing without fabricated prescriptions", () => {
    const [saved] = workoutBlocks(blocksToSections([block]));
    expect(saved.movements).toEqual(block.movements);
    expect(saved.format).toEqual(block.format);
    expect(saved.variantFormats).toEqual(block.variantFormats);
    expect(saved.scoreType).toBe("LOAD");
    expect(saved.movements[0].variants).not.toHaveProperty("RX_PLUS");
  });
  it("preserves an absent format when reopening a legacy movement block", () => {
    const [saved] = workoutBlocks(blocksToSections([{ ...block, format: null, scoreType: null }]));
    expect(saved.format).toBeNull();
    expect(saved.scoreType).toBeNull();
    expect(saved.movements).toEqual(block.movements);
  });

  it("reorders groups without altering other variants or source", () => {
    const sections = blocksToSections([block]);
    const detail = sections[0].movements[0].variantDetails!.RX;
    detail.setGroups = moveItem(detail.setGroups, 2, -1);
    expect(workoutBlocks(sections)[0].movements[0].variantDetails!.RX.setGroups.map(group => group.id)).toEqual(["a", "c", "b"]);
    expect(block.movements[0].variantDetails!.RX.setGroups.map(group => group.id)).toEqual(["a", "b", "c"]);
    expect(sections[0].movements[0].variants!.BEGINNER).toEqual(block.movements[0].variants.BEGINNER);
  });
  it("copies named benchmarks deeply with independent block/group identities", () => {
    const source = { id: "benchmark", title: "Box strength test", blocks: [block] };
    const [copy] = copyBenchmark(source);
    copy.movements[0].variantDetails!.RX.setGroups[0].targets[0].value = "9";
    expect(block.movements[0].variantDetails!.RX.setGroups[0].targets[0].value).toBe("5");
    expect(copy.id).not.toBe(block.id);
    expect(copy.benchmarkId).toBe("benchmark");
    expect(copy.movements[0].variantDetails!.RX.setGroups[0].id).not.toBe("a");
  });
  it("rejects missing format data rather than inserting default duration", () => {
    const sections = blocksToSections([block]);
    sections[0].format = "AMRAP";
    sections[0].formatDetails = { kind: "AMRAP" };
    expect(() => workoutBlocks(sections)).toThrow("Duration (seconds) is required");
  });
  it("renders percentages without computed athlete loads and explicit unscored rest", () => {
    const rendered = renderToStaticMarkup(<BlockPrescription block={block} />);
    expect(rendered).toContain("60% of this exercise");
    expect(rendered).toContain("Rest 90s after group");
    const rest: WorkoutBlock = { id: "rest", title: "Recover", intent: "ACCESSORY", format: { kind: "REST", durationSeconds: 60 }, scoreType: "NONE", movements: [] };
    const markup = renderToStaticMarkup(<BlockPrescription block={rest} />);
    expect(markup).toContain("Unscored");
    expect(markup).not.toContain("<input");
    expect(workoutBlocks(blocksToSections([rest]))[0].format).toEqual(rest.format);
  });
});
