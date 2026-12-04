import type { Movement, WorkoutFormat } from "./workout-prescription";
import { prepareWodMovement } from "./wod-model";
export type LibraryMovement = {
  id: string;
  name: string;
  category: string;
  defaultMeasure?: string | null;
};

export type BoardMovement = {
  id: string;
  exerciseId: string;
  name: string;
  variants?: Movement["variants"];
  variantDetails?: Movement["variantDetails"];
};

export type BoardSection = {
  id: string;
  name: string;
  format: string;
  timeCapSeconds: string;
  timeSlot: string;
  reps?: string;
  repSchemeText?: string;
  movements: BoardMovement[];
  intent?: string;
  instructions?: string | null;
  scoreType?: string | null;
  formatDetails?: WorkoutFormat | null;
  variantFormats?: Record<string, WorkoutFormat>;
  benchmarkId?: string | null;
  benchmarkName?: string | null;
  partnerMode?: "SHARED_WORK" | "SYNCHRONIZED" | null;
};

export const movementCategories = [
  "Barbell",
  "Dumbbell",
  "Kettlebell",
  "Gymnastics",
  "Cardio",
  "Strength machine",
  "Bodyweight",
] as const;

export const sectionFormats = [
  { id: "AMRAP", label: "AMRAP" },
  { id: "EMOM", label: "EMOM" },
  { id: "FOR_TIME", label: "For Time" },
  { id: "SETS_AND_REPS", label: "Sets x Reps" },
  { id: "TABATA", label: "Tabata" },
  { id: "NOTES", label: "Notes" },
  { id: "REST", label: "Rest" },
  { id: "INTERVALS", label: "Intervals" },
  { id: "CHIPPER", label: "Chipper" },
  { id: "ROUNDS_AND_REPS", label: "Rounds and reps" },
] as const;

export const sampleLibrary: LibraryMovement[] = [
  { id: "lib-squat", name: "Back Squat", category: "Barbell", defaultMeasure: "WEIGHT" },
  { id: "lib-thruster", name: "Thruster", category: "Barbell", defaultMeasure: "WEIGHT" },
  { id: "lib-pullup", name: "Pull-Up", category: "Gymnastics", defaultMeasure: "REPS" },
  { id: "lib-row", name: "Row", category: "Cardio", defaultMeasure: "CALORIES" },
  { id: "lib-burpee", name: "Burpee", category: "Bodyweight", defaultMeasure: "REPS" },
  { id: "lib-swing", name: "Kettlebell Swing", category: "Kettlebell", defaultMeasure: "REPS" },
  { id: "lib-t2b", name: "Toes-to-Bar", category: "Gymnastics", defaultMeasure: "REPS" },
  { id: "lib-clean", name: "Power Clean", category: "Barbell", defaultMeasure: "WEIGHT" },
  { id: "lib-du", name: "Double-Under", category: "Cardio", defaultMeasure: "REPS" },
  { id: "lib-barmu", name: "Bar Muscle-Up", category: "Gymnastics", defaultMeasure: "REPS" },
  { id: "lib-hsw", name: "Handstand Walk", category: "Gymnastics", defaultMeasure: "DISTANCE" },
];

export const sampleDay: BoardSection[] = [
  { id: "section-warm", name: "Warm-up", format: "NOTES", timeCapSeconds: "", timeSlot: "06:00", movements: [] },
  {
    id: "section-lift",
    name: "Weightlifting",
    format: "SETS_AND_REPS",
    timeCapSeconds: "",
    timeSlot: "06:10",
    movements: [{ id: "move-squat", exerciseId: "lib-squat", name: "Back Squat" }],
  },
  {
    id: "section-metcon",
    name: "Metcon",
    format: "AMRAP",
    timeCapSeconds: "720",
    timeSlot: "",
    movements: [
      { id: "move-row", exerciseId: "lib-row", name: "Row" },
      { id: "move-burpee", exerciseId: "lib-burpee", name: "Burpee" },
    ],
  },
];

export function filterMovements(movements: LibraryMovement[], query: string, category: string) {
  const needle = query.trim().toLowerCase();
  return movements.filter(movement => {
    const matchesCategory = category === "" || movement.category === category;
    const matchesQuery = needle === "" || movement.name.toLowerCase().includes(needle);
    return matchesCategory && matchesQuery;
  });
}

export function applyBoardDrag(
  sections: BoardSection[],
  activeId: string,
  overId: string,
  library: LibraryMovement[],
): BoardSection[] {
  if (activeId === overId) return sections;
  const sectionIndex = sections.findIndex(section => section.id === activeId);
  const overSectionIndex = sections.findIndex(section => section.id === overId);
  if (sectionIndex >= 0) {
    const destination = overSectionIndex >= 0 ? overSectionIndex : findMovementLocation(sections, overId)?.sectionIndex ?? -1;
    if (destination < 0 || destination === sectionIndex) return sections;
    const next = sections.slice();
    const [moved] = next.splice(sectionIndex, 1);
    next.splice(destination, 0, moved);
    return next;
  }

  const libraryMovement = library.find(movement => `library:${movement.id}` === activeId);
  if (libraryMovement) {
    const target = findMovementLocation(sections, overId) ?? { sectionIndex: sections.findIndex(section => section.id === overId), movementIndex: -1 };
    if (target.sectionIndex < 0) return sections;
    const movement = makeBoardMovement(libraryMovement);
    return insertMovement(sections, target.sectionIndex, target.movementIndex, movement, true);
  }

  const from = findMovementLocation(sections, activeId);
  const to = findMovementLocation(sections, overId) ?? {
    sectionIndex: sections.findIndex(section => section.id === overId),
    movementIndex: -1,
  };
  if (!from || to.sectionIndex < 0) return sections;
  const moving = sections[from.sectionIndex].movements[from.movementIndex];
  const without = removeMovement(sections, from.sectionIndex, from.movementIndex);
  const destinationIndex = to.movementIndex < 0 ? without[to.sectionIndex].movements.length : to.movementIndex;
  return insertMovement(without, to.sectionIndex, destinationIndex, moving, from.sectionIndex !== to.sectionIndex);
}

export function makeBoardMovement(movement: LibraryMovement): BoardMovement {
  return { id: newEditorId(), exerciseId: movement.id, name: movement.name };
}

export function addLibraryMovement(sections: BoardSection[], sectionId: string, movement: LibraryMovement): BoardSection[] {
  const index = sections.findIndex(section => section.id === sectionId);
  return index < 0 ? sections : insertMovement(sections, index, -1, makeBoardMovement(movement), true);
}

export function movementReps(movement: BoardMovement): string {
  return movement.variantDetails?.RX?.setGroups.flatMap(group => group.targets).find(target => target.kind === "REPETITIONS")?.value
    ?? movement.variants?.RX?.find(target => target.kind === "REPETITIONS")?.value ?? "";
}

export function setMovementReps(movement: BoardMovement, value: string): BoardMovement {
  const detail = movement.variantDetails?.RX ?? {
    exerciseId: movement.exerciseId, movementName: movement.name,
    setGroups: [{ id: newEditorId(), sets: 1, targets: movement.variants?.RX ?? [] }],
  };
  const setGroups = detail.setGroups.length ? detail.setGroups : [{ id: newEditorId(), sets: 1, targets: [] }];
  const updatedGroups = setGroups.map(group => ({ ...group, targets: group.targets.map(target => {
    return target.kind === "REPETITIONS" ? { ...target, value } : target;
  }) }));
  if (!updatedGroups.some(group => group.targets.some(target => target.kind === "REPETITIONS"))) {
    updatedGroups[0].targets.unshift({ kind: "REPETITIONS", value });
  }
  return {
    ...movement,
    variants: { ...movement.variants, RX: updatedGroups.flatMap(group => group.targets) },
    variantDetails: { ...movement.variantDetails, RX: { ...detail, setGroups: updatedGroups } },
  };
}

export function setSectionReps(section: BoardSection, value: string): BoardSection {
  return { ...section, reps: value, movements: section.movements.map(movement => setMovementReps(movement, value)) };
}

function findMovementLocation(sections: BoardSection[], movementId: string) {
  for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex += 1) {
    const movementIndex = sections[sectionIndex].movements.findIndex(movement => movement.id === movementId);
    if (movementIndex >= 0) return { sectionIndex, movementIndex };
  }
  return null;
}

function removeMovement(sections: BoardSection[], sectionIndex: number, movementIndex: number): BoardSection[] {
  return sections.map((section, index) => index === sectionIndex
    ? { ...section, movements: section.movements.filter((_, item) => item !== movementIndex) }
    : section);
}

function insertMovement(sections: BoardSection[], sectionIndex: number, movementIndex: number, movement: BoardMovement, inheritReps = false): BoardSection[] {
  return sections.map((section, index) => {
    if (index !== sectionIndex) return section;
    const movements = section.movements.slice();
    const at = movementIndex < 0 ? movements.length : movementIndex;
    const withReps = inheritReps && section.format === "SETS_AND_REPS" && section.reps ? setMovementReps(movement, section.reps) : movement;
    movements.splice(at, 0, inheritReps ? prepareWodMovement(section, withReps) : withReps);
    return { ...section, movements };
  });
}

export function newEditorId() { return globalThis.crypto.randomUUID(); }
export const editorVariants = ["SCALED", "RX", "RX_PLUS"] as const;
export function moveItem<T>(items: T[], index: number, offset: number): T[] {
  const next = items.slice(); const destination = index + offset;
  if (destination < 0 || destination >= items.length) return items;
  const [item] = next.splice(index, 1); next.splice(destination, 0, item); return next;
}
