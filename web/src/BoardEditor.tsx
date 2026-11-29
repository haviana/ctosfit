import { useMemo, useState } from "react";
import {
  DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCorners, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  type BoardSection, type LibraryMovement, applyBoardDrag, filterMovements, movementCategories, sectionFormats,
} from "./board-model";

type BoardEditorProps = {
  library: LibraryMovement[];
  sections: BoardSection[];
  onChange: (sections: BoardSection[]) => void;
  title: string;
  onTitle: (title: string) => void;
  visibility: "BOX" | "PRIVATE";
  onVisibility: (visibility: "BOX" | "PRIVATE") => void;
  athletes?: { userId: string; label: string }[];
  assignedAthleteIds: string[];
  onAssigned: (athleteIds: string[]) => void;
  templates?: { id: string; name: string }[];
  onApplyTemplate?: (templateId: string) => void;
  onSaveLayout?: (name: string) => void;
  onSave?: () => void;
  saving?: boolean;
  notice?: string;
};

export default function BoardEditor(props: BoardEditorProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [layoutName, setLayoutName] = useState("");
  const visible = useMemo(() => filterMovements(props.library, query, category), [category, props.library, query]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(event: DragEndEvent) {
    const overId = event.over?.id;
    if (!overId) return;
    props.onChange(applyBoardDrag(props.sections, String(event.active.id), String(overId), props.library));
  }

  function addSection() {
    props.onChange([...props.sections, {
      id: `section-${Date.now()}`,
      name: "New section",
      format: "FOR_TIME",
      timeCapSeconds: "",
      timeSlot: "",
      movements: [],
    }]);
  }

  return <div className="board-layout">
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={onDragEnd}>
      <section className="board-main" aria-label="Workout day">
        <div className="board-toolbar">
          <label>Workout title<input value={props.title} onChange={event => props.onTitle(event.target.value)} maxLength={160} /></label>
          <label>Audience
            <select value={props.visibility} onChange={event => props.onVisibility(event.target.value as "BOX" | "PRIVATE")}>
              <option value="BOX">Whole box</option>
              <option value="PRIVATE">Private training</option>
            </select>
          </label>
          {props.templates && props.templates.length > 0 && <label>Day layout
            <select defaultValue="" onChange={event => { if (event.target.value) props.onApplyTemplate?.(event.target.value); event.target.value = ""; }}>
              <option value="">Choose a layout</option>
              {props.templates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select>
          </label>}
          <button type="button" className="button button-outline" onClick={addSection}>Add section</button>
        </div>
        {props.visibility === "PRIVATE" && <fieldset className="assignee-list">
          <legend>Assigned athletes</legend>
          {(props.athletes ?? []).length === 0 && <p>Sign in to choose athletes from this box.</p>}
          {(props.athletes ?? []).map(athlete => <label key={athlete.userId}>
            <input type="checkbox" checked={props.assignedAthleteIds.includes(athlete.userId)} onChange={event => {
              const next = event.target.checked
                ? [...props.assignedAthleteIds, athlete.userId]
                : props.assignedAthleteIds.filter(id => id !== athlete.userId);
              props.onAssigned(next);
            }} />
            {athlete.label}
          </label>)}
        </fieldset>}
        <SortableContext items={props.sections.map(section => section.id)} strategy={verticalListSortingStrategy}>
          <ol className="section-list">
            {props.sections.map((section, index) => <SectionCard key={section.id} section={section} index={index} onChange={next => {
              props.onChange(props.sections.map(item => item.id === section.id ? next : item));
            }} onRemove={() => props.onChange(props.sections.filter(item => item.id !== section.id))} />)}
          </ol>
        </SortableContext>
        <div className="board-save-row">
          <label>Save layout as<input value={layoutName} onChange={event => setLayoutName(event.target.value)} maxLength={80} placeholder="Standard" /></label>
          <button type="button" className="button button-outline" onClick={() => { if (layoutName.trim()) props.onSaveLayout?.(layoutName.trim()); }}>Save layout</button>
          <button type="button" className="button button-dark" onClick={props.onSave} disabled={props.saving}>Save workout</button>
        </div>
        {props.notice && <p className="board-notice" role="status">{props.notice}</p>}
      </section>
      <aside className="library-panel" aria-label="Movement library">
        <h2>Movement library</h2>
        <label>Search<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Squat, row, muscle-up" /></label>
        <label>Category
          <select value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {movementCategories.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <ul className="library-list">
          {visible.map(movement => <LibraryRow key={movement.id} movement={movement} />)}
        </ul>
        {visible.length === 0 && <p>No movements match that search.</p>}
      </aside>
    </DndContext>
  </div>;
}

function SectionCard({ section, index, onChange, onRemove }: {
  section: BoardSection; index: number; onChange: (section: BoardSection) => void; onRemove: () => void;
}) {
  const sortable = useSortable({ id: section.id });
  const droppable = useDroppable({ id: section.id });
  const style = { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition };
  return <li
    ref={node => { sortable.setNodeRef(node); droppable.setNodeRef(node); }}
    style={style}
    className={`section-card ${sortable.isDragging ? "is-dragging" : ""}`}
  >
    <div className="section-card-head">
      <button type="button" className="drag-handle" aria-label={`Reorder ${section.name}`} {...sortable.attributes} {...sortable.listeners}>{index + 1}</button>
      <input aria-label="Section name" value={section.name} onChange={event => onChange({ ...section, name: event.target.value })} maxLength={80} />
      <button type="button" className="text-button" onClick={onRemove}>Remove</button>
    </div>
    <div className="section-card-meta">
      <label>Format
        <select value={section.format} onChange={event => onChange({ ...section, format: event.target.value })}>
          {sectionFormats.map(format => <option key={format.id} value={format.id}>{format.label}</option>)}
        </select>
      </label>
      <label>Time cap (seconds)<input inputMode="numeric" value={section.timeCapSeconds} onChange={event => onChange({ ...section, timeCapSeconds: event.target.value })} /></label>
      <label>Time slot<input value={section.timeSlot} onChange={event => onChange({ ...section, timeSlot: event.target.value })} maxLength={40} placeholder="06:00" /></label>
    </div>
    <SortableContext items={section.movements.map(movement => movement.id)} strategy={verticalListSortingStrategy}>
      <ul className="movement-list">
        {section.movements.map(movement => <MovementRow key={movement.id} movement={movement} onRemove={() => onChange({
          ...section, movements: section.movements.filter(item => item.id !== movement.id),
        })} />)}
      </ul>
    </SortableContext>
    {section.movements.length === 0 && <p className="section-empty">Drop movements here.</p>}
  </li>;
}

function MovementRow({ movement, onRemove }: { movement: { id: string; name: string }; onRemove: () => void }) {
  const sortable = useSortable({ id: movement.id });
  const style = { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition };
  return <li ref={sortable.setNodeRef} style={style} className="movement-row">
    <button type="button" className="drag-handle" aria-label={`Reorder ${movement.name}`} {...sortable.attributes} {...sortable.listeners}>::</button>
    <span>{movement.name}</span>
    <button type="button" className="text-button" onClick={onRemove}>Remove</button>
  </li>;
}

function LibraryRow({ movement }: { movement: LibraryMovement }) {
  const draggable = useDraggable({ id: movement.id });
  const style = { transform: CSS.Translate.toString(draggable.transform) };
  return <li ref={draggable.setNodeRef} style={style} className="library-row">
    <button type="button" className="library-drag" aria-label={`Drag ${movement.name}`} {...draggable.attributes} {...draggable.listeners}>
      <strong>{movement.name}</strong>
      <span>{movement.category}{movement.defaultMeasure ? ` · ${movement.defaultMeasure.toLowerCase()}` : ""}</span>
    </button>
  </li>;
}

export function DayCards({ title, sections, visibility }: { title: string; sections: BoardSection[]; visibility?: string }) {
  return <article className="day-board" aria-label={title}>
    <header className="day-board-head"><h2>{title}</h2>{visibility === "PRIVATE" && <span className="private-pill">Private</span>}</header>
    <ol className="day-card-list">
      {sections.map(section => <li key={section.id} className="day-card">
        <div><p>{section.format.replaceAll("_", " ")}</p><h3>{section.name}</h3></div>
        <span>{section.timeSlot || (section.timeCapSeconds ? `${section.timeCapSeconds}s` : "Open")}</span>
        <ul>{section.movements.map(movement => <li key={movement.id}>{movement.name}</li>)}</ul>
      </li>)}
    </ol>
  </article>;
}
