import { TextField, Toast } from "./workspace-components";
import { useState, type FormEvent } from "react";
import { movementCategories } from "./board-model";

export type NewExercise = { name: string; category: string; defaultMeasure: string };

export default function ExerciseCreateForm({ onCreate, compact = false }: { onCreate: (input: NewExercise) => Promise<void>; compact?: boolean }) {
  const [open, setOpen] = useState(!compact);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [defaultMeasure, setDefaultMeasure] = useState("REPS");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !category) { setMessage("Enter a name and category."); return; }
    setBusy(true); setMessage("");
    try {
      await onCreate({ name: name.trim(), category, defaultMeasure });
      setName(""); setCategory(""); setMessage("Movement added to your library.");
      if (compact) setOpen(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Movement could not be added.");
    } finally { setBusy(false); }
  }
  return <div className={`exercise-create ${compact ? "is-compact" : ""}`}>
    {compact && <button type="button" className="button button-outline" onClick={() => setOpen(value => !value)} aria-expanded={open}>{open ? "Close form" : "+ New movement"}</button>}
    {open && <form onSubmit={event => void submit(event)}><h3>Add a movement</h3><TextField label="Movement name" value={name} onChange={event => setName(event.target.value)} maxLength={120} required placeholder="e.g. Front squat" /><label>Category<select value={category} onChange={event => setCategory(event.target.value)} required><option value="">Choose category</option>{movementCategories.map(item => <option key={item} value={item}>{item}</option>)}</select></label><label>Default measure<select value={defaultMeasure} onChange={event => setDefaultMeasure(event.target.value)}><option value="REPS">Reps</option><option value="WEIGHT">Weight</option><option value="TIME">Time</option><option value="DISTANCE">Distance</option><option value="CALORIES">Calories</option></select></label><button className="button button-dark" disabled={busy}>{busy ? "Adding…" : "Add to library"}</button></form>}
    {message && <Toast tone={message.startsWith("Movement added") ? "status" : "error"}>{message}</Toast>}
  </div>;
}
