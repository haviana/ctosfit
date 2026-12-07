import { Button, EmptyState, ScoreField, SegmentedControl, StatusPill, TextField, Toast } from "./workspace-components";
import { useMemo, useState, type RefObject } from "react";
import {
  DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCorners, pointerWithin, useDraggable, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  type BoardSection, type BoardMovement, type LibraryMovement, addLibraryMovement, applyBoardDrag, filterMovements, movementCategories, setMovementReps, setSectionReps, sectionFormats, editorVariants, newEditorId, moveItem,
} from "./board-model";
import ExerciseCreateForm, { type NewExercise } from "./ExerciseCreateForm";
import { defaultQuantityKind, parseRepScheme, prepareWodMovement, rxLoad, rxQuantity, setRepScheme, setRxLoad, setRxQuantity, setWodPattern, type QuantityKind, type WodPattern } from "./wod-model";

import { workoutFormats, type WorkoutFormat, type NumberField, type MovementTarget, type VariantDetail, BlockPrescription, targetLabel } from "./workout-prescription";

type BoardEditorProps = {
  library: LibraryMovement[];
  sections: BoardSection[];
  onChange: (sections: BoardSection[]) => void;
  title: string;
  onTitle: (title: string) => void;
  scheduledFor?: string;
  onScheduledFor?: (date: string) => void;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  visibility: "BOX" | "PRIVATE";
  onVisibility: (visibility: "BOX" | "PRIVATE") => void;
  athletes?: { userId: string; label: string }[];
  assignedAthleteIds: string[];
  onAssigned: (athleteIds: string[]) => void;
  templates?: { id: string; name: string }[];
  onApplyTemplate?: (templateId: string) => void;
  onSaveLayout?: (name: string) => void;
  onSave?: () => void;
  saveLabel?: string;
  saving?: boolean;
  notice?: { message: string; tone?: "status" | "error" };
  onCreateExercise?: (input: NewExercise) => Promise<void>;
};

export default function BoardEditor(props: BoardEditorProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [layoutName, setLayoutName] = useState("");
  const [targetSection, setTargetSection] = useState("");
  const selectedSection = props.sections.some(section => section.id === targetSection) ? targetSection : "";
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
      id: newEditorId(),
      name: "New section",
      format: "FOR_TIME",
      scoreType: "TIME",
      timeCapSeconds: "",
      timeSlot: "",
      movements: [],
    }]);
  }

  return <div className="board-layout">
    <DndContext sensors={sensors} collisionDetection={args => { const hits = pointerWithin(args); return hits.length ? hits : closestCorners(args); }} onDragEnd={onDragEnd}>
      <section className="board-main" aria-label="Workout day">
        <div className="board-intro"><div><p className="board-kicker">DRAFT</p><h2 ref={props.headingRef} tabIndex={-1}>Workout board</h2><p>Arrange sections and movements, then compare their prescriptions.</p></div><span className="board-section-count">{props.sections.length} {props.sections.length === 1 ? "section" : "sections"}</span></div>
        <div className="board-toolbar">
          <TextField label="Workout title" value={props.title} onChange={event => props.onTitle(event.target.value)} maxLength={160} />
          {props.onScheduledFor && (
            <label>
              Planned date
              <input
                type="date"
                value={props.scheduledFor ?? ""}
                onChange={event => props.onScheduledFor?.(event.target.value)}
              />
            </label>
          )}
          <SegmentedControl label="Audience" value={props.visibility} onChange={props.onVisibility}
            options={[{ value: "BOX", label: "Whole box" }, { value: "PRIVATE", label: "Private training" }]} />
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
            {props.sections.map((section, index) => <SectionCard key={section.id} section={section} index={index} library={props.library} onChange={next => {
              props.onChange(props.sections.map(item => item.id === section.id ? next : item));
            }} onRemove={() => props.onChange(props.sections.filter(item => item.id !== section.id))} />)}
          </ol>
        </SortableContext>
        {props.sections.length === 0 && <EmptyState><strong>Start with a section</strong><p>Add a warm-up, strength block, or workout to give movements a place to land.</p><Button onClick={addSection}>Add your first section</Button></EmptyState>}
        <div className="board-save-row">
          <label>Save layout as<input value={layoutName} onChange={event => setLayoutName(event.target.value)} maxLength={80} placeholder="Standard" /></label>
          <button type="button" className="button button-outline" onClick={() => { if (layoutName.trim()) props.onSaveLayout?.(layoutName.trim()); }}>Save layout</button>
          <Button onClick={props.onSave} disabled={props.saving}>{props.saveLabel ?? "Save draft"}</Button>
        </div>
        {props.notice && <Toast tone={props.notice.tone}>{props.notice.message}</Toast>}
      </section>
      <aside className="library-panel" aria-label="Movement library">
        <p className="board-kicker">YOUR BOX CATALOG</p><h2>Movement library</h2><p className="library-hint">Drag into a section or choose a destination and add.</p>
        {props.onCreateExercise && <ExerciseCreateForm onCreate={props.onCreateExercise} compact />}
        <label>Add to section<select value={selectedSection} onChange={event => setTargetSection(event.target.value)}><option value="">Choose a section</option>{props.sections.map(section => <option key={section.id} value={section.id}>{section.name}</option>)}</select></label>
        <label>Search<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Squat, row, muscle-up" /></label>
        <label>Category
          <select value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {movementCategories.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <ul className="library-list">
          {visible.map(movement => <LibraryRow key={movement.id} movement={movement} canAdd={Boolean(selectedSection)} onAdd={() => props.onChange(addLibraryMovement(props.sections, selectedSection, movement))} />)}
        </ul>
        {visible.length === 0 && <p>No movements match that search.</p>}
      </aside>
    </DndContext>
  </div>;
}

function SectionCard({ section, index, library, onChange, onRemove }: {
  section: BoardSection; index: number; library: LibraryMovement[]; onChange: (section: BoardSection) => void; onRemove: () => void;
}) {
  const sortable = useSortable({ id: section.id });
  const style = { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition };
  return <li
    ref={sortable.setNodeRef}
    style={style}
    className={`section-card ${sortable.isDragging ? "is-dragging" : ""} ${sortable.isOver ? "is-over" : ""}`}
  >
    <div className="section-card-head">
      <button type="button" className="drag-handle" aria-label={`Reorder ${section.name}`} {...sortable.attributes} {...sortable.listeners}>{index + 1}</button>
      <input aria-label="Section name" value={section.name} onChange={event => onChange({ ...section, name: event.target.value })} maxLength={80} />
      <button type="button" className="text-button" onClick={onRemove}>Remove</button>
    </div>
    <div className="section-card-meta">
      <label>Workout pattern
        <select value={section.format} onChange={event => { const kind = event.target.value; onChange(["FOR_TIME", "EMOM", "AMRAP", "FIND_1RM"].includes(kind) ? setWodPattern(section, kind as WodPattern) : { ...section, format: kind, formatDetails: { kind: kind as WorkoutFormat["kind"] }, variantFormats: {}, scoreType: ["REST", "NOTES"].includes(kind) ? "NONE" : section.scoreType }); }}>
          {sectionFormats.map(format => <option key={format.id} value={format.id}>{format.label}</option>)}
          <option value="FIND_1RM">Find 1RM</option>
        </select>
      </label>
    </div>
    {section.format === "AMRAP" ? <div className="section-card-meta"><label>AMRAP duration (minutes)<input aria-label={`AMRAP minutes for ${section.name}`} type="number" min="1" step="any" value={section.formatDetails?.durationSeconds ? section.formatDetails.durationSeconds / 60 : ""} onChange={event => onChange({ ...section, formatDetails: { ...section.formatDetails, kind: "AMRAP", durationSeconds: event.target.value ? Math.round(Number(event.target.value) * 60) : null } })} placeholder="e.g. 12" /></label><label>Rest between rounds (seconds)<input aria-label={`Rest between rounds for ${section.name}`} type="number" min="1" step="1" value={section.formatDetails?.restBetweenRoundsSeconds ?? ""} onChange={event => onChange({ ...section, formatDetails: { ...section.formatDetails, kind: "AMRAP", restBetweenRoundsSeconds: event.target.value ? Number(event.target.value) : null } })} placeholder="60" /></label></div>
      : section.format !== "FIND_1RM" && <FormatEditor format={section.formatDetails ?? { kind: section.format as WorkoutFormat["kind"] }} onChange={formatDetails => onChange({ ...section, formatDetails })} />}
    {section.format === "FOR_TIME" && <label className="wod-scheme">Rep ladder (optional)<input aria-label={`Rep ladder for ${section.name}`} value={section.repSchemeText ?? section.formatDetails?.repScheme?.join("-") ?? ""} onChange={event => onChange(setRepScheme(section, event.target.value))} placeholder="21-15-9" /><small>Shared rounds: complete each movement in order at 21 reps, then 15, then 9.</small></label>}
    {section.format === "EMOM" && <p className="wod-guidance">All movements repeat every interval. Enter the interval length and total number of intervals above.</p>}
    {section.format === "FIND_1RM" && <p className="wod-guidance">Work up to one heavy rep. The athlete records the heaviest successful load.</p>}
    {section.format === "SETS_AND_REPS" && <label className="section-reps">Reps for this section<input aria-label={`Reps for ${section.name}`} type="number" min="1" step="1" value={section.reps ?? ""} onChange={event => onChange(setSectionReps(section, event.target.value))} placeholder="e.g. 8" /><small>Applies to the RX prescription of every movement in this section. Edit Scaled and RX+ below.</small></label>}
    <details className="section-advanced"><summary>More section options</summary>
    <label>Time cap (seconds)<input inputMode="numeric" value={section.timeCapSeconds} onChange={event => onChange({ ...section, timeCapSeconds: event.target.value })} /></label>
    <label>Time slot<input value={section.timeSlot} onChange={event => onChange({ ...section, timeSlot: event.target.value })} maxLength={40} placeholder="06:00" /></label>
    <label>Purpose<select value={section.intent ?? "ACCESSORY"} onChange={event => onChange({ ...section, intent: event.target.value, scoreType: ["WARM_UP", "COOLDOWN"].includes(event.target.value) ? "NONE" : section.scoreType })}>{["WARM_UP", "STRENGTH", "SKILL", "CONDITIONING", "COOLDOWN", "ACCESSORY"].map(intent => <option key={intent}>{intent}</option>)}</select></label>
    <ScoreField label="Score"><select value={section.scoreType ?? "NONE"} disabled={["NOTES", "REST"].includes(section.format)} onChange={event => onChange({ ...section, scoreType: event.target.value })}>{["NONE", "TIME", "ROUNDS_AND_REPS", "LOAD"].map(type => <option key={type}>{type}</option>)}</select></ScoreField>
    <label>Coaching notes<textarea value={section.instructions ?? ""} onChange={event => onChange({ ...section, instructions: event.target.value })} /></label>
    <details><summary>Variant timing and rest</summary>{editorVariants.map(variant => <fieldset key={variant}><legend>{variant === "RX_PLUS" ? "RX+" : variant}</legend><label><input type="checkbox" checked={!!section.variantFormats?.[variant]} onChange={event => { const variantFormats = { ...section.variantFormats }; if (event.target.checked) variantFormats[variant] = structuredClone(section.formatDetails ?? { kind: section.format as WorkoutFormat["kind"] }); else delete variantFormats[variant]; onChange({ ...section, variantFormats }); }} />Use separate timing</label>{section.variantFormats?.[variant] && <FormatEditor format={section.variantFormats[variant]} onChange={format => onChange({ ...section, variantFormats: { ...section.variantFormats, [variant]: format } })} />}</fieldset>)}</details>
    </details>
    <label className="wod-add-movement">Add movement<select value="" onChange={event => { const selected = library.find(item => item.id === event.target.value); if (selected) { const movement = { id: newEditorId(), exerciseId: selected.id, name: selected.name }; const withReps = section.format === "SETS_AND_REPS" && section.reps ? setMovementReps(movement, section.reps) : movement; onChange({ ...section, movements: [...section.movements, prepareWodMovement(section, withReps)] }); } }}><option value="">Choose from library</option>{library.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <WodPreview section={section} />
    <SortableContext items={section.movements.map(movement => movement.id)} strategy={verticalListSortingStrategy}>
      <ul className="movement-list">
        {section.movements.map(movement => <MovementRow key={movement.id} movement={movement} section={section} library={library} onChange={next => onChange({ ...section, movements: section.movements.map(item => item.id === movement.id ? next : item) })} onRemove={() => onChange({
          ...section, movements: section.movements.filter(item => item.id !== movement.id),
        })} />)}
      </ul>
    </SortableContext>
    {section.movements.length === 0 && <p className="section-empty">Drop movements here.</p>}
  </li>;
}

function FormatEditor({ format, onChange }: { format: WorkoutFormat; onChange: (format: WorkoutFormat) => void }) {
  const fields: NumberField[] = workoutFormats[format.kind]?.fields ?? [];
  return <div className="section-card-meta">{fields.map(field => <label key={field.key}>{field.label}<input type="number" min="1" step="1" value={format[field.key] ?? ""} onChange={event => onChange({ ...format, [field.key]: event.target.value === "" ? null : Number(event.target.value) })} /></label>)}</div>;
}

function configuredTargetLabel(target: MovementTarget) {
  return target.value.trim() ? targetLabel(target) : "Not configured";
}

function PrescriptionSummary({ movement }: { movement: BoardMovement }) {
  const columns = [
    { key: "RX", label: "RX" },
    { key: "SCALED", label: "Scaled" },
    ...(movement.variants?.BEGINNER || movement.variantDetails?.BEGINNER ? [{ key: "BEGINNER", label: "Beginner (legacy)" }] : []),
    { key: "RX_PLUS", label: "RX+" },
  ];
  return <dl
    className="prescription-summary"
    style={{ ["--prescription-columns" as string]: String(columns.length) }}
    aria-label={`Prescriptions for ${movement.name}`}
  >
    {columns.map(({ key, label }) => {
      const detail = movement.variantDetails?.[key];
      const targets = movement.variants?.[key];
      return <div key={key}>
        <dt>{label}</dt>
        <dd>
          {detail && detail.movementName !== movement.name && <strong>{detail.movementName}</strong>}
          {detail?.setGroups.length ? <ul>
            {detail.setGroups.map(group => <li key={group.id}>
              {group.sets > 1 && `${group.sets} sets · `}
              {group.targets.length ? group.targets.map(configuredTargetLabel).join(" + ") : "Not configured"}
              {group.restSeconds ? ` · Rest ${group.restSeconds}s` : ""}
            </li>)}
          </ul> : targets?.length ? targets.map(configuredTargetLabel).join(" + ") : <span>Not configured</span>}
          {detail?.notes?.trim() && <p className="prescription-notes">{detail.notes.trim()}</p>}
        </dd>
      </div>;
    })}
  </dl>;
}

function MovementRow({ movement, section, library, onChange, onRemove }: { movement: BoardMovement; section: BoardSection; library: LibraryMovement[]; onChange: (movement: BoardMovement) => void; onRemove: () => void }) {
  const sortable = useSortable({ id: movement.id });
  const style = { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition };
  const libraryEntry = library.find(item => item.id === movement.exerciseId);
  const quantity = rxQuantity(movement);
  const quantityKind = (quantity?.kind ?? defaultQuantityKind(libraryEntry?.defaultMeasure)) as QuantityKind;
  const load = rxLoad(movement);
  const [showLoad, setShowLoad] = useState(libraryEntry?.defaultMeasure === "WEIGHT" || Boolean(load));
  const scheme = schemeFor(section);
  const isWod = ["FOR_TIME", "EMOM", "AMRAP", "FIND_1RM"].includes(section.format);
  function update(variant: string, detail: VariantDetail) {
    onChange({ ...movement, variants: { ...movement.variants, [variant]: detail.setGroups.flatMap(group => group.targets) }, variantDetails: { ...movement.variantDetails, [variant]: detail } });
  }
  return <li ref={sortable.setNodeRef} style={style} className={`movement-editor ${sortable.isOver ? "is-over" : ""}`}>
    <div className="movement-row"><button type="button" className="drag-handle" aria-label={`Reorder ${movement.name}`} {...sortable.attributes} {...sortable.listeners}>::</button><strong>{movement.name}</strong><button type="button" className="text-button" onClick={onRemove}>Remove</button></div>
    <PrescriptionSummary movement={movement} />
    {isWod && <div className="wod-movement-fields">
      {section.format === "FIND_1RM" ? <span className="wod-fixed-target">1 rep · record heaviest successful load</span>
        : section.format === "FOR_TIME" && scheme.length > 0 ? <span className="wod-fixed-target">{scheme.join("–")} reps</span>
          : <><label>Amount<input aria-label={`Amount for ${movement.name}`} type="number" min="1" step={quantityKind === "DISTANCE" ? "any" : "1"} value={quantity?.value ?? ""} onChange={event => onChange(setRxQuantity(movement, quantityKind, event.target.value, quantity?.unit ?? "METERS"))} placeholder="e.g. 10" /></label><label>Measure<select aria-label={`Measure for ${movement.name}`} value={quantityKind} onChange={event => onChange(setRxQuantity(movement, event.target.value as QuantityKind, quantity?.value ?? "", event.target.value === "DISTANCE" ? "METERS" : undefined))}><option value="REPETITIONS">Reps</option><option value="DISTANCE">Distance</option><option value="CALORIES">Calories</option><option value="DURATION">Seconds</option></select></label>{quantityKind === "DISTANCE" && <label>Unit<select aria-label={`Distance unit for ${movement.name}`} value={quantity?.unit ?? "METERS"} onChange={event => onChange(setRxQuantity(movement, "DISTANCE", quantity?.value ?? "", event.target.value))}><option value="METERS">Meters</option><option value="KILOMETERS">Kilometers</option></select></label>}</>}
      {section.format !== "FIND_1RM" && (showLoad || load ? <><label>Men's load<input aria-label={`Men's load for ${movement.name}`} type="number" min="0.01" step="any" value={load?.value ?? ""} onChange={event => onChange(setRxLoad(movement, event.target.value, load?.femaleValue ?? "", load?.unit ?? "KILOGRAMS"))} placeholder="43" /></label><label>Women's load<input aria-label={`Women's load for ${movement.name}`} type="number" min="0.01" step="any" value={load?.femaleValue ?? ""} onChange={event => onChange(setRxLoad(movement, load?.value ?? "", event.target.value, load?.unit ?? "KILOGRAMS"))} placeholder="23" /></label><label>Load unit<select aria-label={`Load unit for ${movement.name}`} value={load?.unit ?? "KILOGRAMS"} onChange={event => onChange(setRxLoad(movement, load?.value ?? "", load?.femaleValue ?? "", event.target.value))}><option value="KILOGRAMS">kg</option><option value="POUNDS">lb</option></select></label></> : <button type="button" className="text-button" onClick={() => setShowLoad(true)}>+ Add load</button>)}
    </div>}
    <details className="wod-advanced"><summary>Advanced prescriptions and variants</summary>
    <div className="variant-editor-grid">{[...editorVariants, ...Object.keys(movement.variants ?? {}).filter(key => !editorVariants.includes(key as typeof editorVariants[number]))].map(variant => {
      const detail = movement.variantDetails?.[variant] ?? { exerciseId: movement.exerciseId, movementName: movement.name, setGroups: [{ id: `${movement.id}-${variant}`, sets: 1, targets: movement.variants?.[variant] ?? [{ kind: "REPETITIONS", value: "1" }] }] };
      return <fieldset key={variant}><legend>{variant === "RX_PLUS" ? "RX+" : variant}{variant === "BEGINNER" ? " (legacy)" : ""}</legend>
        {!movement.variants?.[variant] && <button type="button" onClick={() => update(variant, detail)}>Configure {variant === "RX_PLUS" ? "RX+" : variant}</button>}
        <label>Movement<select value={detail.exerciseId} onChange={event => { const chosen = library.find(item => item.id === event.target.value); if (chosen) update(variant, { ...detail, exerciseId: chosen.id, movementName: chosen.name, setGroups: detail.setGroups.map(group => ({ ...group, targets: group.targets.map(target => target.kind === "PERCENTAGE_1RM" ? { ...target, exerciseId: chosen.id } : target) })) }); }}><option value={detail.exerciseId}>{detail.movementName}</option>{library.filter(item => item.id !== detail.exerciseId).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Variant notes<textarea value={detail.notes ?? ""} onChange={event => update(variant, { ...detail, notes: event.target.value })} /></label>
        {detail.setGroups.map((group, index) => <fieldset key={group.id}><legend>Group {index + 1}</legend><label>Sets<input type="number" min="1" value={group.sets} onChange={event => update(variant, { ...detail, setGroups: detail.setGroups.map(item => item.id === group.id ? { ...item, sets: Number(event.target.value) } : item) })} /></label>
          {group.targets.map((target, targetIndex) => <TargetEditor key={targetIndex} target={target} exerciseId={detail.exerciseId} onChange={next => update(variant, { ...detail, setGroups: detail.setGroups.map(item => item.id === group.id ? { ...item, targets: item.targets.map((value, i) => i === targetIndex ? next : value) } : item) })} onRemove={() => update(variant, { ...detail, setGroups: detail.setGroups.map(item => item.id === group.id ? { ...item, targets: item.targets.filter((_, i) => i !== targetIndex) } : item) })} />)}
          <button type="button" onClick={() => update(variant, { ...detail, setGroups: detail.setGroups.map(item => item.id === group.id ? { ...item, targets: [...item.targets, { kind: "LOAD", value: "1", unit: "KILOGRAMS" }] } : item) })}>Add target or load</button>
          <label>Rest after group (seconds)<input type="number" min="1" value={group.restSeconds ?? ""} onChange={event => update(variant, { ...detail, setGroups: detail.setGroups.map(item => item.id === group.id ? { ...item, restSeconds: event.target.value ? Number(event.target.value) : null } : item) })} /></label>
          <button type="button" disabled={index === 0} onClick={() => update(variant, { ...detail, setGroups: moveItem(detail.setGroups, index, -1) })}>Move group up</button><button type="button" disabled={index === detail.setGroups.length - 1} onClick={() => update(variant, { ...detail, setGroups: moveItem(detail.setGroups, index, 1) })}>Move group down</button><button type="button" disabled={detail.setGroups.length === 1} onClick={() => update(variant, { ...detail, setGroups: detail.setGroups.filter(item => item.id !== group.id) })}>Remove group</button>
        </fieldset>)}
        <button type="button" onClick={() => update(variant, { ...detail, setGroups: [...detail.setGroups, { id: newEditorId(), sets: 1, targets: [{ kind: "REPETITIONS", value: "1" }] }] })}>Add set group</button>
      </fieldset>;
    })}</div>
    </details>
  </li>;
}

function schemeFor(section: BoardSection): number[] {
  try { return parseRepScheme(section.repSchemeText ?? section.formatDetails?.repScheme?.join("-") ?? ""); }
  catch { return []; }
}

function WodPreview({ section }: { section: BoardSection }) {
  if (!["FOR_TIME", "EMOM", "AMRAP", "FIND_1RM"].includes(section.format) || section.movements.length === 0) return null;
  const scheme = schemeFor(section);
  const timing = section.format === "FOR_TIME" ? (scheme.length ? `${scheme.join("–")} · For time` : "For time")
    : section.format === "EMOM" ? `Every ${section.formatDetails?.intervalSeconds ?? "?"}s × ${section.formatDetails?.intervalCount ?? "?"} intervals`
      : section.format === "AMRAP" ? `AMRAP ${section.formatDetails?.durationSeconds ? Math.round(section.formatDetails.durationSeconds / 60) : "?"} min${section.formatDetails?.restBetweenRoundsSeconds ? ` · rest ${section.formatDetails.restBetweenRoundsSeconds}s between rounds` : ""}`
        : "Find 1RM";
  return <div className="wod-preview"><p className="board-kicker">WOD PREVIEW</p><strong>{timing}</strong><ol>{section.movements.map(movement => {
    const quantity = rxQuantity(movement); const load = rxLoad(movement);
    const amount = section.format === "FIND_1RM" || scheme.length ? "" : quantity ? ` · ${quantity.value} ${quantity.kind === "DISTANCE" ? quantity.unit === "KILOMETERS" ? "km" : "m" : quantity.kind === "DURATION" ? "s" : quantity.kind === "CALORIES" ? "cal" : "reps"}` : "";
    const weight = load?.value ? ` · ${load.value}${load.femaleValue ? `/${load.femaleValue}` : ""} ${load.unit === "POUNDS" ? "lb" : "kg"}` : "";
    return <li key={movement.id}>{movement.name}{amount}{weight}</li>;
  })}</ol></div>;
}
function TargetEditor({ target, exerciseId, onChange, onRemove }: { target: MovementTarget; exerciseId: string; onChange: (target: MovementTarget) => void; onRemove: () => void }) {
  return <div className="target-editor"><label>Target<select value={target.kind} onChange={event => onChange({ kind: event.target.value, value: target.value, ...(event.target.value === "LOAD" ? { unit: "KILOGRAMS" } : event.target.value === "DISTANCE" ? { unit: "METERS" } : event.target.value === "PERCENTAGE_1RM" ? { exerciseId } : {}) })}>{["REPETITIONS", "DISTANCE", "CALORIES", "DURATION", "LOAD", "PERCENTAGE_1RM"].map(kind => <option key={kind}>{kind}</option>)}</select></label><label>{target.kind === "PERCENTAGE_1RM" ? "% of matching exercise 1RM" : "Amount"}<input type="number" min="0.01" step={target.kind === "REPETITIONS" || target.kind === "CALORIES" || target.kind === "DURATION" ? "1" : "any"} value={target.value} onChange={event => onChange({ ...target, value: event.target.value })} /></label>
    {["LOAD", "DISTANCE"].includes(target.kind) && <label>Unit<select value={target.unit ?? ""} onChange={event => onChange({ ...target, unit: event.target.value })}>{(target.kind === "LOAD" ? ["KILOGRAMS", "POUNDS"] : ["METERS", "KILOMETERS"]).map(unit => <option key={unit}>{unit}</option>)}</select></label>}
    {target.kind === "LOAD" && <label>Women's load (optional; amount above is men's)<input type="number" min="0.01" step="any" value={target.femaleValue ?? ""} onChange={event => onChange({ ...target, femaleValue: event.target.value || null })} /></label>}<button type="button" onClick={onRemove}>Remove target</button>
  </div>;
}

function LibraryRow({ movement, canAdd, onAdd }: { movement: LibraryMovement; canAdd: boolean; onAdd: () => void }) {
  const draggable = useDraggable({ id: `library:${movement.id}` });
  const style = { transform: CSS.Translate.toString(draggable.transform) };
  return <li ref={draggable.setNodeRef} style={style} className="library-row">
    <button type="button" className="library-drag" aria-label={`Drag ${movement.name}`} {...draggable.attributes} {...draggable.listeners}>
      <strong>{movement.name}</strong>
      <span>{movement.category}{movement.defaultMeasure ? ` · ${movement.defaultMeasure.toLowerCase()}` : ""}</span>
    </button>
    <button type="button" className="library-add" onClick={onAdd} disabled={!canAdd} aria-label={`Add ${movement.name} to selected section`}>+ Add</button>
  </li>;
}

export function DayCards({ title, sections, visibility }: { title: string; sections: BoardSection[]; visibility?: string }) {
  return <article className="day-board" aria-label={title}>
    <header className="day-board-head"><h2>{title}</h2>{visibility === "PRIVATE" && <StatusPill tone="private">Private</StatusPill>}</header>
    <ol className="day-card-list">
      {sections.map(section => <li key={section.id} className="day-card">
        <div><p>{section.format.replaceAll("_", " ")}</p><h3>{section.name}</h3></div>
        <span>{section.timeSlot || (section.timeCapSeconds ? `${section.timeCapSeconds}s` : "Open")}</span>
        <BlockPrescription block={{ id: section.id, title: section.name, intent: section.intent ?? "ACCESSORY", format: section.formatDetails ?? { kind: section.format as WorkoutFormat["kind"] }, scoreType: section.scoreType, instructions: section.instructions, variantFormats: section.variantFormats, benchmarkName: section.benchmarkName, movements: section.movements.map(move => ({ exerciseId: move.exerciseId, movementName: move.name, variants: move.variants ?? {}, variantDetails: move.variantDetails })) }} />
      </li>)}
    </ol>
  </article>;
}
