import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  BlockPrescription, readResultMetricId, readWorkoutFormat, ResultMovementField, WorkoutFormatFields,
  type WorkoutBlock, type WorkoutFormat,
} from "./workout-prescription";

const cases: { format: WorkoutFormat; label: string; details: string[] }[] = [
  { format: { kind: "FOR_TIME", timeCapSeconds: 600 }, label: "For Time", details: ["Time cap (seconds): 600"] },
  { format: { kind: "AMRAP", durationSeconds: 720 }, label: "AMRAP", details: ["Duration (seconds): 720"] },
  { format: { kind: "EMOM", intervalSeconds: 60, intervalCount: 10 }, label: "EMOM", details: ["Interval length (seconds): 60", "Intervals: 10"] },
  { format: { kind: "TABATA", rounds: 8, workSeconds: 20, restSeconds: 10 }, label: "Tabata", details: ["Rounds: 8", "Work (seconds): 20", "Rest (seconds): 10"] },
  { format: { kind: "INTERVALS", rounds: 5, workSeconds: 180, restSeconds: 60 }, label: "Intervals", details: ["Rounds: 5", "Work (seconds): 180", "Rest (seconds): 60"] },
  { format: { kind: "ROUNDS_AND_REPS", rounds: 5 }, label: "Rounds and Reps", details: ["Rounds: 5"] },
  { format: { kind: "SETS_AND_REPS", sets: 5, restSeconds: 120 }, label: "Sets and Reps", details: ["Sets: 5", "Rest (seconds): 120"] },
  { format: { kind: "CHIPPER", timeCapSeconds: 900 }, label: "Chipper", details: ["Time cap (seconds): 900"] },
];

const block: WorkoutBlock = {
  id: "test", title: "Conditioning", intent: "CONDITIONING", format: null,
  movements: [
    { exerciseId: "first", movementName: "Thruster", variants: {
      RX: [{ kind: "REPETITIONS", value: "5" }, { kind: "LOAD", value: "60", unit: "KILOGRAMS" }],
    } },
    { exerciseId: "second", movementName: "Row", variants: {
      RX: [{ kind: "DISTANCE", value: "200", unit: "METERS" }],
    } },
  ],
};

describe("workout prescriptions", () => {
  it.each(cases)("authors and renders $label parameters", ({ format, label, details }) => {
    const { kind, ...values } = format;
    const form = new FormData();
    const fields = renderToStaticMarkup(<WorkoutFormatFields kind={kind} />);
    for (const [key, value] of Object.entries(values)) {
      expect(fields).toContain(`name="${key}"`);
      form.set(key, String(value));
    }
    expect(readWorkoutFormat(kind, form)).toEqual(format);
    const html = renderToStaticMarkup(<BlockPrescription block={{ ...block, format }} />);
    expect(html).toContain(label);
    details.forEach(detail => expect(html).toContain(detail));
  });

  it("omits blank optional parameters and stale inputs from another format", () => {
    const form = new FormData();
    form.set("timeCapSeconds", "");
    form.set("durationSeconds", "600");
    expect(readWorkoutFormat("CHIPPER", form)).toEqual({ kind: "CHIPPER" });
    expect(() => readWorkoutFormat("TABATA", form)).toThrow("Rounds");
    form.set("rounds", "1.5");
    expect(() => readWorkoutFormat("ROUNDS_AND_REPS", form)).toThrow("positive whole number");
  });

  it("renders shared and synchronized partner work with the original movement order and units", () => {
    const format: WorkoutFormat = { kind: "CHIPPER" };
    const html = renderToStaticMarkup(<BlockPrescription block={{
      ...block, format, partnerMode: "SHARED_WORK", instructions: "Switch after five reps",
    }} />);
    expect(html).toContain("In pairs · Split the prescribed work");
    expect(html).toContain("Switch after five reps");
    expect(html).toContain("5 reps + 60 kg");
    expect(html).toContain("200 m");
    expect(html.indexOf("Thruster")).toBeLessThan(html.indexOf("Row"));
    expect(renderToStaticMarkup(<BlockPrescription block={{ ...block, format, partnerMode: "SYNCHRONIZED" }} />))
      .toContain("In pairs · Perform the prescribed work in sync");
  });

  it("requires a movement for multi-exercise workouts and submits the selected exercise", () => {
    const markup = renderToStaticMarkup(<ResultMovementField movements={block.movements} />);
    expect(markup).toContain('<select name="metricId" required="">');
    expect(markup).toContain('<option value="second">Row</option>');
    const form = new FormData();
    expect(() => readResultMetricId(form, block.movements)).toThrow("Select a movement");
    form.set("metricId", "second");
    expect(readResultMetricId(form, block.movements)).toBe("second");
    form.set("metricId", "other-publication");
    expect(() => readResultMetricId(form, block.movements)).toThrow("Select a movement");
  });

  it("keeps the single-exercise default", () => {
    const markup = renderToStaticMarkup(<ResultMovementField movements={block.movements.slice(0, 1)} />);
    expect(markup).toContain('<input type="hidden" name="metricId" value="first"');
    expect(markup).not.toContain("<select");
  });

  it("renders historical blocks without format or partner metadata", () => {
    const html = renderToStaticMarkup(<BlockPrescription block={block} />);
    expect(html).toContain("Thruster");
    expect(html).not.toContain("In pairs");
    expect(html).not.toContain("undefined");
  });
});
