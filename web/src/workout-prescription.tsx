type NumberFieldKey =
  | "durationSeconds" | "intervalSeconds" | "intervalCount"
  | "workSeconds" | "restSeconds" | "rounds" | "sets" | "timeCapSeconds";

type NumberField = {
  key: NumberFieldKey;
  label: string;
  optional?: boolean;
  defaultValue?: number;
};

const timeCap: NumberField = { key: "timeCapSeconds", label: "Time cap (seconds)", optional: true };
const rounds: NumberField = { key: "rounds", label: "Rounds" };
const workRest: NumberField[] = [
  { key: "workSeconds", label: "Work (seconds)" },
  { key: "restSeconds", label: "Rest (seconds)" },
];

export const workoutFormats = {
  FOR_TIME: { label: "For Time", fields: [{ ...timeCap, defaultValue: 600 }] },
  AMRAP: { label: "AMRAP", fields: [{ key: "durationSeconds", label: "Duration (seconds)", defaultValue: 600 }] },
  EMOM: {
    label: "EMOM",
    fields: [
      { key: "intervalSeconds", label: "Interval length (seconds)" },
      { key: "intervalCount", label: "Intervals" },
    ],
  },
  TABATA: { label: "Tabata", fields: [rounds, ...workRest] },
  INTERVALS: { label: "Intervals", fields: [rounds, ...workRest] },
  ROUNDS_AND_REPS: { label: "Rounds and Reps", fields: [{ ...rounds, optional: true }] },
  SETS_AND_REPS: {
    label: "Sets and Reps",
    fields: [{ key: "sets", label: "Sets" }, { key: "restSeconds", label: "Rest (seconds)", optional: true }],
  },
  CHIPPER: { label: "Chipper", fields: [timeCap] },
} satisfies Record<string, { label: string; fields: NumberField[] }>;

export type WorkoutFormatKind = keyof typeof workoutFormats;
export type WorkoutFormat = { kind: WorkoutFormatKind } & Partial<Record<NumberFieldKey, number | null>>;
export type PartnerMode = "SHARED_WORK" | "SYNCHRONIZED";

export type MovementTarget = { kind: string; value: string; unit?: string | null };
export type Movement = { exerciseId: string; movementName: string; variants: Record<string, MovementTarget[]> };
export type WorkoutBlock = {
  id: string;
  title: string;
  intent: string;
  format: WorkoutFormat | null;
  movements: Movement[];
  instructions?: string | null;
  partnerMode?: PartnerMode | null;
};

export function WorkoutFormatFields({ kind }: { kind: WorkoutFormatKind }) {
  const fields: NumberField[] = workoutFormats[kind].fields;
  return <div className="workspace-form-row">
    {fields.map(field => <label key={field.key}>
      {field.label}
      <input name={field.key} type="number" min="1" max="2147483647" step="1"
        required={!field.optional} defaultValue={field.defaultValue} />
    </label>)}
  </div>;
}

export function readWorkoutFormat(kind: WorkoutFormatKind, form: FormData): WorkoutFormat {
  const format: WorkoutFormat = { kind };
  const fields: NumberField[] = workoutFormats[kind].fields;
  for (const field of fields) {
    const raw = form.get(field.key);
    if ((raw == null || raw === "") && field.optional) continue;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1 || value > 2147483647) {
      throw new Error(`${field.label} must be a positive whole number.`);
    }
    format[field.key] = value;
  }
  return format;
}

export function ResultMovementField({ movements }: { movements: Movement[] }) {
  if (movements.length === 1) {
    return <input type="hidden" name="metricId" value={movements[0].exerciseId} />;
  }
  if (movements.length === 0) return null;
  return <label>Movement to score
    <select name="metricId" required defaultValue="">
      <option value="" disabled>Select a movement</option>
      {movements.map(move => <option key={move.exerciseId} value={move.exerciseId}>{move.movementName}</option>)}
    </select>
  </label>;
}

export function readResultMetricId(form: FormData, movements: Movement[]): string {
  const selected = form.get("metricId");
  if (typeof selected !== "string" || !movements.some(move => move.exerciseId === selected)) {
    throw new Error("Select a movement to score.");
  }
  return selected;
}

function targetLabel(target: MovementTarget) {
  const units: Record<string, string> = {
    REPETITIONS: "reps",
    DURATION: "s",
    CALORIES: "cal",
    KILOGRAMS: "kg",
    POUNDS: "lb",
    METERS: "m",
    KILOMETERS: "km",
  };
  const unit = target.unit ?? target.kind;
  return `${target.value} ${units[unit] ?? unit.toLowerCase()}`;
}

export function BlockPrescription({ block }: { block: WorkoutBlock }) {
  const definition = block.format && workoutFormats[block.format.kind];
  const fields: NumberField[] = definition ? definition.fields : [];
  const details = fields.flatMap(field => {
    const value = block.format?.[field.key];
    return value == null ? [] : [`${field.label}: ${value}`];
  });

  return <section className="publication-block">
    <strong>{block.title}</strong>
    <span>{block.intent.replaceAll("_", " ")}</span>
    {definition && <p><strong>{definition.label}</strong>{details.length > 0 && ` · ${details.join(" · ")}`}</p>}
    {block.partnerMode === "SHARED_WORK" && <p>In pairs · Split the prescribed work</p>}
    {block.partnerMode === "SYNCHRONIZED" && <p>In pairs · Perform the prescribed work in sync</p>}
    {block.instructions && <p>{block.instructions}</p>}
    <ol>
      {block.movements.map((move, index) => <li key={`${move.exerciseId}-${index}`}>
        <strong>{move.movementName}</strong>
        {Object.entries(move.variants).map(([variant, targets]) =>
          <div key={variant}>{variant}: {targets.map(targetLabel).join(" + ")}</div>)}
      </li>)}
    </ol>
  </section>;
}
