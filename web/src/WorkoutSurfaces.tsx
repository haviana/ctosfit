import { EmptyState, TextField } from "./workspace-components";
import { type RefObject, useMemo, useState } from "react";
import AthleteToday from "./AthleteToday";
import {
  adaptBoardSectionsToPublication,
  createDefaultDemoTodayData,
  type AthletePersonalBest,
  type AthleteResult,
  type AthleteResultScore,
} from "./athlete-today-model";
import BoardEditor from "./BoardEditor";
import { movementReps } from "./board-model";
import { parseRepScheme } from "./wod-model";
import { readDemoBoard, saveDemoBoard } from "./demo-board";
import ExerciseCreateForm, { type NewExercise } from "./ExerciseCreateForm";
import {
  type BoardSection, type LibraryMovement, sampleDay, sampleLibrary, newEditorId,
} from "./board-model";

import { type WorkoutBlock, type WorkoutFormat, workoutFormats, type NumberField } from "./workout-prescription";

type AthleteOption = { userId: string; label: string };
type TemplateOption = { id: string; name: string; sections?: BoardSection[] };

export function ProgramSurface({
  library = sampleLibrary,
  initialSections = sampleDay,
  athletes = [],
  templates = [
    { id: "standard", name: "Standard", sections: sampleDay },
    { id: "hybrid", name: "Hybrid day", sections: sampleDay.slice(0, 2) },
  ],
  onSave,
  onSaveLayout,
  onCreateExercise,
  busy = false,
  initialTitle = "Monday", initialScheduledFor = "", initialVisibility = "BOX", initialAthleteIds = [], benchmarks = [], headingRef,
}: {
  initialTitle?: string;
  initialScheduledFor?: string;
  initialVisibility?: "BOX" | "PRIVATE";
  initialAthleteIds?: string[];
  benchmarks?: { id: string; title: string; blocks: WorkoutBlock[] }[];
  headingRef?: RefObject<HTMLHeadingElement | null>;
  library?: LibraryMovement[];
  initialSections?: BoardSection[];
  athletes?: AthleteOption[];
  templates?: TemplateOption[];
  busy?: boolean;
  onSave?: (input: { title: string; sections: BoardSection[]; visibility: "BOX" | "PRIVATE"; athleteIds: string[]; scheduledFor: string | null }) => Promise<void>;
  onSaveLayout?: (name: string, sections: BoardSection[]) => Promise<void>;
  onCreateExercise?: (input: NewExercise) => Promise<void>;
}) {
  const [sections, setSections] = useState(() => onSave ? initialSections : readDemoBoard()?.sections ?? initialSections);
  const [title, setTitle] = useState(() => onSave ? initialTitle : readDemoBoard()?.title ?? initialTitle);
  const [scheduledFor, setScheduledFor] = useState(() => initialScheduledFor);
  const [visibility, setVisibility] = useState<"BOX" | "PRIVATE">(() => onSave ? initialVisibility : readDemoBoard()?.visibility ?? initialVisibility);
  const [assigned, setAssigned] = useState<string[]>(() => onSave ? initialAthleteIds : readDemoBoard()?.athleteIds ?? initialAthleteIds);
  const [notice, setNotice] = useState<{ message: string; tone?: "status" | "error" }>();
  const [saving, setSaving] = useState(false);

  async function save() {
    if (saving || busy) return;
    setSaving(true);
    setNotice(undefined);
    try {
      if (onSave) await onSave({ title, sections, visibility, athleteIds: assigned, scheduledFor: scheduledFor || null });
      else saveDemoBoard({ title, sections, visibility, athleteIds: assigned });
      setNotice({ message: onSave ? "Draft saved to your box." : "Demo board saved in this browser. Box workouts use a separate editor after sign-in." });
    } catch (error) {
      setNotice({ message: error instanceof Error ? error.message : "The workout could not be saved.", tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  return <>{!onSave && <p className="board-notice">Demo board: Save keeps your changes in this browser and shows them on Today. To create a box workout, sign in from Account and use its separate editor.</p>}<label>Copy named benchmark<select defaultValue="" onChange={event => { const source = benchmarks.find(item => item.id === event.target.value); if (source) setSections(items => [...items, ...copyBenchmark(source)]); event.target.value = ""; }}><option value="">Choose a saved workout</option>{benchmarks.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><BoardEditor
    library={library}
    sections={sections}
    onChange={setSections}
    title={title}
    onTitle={setTitle}
    scheduledFor={onSave ? scheduledFor : undefined}
    onScheduledFor={onSave ? setScheduledFor : undefined}
    headingRef={headingRef}
    visibility={visibility}
    onVisibility={setVisibility}
    athletes={athletes}
    assignedAthleteIds={assigned}
    onAssigned={setAssigned}
    templates={templates.map(template => ({ id: template.id, name: template.name }))}
    onApplyTemplate={templateId => {
      const template = templates.find(item => item.id === templateId);
      if (template?.sections) setSections(template.sections.map(section => ({ ...section, id: `${section.id}-${templateId}`, movements: [] })));
    }}
    onSaveLayout={name => {
      if (onSaveLayout) {
        void onSaveLayout(name, sections)
          .then(() => setNotice({ message: `Saved layout “${name}”.` }))
          .catch(error => setNotice({ message: error instanceof Error ? error.message : "Layout was not saved.", tone: "error" }));
      } else {
        setNotice({ message: "Sign in from Account to save a day layout." });
      }
    }}
    onSave={() => void save()}
    saveLabel={onSave ? "Save draft" : "Save demo board"}
    saving={saving || busy}
    notice={notice}
    onCreateExercise={onCreateExercise}
  /></>;
}

export function LibrarySurface({ movements = sampleLibrary, onCreateExercise }: { movements?: LibraryMovement[]; onCreateExercise?: (input: NewExercise) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const visible = movements.filter(movement => {
    const matchesCategory = category === "" || movement.category === category;
    const matchesQuery = query.trim() === "" || movement.name.toLowerCase().includes(query.trim().toLowerCase());
    return matchesCategory && matchesQuery;
  });
  return <section className="library-page" aria-label="Movement library">
    <header className="library-page-head"><div><p className="board-kicker">YOUR BOX CATALOG</p><h2>Movement library</h2><p>{onCreateExercise ? "Create a movement, then use it in a workout." : "Browse the movements available for your box."}</p></div><span className="library-count">{movements.length} movements</span></header>
    {onCreateExercise && <ExerciseCreateForm onCreate={onCreateExercise} />}
    <div className="library-filters">
      <TextField label="Search" value={query} onChange={event => setQuery(event.target.value)} />
      <label>Category
        <select value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {[...new Set(movements.map(movement => movement.category))].map(item => <option key={item}>{item}</option>)}
        </select>
      </label>
    </div>
    <ul className="library-page-list">{visible.map(movement => <li key={movement.id}><strong>{movement.name}</strong><span>{movement.category}{movement.defaultMeasure ? ` · ${movement.defaultMeasure.toLowerCase()}` : ""}</span></li>)}</ul>
    {visible.length === 0 && <EmptyState>No movements match this search.</EmptyState>}
  </section>;
}

export function workoutBlocks(sections: BoardSection[]): WorkoutBlock[] {
  return sections.map(section => {
    if (!section.name.trim()) throw new Error("Name every section.");
    const format = section.formatDetails === null && section.format !== "FIND_1RM" ? null : formatPayload(section);
    if (section.format === "FIND_1RM" && (section.movements.length !== 1 || section.scoreType !== "LOAD" || movementReps(section.movements[0]) !== "1")) {
      throw new Error("Find 1RM needs one movement, a one-rep RX target, and Load scoring.");
    }
    const movements = section.movements.map(movement => {
      if (section.format === "SETS_AND_REPS") positive(movementReps(movement), `RX reps for ${movement.name}`);
      if (!movement.variants || Object.keys(movement.variants).length === 0) throw new Error(`Configure prescriptions for ${movement.name}.`);
      if (["FOR_TIME", "EMOM", "AMRAP"].includes(section.format)) validateWodMovement(section, movement, format?.repScheme ?? []);
      return { exerciseId: movement.exerciseId, movementName: movement.name, variants: structuredClone(movement.variants), variantDetails: structuredClone(movement.variantDetails ?? {}) };
    });
    return {
      id: section.id, title: section.name, intent: section.intent ?? "ACCESSORY", format, movements,
      instructions: section.instructions, scoreType: format && ["REST", "NOTES"].includes(format.kind) ? "NONE" : section.scoreType,
      variantFormats: structuredClone(section.variantFormats ?? {}), benchmarkId: section.benchmarkId, benchmarkName: section.benchmarkName,
      partnerMode: section.partnerMode,
      timeCapSeconds: section.timeCapSeconds ? positive(section.timeCapSeconds, "Time cap") : null,
      timeSlot: section.timeSlot || null,
    };
  });
}

export function positive(value: string | number, label: string) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0 || number > 2147483647) throw new Error(`${label} must be a positive whole number.`);
  return number;
}
export function formatPayload(section: BoardSection): WorkoutFormat {
  if (section.format === "FIND_1RM") return { kind: "FIND_1RM" };
  const kind = section.format as keyof typeof workoutFormats;
  if (!workoutFormats[kind]) throw new Error("Choose a supported format.");
  const result: WorkoutFormat = { kind };
  const fields: NumberField[] = workoutFormats[kind].fields;
  for (const field of fields) {
    const value = section.formatDetails?.[field.key] ?? (field.key === "timeCapSeconds" ? section.timeCapSeconds : undefined);
    if (value == null || value === "") { if (field.optional) continue; throw new Error(`${field.label} is required.`); }
    result[field.key] = positive(value, field.label);
  }
  if (kind === "FOR_TIME") {
    const repScheme = parseRepScheme(section.repSchemeText ?? section.formatDetails?.repScheme?.join("-") ?? "");
    if (repScheme.length) result.repScheme = repScheme;
  }
  return result;
}

function validateWodMovement(section: BoardSection, movement: BoardSection["movements"][number], scheme: number[]) {
  const targets = movement.variantDetails?.RX?.setGroups.flatMap(group => group.targets) ?? movement.variants?.RX ?? [];
  if (scheme.length) {
    const groups = movement.variantDetails?.RX?.setGroups ?? [];
    if (groups.length !== scheme.length || groups.some((group, index) => group.targets.find(target => target.kind === "REPETITIONS")?.value !== String(scheme[index]))) {
      throw new Error(`${movement.name} must follow the section's rep ladder.`);
    }
  } else if (!targets.some(target => ["REPETITIONS", "DISTANCE", "CALORIES", "DURATION"].includes(target.kind))) {
    throw new Error(`Enter the work for ${movement.name}.`);
  }
  for (const target of targets) {
    if (target.kind === "LOAD") {
      const amount = Number(target.value);
      const female = target.femaleValue == null ? null : Number(target.femaleValue);
      if (!(amount > 0) || !Number.isFinite(amount) || (female != null && (!(female > 0) || !Number.isFinite(female))) || !["KILOGRAMS", "POUNDS"].includes(target.unit ?? "")) throw new Error(`Enter a valid load for ${movement.name}.`);
    }
    if (["REPETITIONS", "CALORIES", "DURATION"].includes(target.kind)) positive(target.value, `${target.kind.toLowerCase()} for ${movement.name}`);
    if (target.kind === "DISTANCE" && (!(Number(target.value) > 0) || !["METERS", "KILOMETERS"].includes(target.unit ?? ""))) throw new Error(`Enter a valid distance for ${movement.name}.`);
  }
  if (section.format === "EMOM" && section.formatDetails?.intervalCount == null) throw new Error("Enter the number of EMOM intervals.");
}
export function blocksToSections(blocks: WorkoutBlock[]): BoardSection[] {
  return blocks.map(block => ({
    id: block.id, name: block.title, intent: block.intent, format: block.format?.kind ?? "NOTES", formatDetails: block.format ? structuredClone(block.format) : null,
    repSchemeText: block.format?.repScheme?.join("-") ?? "",
    reps: sharedRxReps(block),
    instructions: block.instructions, scoreType: block.scoreType, variantFormats: structuredClone(block.variantFormats ?? {}),
    benchmarkId: block.benchmarkId, benchmarkName: block.benchmarkName, partnerMode: block.partnerMode,
    timeCapSeconds: block.timeCapSeconds == null ? "" : String(block.timeCapSeconds), timeSlot: block.timeSlot ?? "",
    movements: block.movements.map(move => ({ id: newEditorId(), exerciseId: move.exerciseId, name: move.movementName, variants: structuredClone(move.variants), variantDetails: structuredClone(move.variantDetails ?? {}) })),
  }));
}

function sharedRxReps(block: WorkoutBlock): string {
  if (block.movements.length === 0) return "";
  const countsByMovement = block.movements.map(movement => (
    movement.variantDetails?.RX?.setGroups.flatMap(group => group.targets) ?? movement.variants.RX ?? []
  ).filter(target => target.kind === "REPETITIONS").map(target => target.value));
  const counts = countsByMovement.flat();
  return countsByMovement.every(values => values.length > 0) && counts.every(value => value === counts[0]) ? counts[0] : "";
}
export function copyBenchmark(source: { id: string; title: string; blocks: WorkoutBlock[] }): BoardSection[] {
  return blocksToSections(source.blocks).map(section => ({ ...section, id: newEditorId(), benchmarkId: source.id, benchmarkName: source.title,
    movements: section.movements.map(move => ({ ...move, variantDetails: Object.fromEntries(Object.entries(move.variantDetails ?? {}).map(([key, detail]) => [key, { ...detail, setGroups: detail.setGroups.map(group => ({ ...group, id: newEditorId() })) }])) })),
  }));
}

export function TodaySurface({ title, sections, visibility }: { title?: string; sections?: BoardSection[]; visibility?: string }) {
  const defaultDemo = useMemo(() => createDefaultDemoTodayData(), []);
  const publication = useMemo(
    () => (sections ? adaptBoardSectionsToPublication(title ?? "Monday", sections, visibility) : defaultDemo.publication),
    [defaultDemo.publication, sections, title, visibility],
  );
  const [demoHistory, setDemoHistory] = useState<AthleteResult[]>(() => (sections ? [] : defaultDemo.history));
  const [demoBests, setDemoBests] = useState<AthletePersonalBest[]>(() => (sections ? [] : defaultDemo.personalBests));

  async function submitDemoResult(input: {
    publicationId: string;
    metricId: string;
    prescriptionId: string;
    score: AthleteResultScore;
  }) {
    const submittedAt = new Date().toISOString();
    const newResult: AthleteResult = {
      id: `demo-result-${Date.now()}`,
      publicationId: input.publicationId,
      metricId: input.metricId,
      prescriptionId: input.prescriptionId,
      submittedAt,
      score: input.score,
    };
    setDemoHistory(prev => [newResult, ...prev]);
    if (input.score.type === "LOAD" && typeof input.score.amount === "number") {
      setDemoBests(prev => [
        ...prev.filter(pb => !(pb.metricId === input.metricId && pb.prescriptionId === input.prescriptionId && pb.score.type === "LOAD")),
        {
          metricId: input.metricId,
          prescriptionId: input.prescriptionId,
          resultId: newResult.id,
          achievedAt: submittedAt,
          score: input.score,
        },
      ]);
    }
  }

  return (
    <AthleteToday
      mode="demo"
      boxName={defaultDemo.boxName}
      publications={[publication]}
      selectedPublicationId={publication.id}
      exercises={defaultDemo.exercises}
      history={demoHistory}
      personalBests={demoBests}
      demoRoster={defaultDemo.roster}
      onSubmitResult={submitDemoResult}
      contextKey={`demo:${sections ? "board" : "default"}`}
    />
  );
}
