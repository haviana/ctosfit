import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BoardEditor from "./BoardEditor";
import { addLibraryMovement, type BoardSection, sampleLibrary } from "./board-model";
import { blocksToSections, workoutBlocks } from "./WorkoutSurfaces";
import { BlockPrescription } from "./workout-prescription";
import { parseRepScheme, setRepScheme, setRxLoad, setRxQuantity, setWodPattern } from "./wod-model";

const empty: BoardSection = { id: "section", name: "Workout", format: "NOTES", timeCapSeconds: "", timeSlot: "", movements: [] };
const exercise = (name: string) => {
  const found = sampleLibrary.find(item => item.name === name);
  if (!found) throw new Error(`Missing sample exercise ${name}`);
  return found;
};
const add = (section: BoardSection, name: string) => addLibraryMovement([section], section.id, exercise(name))[0];
const change = (section: BoardSection, name: string, update: (movement: BoardSection["movements"][number]) => BoardSection["movements"][number]) => ({
  ...section, movements: section.movements.map(movement => movement.name === name ? update(movement) : movement),
});

describe("coach WOD recipes", () => {
  it("saves and reopens 21-15-9 Thrusters 43/23 kg and Pull-Up", () => {
    let section = setWodPattern({ ...empty, name: "21-15-9" }, "FOR_TIME");
    section = setRepScheme(section, "21-15-9");
    section = add(add(section, "Thruster"), "Pull-Up");
    section = change(section, "Thruster", movement => setRxLoad(movement, "43", "23", "KILOGRAMS"));
    const block = workoutBlocks([section])[0];
    expect(block.format?.repScheme).toEqual([21, 15, 9]);
    expect(block.movements.map(movement => movement.movementName)).toEqual(["Thruster", "Pull-Up"]);
    expect(block.movements[0].variantDetails?.RX.setGroups.map(group => group.targets)).toEqual([
      [{ kind: "REPETITIONS", value: "21" }, { kind: "LOAD", value: "43", femaleValue: "23", unit: "KILOGRAMS" }],
      [{ kind: "REPETITIONS", value: "15" }, { kind: "LOAD", value: "43", femaleValue: "23", unit: "KILOGRAMS" }],
      [{ kind: "REPETITIONS", value: "9" }, { kind: "LOAD", value: "43", femaleValue: "23", unit: "KILOGRAMS" }],
    ]);
    expect(block.movements[1].variantDetails?.RX.setGroups.map(group => group.targets[0].value)).toEqual(["21", "15", "9"]);
    expect(workoutBlocks(blocksToSections([block]))).toEqual([block]);
    expect(renderToStaticMarkup(<BlockPrescription block={block} />)).toContain("21–15–9 · For time");
  });

  it("saves an EMOM with 3 T2B, 2 Power Clean 100/80 kg and 50 DU each minute", () => {
    let section = setWodPattern(empty, "EMOM");
    section = { ...section, formatDetails: { kind: "EMOM", intervalSeconds: 60, intervalCount: 10 } };
    section = add(add(add(section, "Toes-to-Bar"), "Power Clean"), "Double-Under");
    section = change(section, "Toes-to-Bar", movement => setRxQuantity(movement, "REPETITIONS", "3"));
    section = change(section, "Power Clean", movement => setRxLoad(setRxQuantity(movement, "REPETITIONS", "2"), "100", "80", "KILOGRAMS"));
    section = change(section, "Double-Under", movement => setRxQuantity(movement, "REPETITIONS", "50"));
    const block = workoutBlocks([section])[0];
    expect(block.format).toEqual({ kind: "EMOM", intervalSeconds: 60, intervalCount: 10 });
    expect(block.movements.map(movement => movement.variants.RX[0].value)).toEqual(["3", "2", "50"]);
    expect(block.movements[1].variants.RX[1]).toEqual({ kind: "LOAD", value: "100", femaleValue: "80", unit: "KILOGRAMS" });
    expect(workoutBlocks(blocksToSections([block]))).toEqual([block]);
  });

  it("saves and reopens Find 1RM Back Squat as a load-scored one-rep effort", () => {
    const section = add(setWodPattern({ ...empty, name: "Find 1RM Back Squat" }, "FIND_1RM"), "Back Squat");
    const block = workoutBlocks([section])[0];
    expect(block.format).toEqual({ kind: "FIND_1RM" });
    expect(block.scoreType).toBe("LOAD");
    expect(block.movements[0].variants.RX).toEqual([{ kind: "REPETITIONS", value: "1" }]);
    expect(blocksToSections([block])[0].format).toBe("FIND_1RM");
    expect(renderToStaticMarkup(<BlockPrescription block={block} />)).toContain("Find 1RM");
  });

  it("saves an AMRAP with 100 DU, 10 Bar MU, 100m HSW and 60s rest between rounds", () => {
    let section = setWodPattern(empty, "AMRAP");
    section = { ...section, formatDetails: { kind: "AMRAP", durationSeconds: 720, restBetweenRoundsSeconds: 60 } };
    section = add(add(add(section, "Double-Under"), "Bar Muscle-Up"), "Handstand Walk");
    section = change(section, "Double-Under", movement => setRxQuantity(movement, "REPETITIONS", "100"));
    section = change(section, "Bar Muscle-Up", movement => setRxQuantity(movement, "REPETITIONS", "10"));
    section = change(section, "Handstand Walk", movement => setRxQuantity(movement, "DISTANCE", "100", "METERS"));
    const block = workoutBlocks([section])[0];
    expect(block.format).toEqual({ kind: "AMRAP", durationSeconds: 720, restBetweenRoundsSeconds: 60 });
    expect(block.movements[2].variants.RX).toEqual([{ kind: "DISTANCE", value: "100", unit: "METERS" }]);
    expect(workoutBlocks(blocksToSections([block]))).toEqual([block]);
    expect(renderToStaticMarkup(<BlockPrescription block={block} />)).toContain("rest 60s between rounds");
  });

  it("requires missing timing, valid ladders and valid fixed loads", () => {
    expect(() => parseRepScheme("21--15-9")).toThrow("rep ladder");
    expect(() => workoutBlocks([add(setWodPattern(empty, "AMRAP"), "Double-Under")])).toThrow("Duration (seconds) is required");
    let section = setWodPattern(empty, "EMOM");
    section = add(section, "Power Clean");
    expect(() => workoutBlocks([section])).toThrow("Intervals is required");
    section = { ...section, formatDetails: { kind: "EMOM", intervalSeconds: 60, intervalCount: 10 } };
    section = change(section, "Power Clean", movement => setRxLoad(setRxQuantity(movement, "REPETITIONS", "2"), "", "80", "KILOGRAMS"));
    expect(() => workoutBlocks([section])).toThrow("valid load");
  });

  it("keeps later advanced RX groups when editing the quick amount", () => {
    const movement = add(setWodPattern(empty, "AMRAP"), "Thruster").movements[0];
    const first = setRxQuantity(movement, "REPETITIONS", "10");
    const detail = first.variantDetails!.RX;
    const grouped = { ...first, variantDetails: { ...first.variantDetails, RX: { ...detail, setGroups: [...detail.setGroups, { id: "second", sets: 2, targets: [{ kind: "REPETITIONS", value: "5" }], restSeconds: 30 }] } } };
    const updated = setRxQuantity(grouped, "REPETITIONS", "12");
    expect(updated.variantDetails?.RX.setGroups[0].targets[0].value).toBe("12");
    expect(updated.variantDetails?.RX.setGroups[1]).toEqual({ id: "second", sets: 2, targets: [{ kind: "REPETITIONS", value: "5" }], restSeconds: 30 });
  });

  it("does not reinterpret an old unformatted one-rep strength block as Find 1RM", () => {
    const oneRm = workoutBlocks([add(setWodPattern(empty, "FIND_1RM"), "Back Squat")])[0];
    const oldBlock = { ...oneRm, format: null };
    expect(blocksToSections([oldBlock])[0].format).toBe("NOTES");
    expect(renderToStaticMarkup(<BlockPrescription block={oldBlock} />)).not.toContain("Find 1RM");
  });

  it("shows section pattern and WOD inputs before advanced prescriptions", () => {
    const section = setRepScheme(setWodPattern(empty, "FOR_TIME"), "21-15-9");
    const html = renderToStaticMarkup(<BoardEditor library={sampleLibrary} sections={[add(section, "Thruster")]} onChange={() => undefined} title="Monday" onTitle={() => undefined} visibility="BOX" onVisibility={() => undefined} assignedAthleteIds={[]} onAssigned={() => undefined} />);
    expect(html).toContain("Workout pattern");
    expect(html).toContain("Rep ladder (optional)");
    expect(html).toContain("21–15–9 · For time");
    expect(html.indexOf("WOD PREVIEW")).toBeLessThan(html.indexOf("Advanced prescriptions and variants"));
  });
});
