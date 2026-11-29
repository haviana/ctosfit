import { useState } from "react";
import BoardEditor, { DayCards } from "./BoardEditor";
import {
  type BoardSection, type LibraryMovement, sampleDay, sampleLibrary,
} from "./board-model";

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
}: {
  library?: LibraryMovement[];
  initialSections?: BoardSection[];
  athletes?: AthleteOption[];
  templates?: TemplateOption[];
  onSave?: (input: { title: string; sections: BoardSection[]; visibility: "BOX" | "PRIVATE"; athleteIds: string[] }) => Promise<void>;
  onSaveLayout?: (name: string, sections: BoardSection[]) => Promise<void>;
}) {
  const [sections, setSections] = useState(initialSections);
  const [title, setTitle] = useState("Monday");
  const [visibility, setVisibility] = useState<"BOX" | "PRIVATE">("BOX");
  const [assigned, setAssigned] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    setNotice("");
    try {
      if (onSave) await onSave({ title, sections, visibility, athleteIds: assigned });
      else setNotice("Sign in from Account to save this workout to your box.");
      if (onSave) setNotice("Workout saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The workout could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return <BoardEditor
    library={library}
    sections={sections}
    onChange={setSections}
    title={title}
    onTitle={setTitle}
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
      if (onSaveLayout) void onSaveLayout(name, sections).then(() => setNotice(`Saved layout “${name}”.`)).catch(error => setNotice(error instanceof Error ? error.message : "Layout was not saved."));
      else setNotice("Sign in from Account to save a day layout.");
    }}
    onSave={() => void save()}
    saving={saving}
    notice={notice}
  />;
}

export function LibrarySurface({ movements = sampleLibrary }: { movements?: LibraryMovement[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const visible = movements.filter(movement => {
    const matchesCategory = category === "" || movement.category === category;
    const matchesQuery = query.trim() === "" || movement.name.toLowerCase().includes(query.trim().toLowerCase());
    return matchesCategory && matchesQuery;
  });
  return <section className="library-page" aria-label="Movement library">
    <header><h2>Movement library</h2><p>Search the box catalog. Coaches can add movements from Account after signing in.</p></header>
    <div className="library-filters">
      <label>Search<input value={query} onChange={event => setQuery(event.target.value)} /></label>
      <label>Category
        <select value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {[...new Set(movements.map(movement => movement.category))].map(item => <option key={item}>{item}</option>)}
        </select>
      </label>
    </div>
    <ul className="library-page-list">{visible.map(movement => <li key={movement.id}><strong>{movement.name}</strong><span>{movement.category}</span></li>)}</ul>
  </section>;
}

export function workoutBlocks(sections: BoardSection[]) {
  return sections.map(section => ({
    title: section.name || "Section",
    intent: "ACCESSORY",
    format: formatPayload(section),
    movements: section.movements.map(movement => ({
      exerciseId: movement.exerciseId,
      movementName: movement.name,
      variants: {
        RX: [{ kind: "REPETITIONS", value: "10" }],
        SCALED: [{ kind: "REPETITIONS", value: "8" }],
        BEGINNER: [{ kind: "REPETITIONS", value: "5" }],
      },
    })),
    timeCapSeconds: Number(section.timeCapSeconds) > 0 ? Number(section.timeCapSeconds) : null,
    timeSlot: section.timeSlot || null,
  }));
}

function formatPayload(section: BoardSection) {
  const cap = Number(section.timeCapSeconds) > 0 ? Number(section.timeCapSeconds) : null;
  switch (section.format) {
    case "AMRAP": return { kind: "AMRAP", durationSeconds: cap ?? 600 };
    case "EMOM": return { kind: "EMOM", intervalSeconds: 60, intervalCount: Math.max(1, Math.round((cap ?? 600) / 60)) };
    case "FOR_TIME": return { kind: "FOR_TIME", timeCapSeconds: cap };
    case "SETS_AND_REPS": return { kind: "SETS_AND_REPS", sets: 5 };
    case "TABATA": return { kind: "TABATA", workSeconds: 20, restSeconds: 10, rounds: 8 };
    default: return { kind: "NOTES" };
  }
}

export function TodaySurface({ title = "Today", sections = sampleDay, visibility }: { title?: string; sections?: BoardSection[]; visibility?: string }) {
  return <DayCards title={title} sections={sections} visibility={visibility} />;
}
