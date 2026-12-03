import type { Movement, WorkoutFormat } from "./workout-prescription";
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
  if (sectionIndex >= 0 && overSectionIndex >= 0) {
    const next = sections.slice();
    const [moved] = next.splice(sectionIndex, 1);
    next.splice(overSectionIndex, 0, moved);
    return next;
  }

  const libraryMovement = library.find(movement => movement.id === activeId);
  if (libraryMovement) {
    const target = findMovementLocation(sections, overId) ?? { sectionIndex: sections.findIndex(section => section.id === overId), movementIndex: -1 };
    if (target.sectionIndex < 0) return sections;
    const movement: BoardMovement = {
      id: newEditorId(),
      exerciseId: libraryMovement.id,
      name: libraryMovement.name,
    };
    return insertMovement(sections, target.sectionIndex, target.movementIndex, movement);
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
  return insertMovement(without, to.sectionIndex, destinationIndex, moving);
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

function insertMovement(sections: BoardSection[], sectionIndex: number, movementIndex: number, movement: BoardMovement): BoardSection[] {
  return sections.map((section, index) => {
    if (index !== sectionIndex) return section;
    const movements = section.movements.slice();
    const at = movementIndex < 0 ? movements.length : movementIndex;
    movements.splice(at, 0, movement);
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
