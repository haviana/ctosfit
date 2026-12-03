import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createApiClient } from "./api-client";
import { createAuthService, type AuthSession } from "./auth";
import type { ShellView } from "./AppShell";
import InviteManager from "./InviteManager";
import { LibrarySurface, ProgramSurface, TodaySurface, workoutBlocks, blocksToSections, formatPayload, positive } from "./WorkoutSurfaces";
import type { BoardSection } from "./board-model";
import {
  BlockPrescription, readResultMetricId, ResultMovementField, type WorkoutBlock,
} from "./workout-prescription";

type Exercise = { id: string; name: string; category: string; equipment: string[]; defaultMeasure?: string | null };
type DayLayout = { id: string; name: string; sections: { name: string; format: { kind: string } | null; timeCapSeconds: number | null; timeSlot: string | null }[] };
type BoxAthlete = { userId: string; email: string | null; displayName: string | null; role: string };
type Draft = { id: string; title: string; version: number; blocks: WorkoutBlock[]; visibility?: "BOX" | "PRIVATE"; assignedAthleteIds?: string[] };
type Publication = { id: string; title: string; workoutId: string; version: number; scheduledFor: string; publishedAt: string; blocks: WorkoutBlock[]; visibility?: string };
type Result = { id: string; publicationId: string; metricId: string; prescriptionId: string; submittedAt: string; score: { type: string; amount?: number; unit?: string; elapsedSeconds?: number; timeOutcome?: string; reps?: number; rounds?: number; additionalReps?: number; calories?: number; completionStatus?: string } };
type Best = { metricId: string; prescriptionId: string; resultId: string; achievedAt: string; score: Result["score"] };
type Membership = { id: string; userId: string; boxId: string; role: Role; status: "ACTIVE" | "INACTIVE" };
export type Role = "BOX_OWNER" | "COACH" | "ATHLETE";

const today = () => new Date().toISOString().slice(0, 10);

function parseError(error: unknown) { return error instanceof Error ? error.message : "Something went wrong."; }

function layoutToTemplate(layout: DayLayout): { id: string; name: string; sections: BoardSection[] } {
  return {
    id: layout.id,
    name: layout.name,
    sections: layout.sections.map((section, index) => ({
      id: `${layout.id}-${index}`,
      name: section.name,
      format: section.format?.kind ?? "NOTES",
      timeCapSeconds: section.timeCapSeconds ? String(section.timeCapSeconds) : "",
      timeSlot: section.timeSlot ?? "",
      movements: [],
    })),
  };
}

export default function AuthenticatedWorkspace({ initialRole = "COACH", lockRole = false, view = "account" }: { initialRole?: Role; lockRole?: boolean; view?: ShellView }) {
  const auth = useMemo(() => createAuthService(), []);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [boxId, setBoxId] = useState(() => sessionStorage.getItem("ctosfit.selectedBox") ?? "");
  const [selectedRole, setSelectedRole] = useState<Role>(initialRole);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const boxCreation = useRef<AbortController | null>(null);
  const invalidateSession = useCallback(() => {
    boxCreation.current?.abort();
    auth.logout();
    setSession(null);
    setDrafts([]);
    setBusy(false);
    setError("Your session expired. Sign in again.");
  }, [auth]);
  useEffect(() => setSelectedRole(initialRole), [initialRole]);
  useEffect(() => {
    let cancelled = false;
    auth.restore().then(restored => {
      if (!cancelled && restored) { setSession(restored); setError(""); }
    }).catch((reason: unknown) => { if (!cancelled) setError(parseError(reason)); });
    return () => { cancelled = true; };
  }, [auth]);
  useEffect(() => {
    if (!session) return;
    const remaining = session.expiresAt - Date.now();
    if (remaining <= 0) { invalidateSession(); return; }
    const timeout = window.setTimeout(invalidateSession, remaining);
    return () => window.clearTimeout(timeout);
  }, [invalidateSession, session]);

  async function signIn(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const form = event ? new FormData(event.currentTarget) : null;
    setError("");
    setBusy(true);
    try {
      const next = await auth.login({ email: String(form?.get("email") ?? ""), password: String(form?.get("password") ?? "") });
      setSession(next);
    } catch (reason) { setError(parseError(reason)); }
    finally { setBusy(false); }
  }
  function signOut() { boxCreation.current?.abort(); auth.logout(); setSession(null); setDrafts([]); setBusy(false); setError(""); }
  function changeBox(value: string) {
    if (value === boxId) return;
    boxCreation.current?.abort();
    setDrafts([]);
    setError("");
    setBusy(false);
    setBoxId(value);
    sessionStorage.setItem("ctosfit.selectedBox", value);
  }

  async function createBox(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    const form = new FormData(event.currentTarget);
    boxCreation.current?.abort();
    const request = new AbortController();
    boxCreation.current = request;
    setError(""); setBusy(true);
    try {
      const client = createApiClient({
        apiUrl: auth.apiUrl, accessToken: session.accessToken,
        onUnauthorized: () => { if (!request.signal.aborted) invalidateSession(); },
      });
      const created = await client.request<{ id: string }>("/api/boxes", {
        method: "POST",
        body: JSON.stringify({ name: String(form.get("boxName")), timeZone: String(form.get("timeZone")) }),
        signal: request.signal,
      });
      if (!request.signal.aborted) {
        changeBox(created.id);
        setSelectedRole("BOX_OWNER");
      }
    } catch (reason) {
      if (!request.signal.aborted) setError(parseError(reason));
    } finally {
      if (boxCreation.current === request) {
        boxCreation.current = null;
        setBusy(false);
      }
    }
  }

  if (!session && view === "today") return <TodaySurface title="Monday" />;
  if (!session && view === "library") return <LibrarySurface />;
  if (!session && view === "program") return <ProgramSurface />;

  return <section className="connected-section" id="member-workspace">
    <div className="connected-heading"><div><p className="eyebrow"><span className="eyebrow-line" /> MEMBER WORKSPACE</p><h2>Your box,<br /><em>in the flow.</em></h2><p>Sign in to work with your box’s live workouts and results. Access is checked against your active membership.</p></div>
      {session && <button className="button button-outline" onClick={signOut}>Sign out</button>}
    </div>
    {!lockRole && <nav className="workspace-entry-links" aria-label="Open a workspace">
      <a className="button button-outline" href="/coach">Coach workspace</a>
      <a className="button button-outline" href="/athlete">Athlete workspace</a>
    </nav>}
    {auth.mode === "oidc" && !auth.isConfigured() && <div className="connected-card"><h3>Sign-in needs setup</h3><p>Configure the OIDC issuer and client ID in <code>web/.env.local</code>. See the local development guide.</p></div>}
    {auth.mode === "oidc" && auth.isConfigured() && !session && <div className="connected-card auth-card"><div><span className="connected-icon">↗</span><h3>Sign in to your box</h3><p>Continue with your organization’s identity provider. The public demo remains available without an account.</p></div><button className="button button-dark" onClick={() => void signIn()}>Continue with secure sign-in <span aria-hidden="true">↗</span></button></div>}
    {auth.mode === "local" && !session && <div className="connected-card auth-card"><div><span className="connected-icon">↗</span><h3>Sign in to your box</h3><p>Use the email and password for your Ctosfit account. There is no open registration; an owner or coach sends you an invite.</p></div><form className="workspace-form" onSubmit={event => void signIn(event)}><label>Email<input name="email" type="email" required autoComplete="username" /></label><label>Password<input name="password" type="password" required autoComplete="current-password" /></label><button className="button button-dark" disabled={busy} type="submit">Sign in</button></form></div>}
    {session && <>
      <div className="connected-toolbar"><label>Box ID<input value={boxId} onChange={event => changeBox(event.target.value)} placeholder="Paste your box ID" spellCheck={false} /></label>{!lockRole && <label>Workspace<select value={selectedRole} onChange={event => setSelectedRole(event.target.value as Role)}><option value="BOX_OWNER">Box owner</option><option value="COACH">Coach</option><option value="ATHLETE">Athlete</option></select></label>}<span className="connected-session">Signed in · token held for this tab</span></div>
      {!boxId && (lockRole
        ? <div className="connected-card"><h3>Select your box</h3><p>Enter a box ID above. Your active membership determines which actions the API allows in this workspace.</p></div>
        : <div className="connected-onboarding"><div><p className="demo-overline">GET STARTED</p><h3>Create your box</h3><p>Creating a box makes your signed-in account its first owner. Coaches and athletes can instead enter an existing box ID supplied by an owner.</p></div><form className="workspace-form" onSubmit={event => void createBox(event)}><label>Box name<input name="boxName" required maxLength={120} /></label><label>Time zone<input name="timeZone" required defaultValue={Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"} /></label><button className="button button-dark" disabled={busy}>Create box</button></form></div>)}
      {session.user && (session.user.roles.includes("BOX_OWNER") || session.user.roles.includes("COACH")) && <InviteManager apiUrl={auth.apiUrl} accessToken={session.accessToken} roles={session.user.roles} />}
      {boxId && <Workspace key={`${session.expiresAt}:${boxId}:${selectedRole}:${view}`} apiUrl={auth.apiUrl} session={session} boxId={boxId} role={selectedRole} view={view} onUnauthorized={invalidateSession} drafts={drafts} onDraftCreated={draft => setDrafts(items => [draft, ...items])} />}
    </>}
    {error && <div className="connected-error" role="alert">{error}</div>}
  </section>;
}

function Workspace({ apiUrl, session, boxId, role, view, onUnauthorized, onDraftCreated }: {
  apiUrl: string; session: AuthSession; boxId: string; role: Role; view: ShellView;
  onUnauthorized: () => void; drafts: Draft[]; onDraftCreated: (draft: Draft) => void;
}) {
  const [drafts, setStoredDrafts] = useState<Draft[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [layouts, setLayouts] = useState<DayLayout[]>([]);
  const [athletes, setAthletes] = useState<BoxAthlete[]>([]);
  const [error, onError] = useState("");
  const [busy, setBusy] = useState(false);
  const [schedule, setSchedule] = useState<Publication[]>([]);
  const [history, setHistory] = useState<Result[]>([]);
  const [bests, setBests] = useState<Best[]>([]);
  const [date, setDate] = useState(today());
  const currentDate = useRef(date);
  const [selectedPublication, setSelectedPublication] = useState("");
  const requestSequence = useRef(0);
  const mounted = useRef(true);
  const currentPublication = schedule.find(item => item.id === selectedPublication) ?? schedule[0];
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; requestSequence.current += 1; };
  }, []);
  const setContextError = useCallback((value: string) => { if (mounted.current) onError(value); }, [onError]);
  const setContextBusy = useCallback((value: boolean) => { if (mounted.current) setBusy(value); }, [setBusy]);
  const client = useMemo(() => createApiClient({
    apiUrl, accessToken: session.accessToken, boxId,
    onUnauthorized: () => { if (mounted.current) onUnauthorized(); },
  }), [apiUrl, boxId, onUnauthorized, session.accessToken]);
  const actions = useMemo(() => ({
    async call<T>(path: string, init?: RequestInit) {
      if (!mounted.current) throw new Error("Workspace changed.");
      return client.request<T>(path, init);
    },
  }), [client]);
  async function load() {
    if (!mounted.current) return;
    const requestId = ++requestSequence.current;
    setContextError(""); setContextBusy(true);
    try {
      if (role === "COACH" || role === "BOX_OWNER") {
        const [loadedExercises, loadedLayouts, loadedAthletes, loadedDrafts] = await Promise.all([
          actions.call<Exercise[]>("/api/coaches/exercises"),
          actions.call<DayLayout[]>("/api/coaches/day-layouts"),
          actions.call<BoxAthlete[]>("/api/coaches/members"),
          actions.call<Draft[]>("/api/coaches/workouts"),
        ]);
        if (mounted.current && requestId === requestSequence.current) {
          setExercises(loadedExercises);
          setLayouts(loadedLayouts);
          setAthletes(loadedAthletes);
          setStoredDrafts(loadedDrafts);
        }
      }
      else {
        const [workouts, results, records, library] = await Promise.all([
          actions.call<Publication[]>(`/api/athletes/workouts?date=${encodeURIComponent(currentDate.current)}`),
          actions.call<Result[]>("/api/athletes/results"),
          actions.call<Best[]>("/api/athletes/personal-bests"),
          view === "library" ? actions.call<Exercise[]>("/api/athletes/exercises") : Promise.resolve([] as Exercise[]),
        ]);
        if (mounted.current && requestId === requestSequence.current) {
          setSchedule(workouts); setHistory(results); setBests(records); setExercises(library);
        }
      }
    } catch (reason) {
      if (mounted.current && requestId === requestSequence.current) setContextError(parseError(reason));
    } finally {
      if (mounted.current && requestId === requestSequence.current) setContextBusy(false);
    }
  }
  useEffect(() => { void load(); }, [role, boxId, date, view]);
  const feedback = error && <div className="connected-error" role="alert">{error}</div>;
  if (role === "BOX_OWNER" && view === "account") return <><OwnerMemberships actions={actions} onError={setContextError} busy={busy} setBusy={setContextBusy} />{feedback}</>;
  if (role === "COACH" || role === "BOX_OWNER") return <><div className="workspace-card">
    {view === "library" && <><CreateExercise onCreate={async input => {
      const created = await actions.call<Exercise>("/api/coaches/exercises", { method: "POST", body: JSON.stringify(input) });
      if (mounted.current) setExercises(items => [...items, created]);
    }} /><LibrarySurface movements={exercises.map(item => ({ id: item.id, name: item.name, category: item.category, defaultMeasure: item.defaultMeasure }))} /></>}
    {view !== "library" && <><button type="button" className="button button-outline" onClick={() => { setEditing(null); setEditorKey(key => key + 1); }}>New workout</button><ProgramSurface
      key={editorKey}
      initialTitle={editing?.title ?? "New workout"}
      initialVisibility={editing?.visibility ?? "BOX"}
      initialAthleteIds={editing?.assignedAthleteIds ?? []}
      benchmarks={drafts}
      library={exercises.map(item => ({ id: item.id, name: item.name, category: item.category, defaultMeasure: item.defaultMeasure }))}
      initialSections={editing ? blocksToSections(editing.blocks) : []}
      athletes={athletes.map(athlete => ({ userId: athlete.userId, label: athlete.displayName || athlete.email || athlete.userId }))}
      templates={layouts.map(layoutToTemplate)}
      onSaveLayout={async (name, sections) => {
        const created = await actions.call<DayLayout>("/api/coaches/day-layouts", { method: "POST", body: JSON.stringify({ name, sections: sections.map(section => ({ name: section.name, format: formatPayload(section), timeCapSeconds: section.timeCapSeconds ? positive(section.timeCapSeconds, "Time cap") : null, timeSlot: section.timeSlot || null })) }) });
        setLayouts(items => [...items, created]);
      }}
      onSave={async input => {
        const assigned = await actions.call<Draft>(editing ? `/api/coaches/workouts/${editing.id}` : "/api/coaches/workouts", {
          method: editing ? "PUT" : "POST",
          body: JSON.stringify({
            title: input.title, blocks: workoutBlocks(input.sections), expectedVersion: editing?.version,
            audience: { visibility: input.visibility, athleteIds: input.athleteIds },
          }),
        });
        if (mounted.current) {
          setEditing(assigned);
          setStoredDrafts(items => [assigned, ...items.filter(item => item.id !== assigned.id)]);
          onDraftCreated(assigned);
        }
      }}
    /></>}
    <div className="live-list"><h4>Saved drafts and benchmark library</h4><p>Open any saved draft to edit it. Use a named draft as a benchmark copy from the editor. Publishing uses its last saved version.</p>{drafts.length ? drafts.map(item => <div key={item.id}><button type="button" className="button button-outline" onClick={() => {
      void actions.call<Draft>(`/api/coaches/workouts/${item.id}`).then(draft => { if (mounted.current) { setEditing(draft); setEditorKey(key => key + 1); } }).catch(reason => setContextError(parseError(reason)));
    }}>Open {item.title}</button><DraftRow draft={item} actions={actions} onError={setContextError} onBusy={setContextBusy} onPublished={load} /></div>) : <p>Save a workout to keep a draft for this box.</p>}</div>
  </div>{feedback}</>;
  if (view === "library") return <><LibrarySurface movements={exercises.map(item => ({ id: item.id, name: item.name, category: item.category, defaultMeasure: item.defaultMeasure }))} />{feedback}</>;
  return <><div className="workspace-card">
    <div className="workspace-card-heading"><div><p className="demo-overline">ATHLETE TRAINING</p><h3>Today, history and personal bests</h3></div><label className="date-control">Schedule date<input type="date" value={date} onChange={event => {
      currentDate.current = event.target.value;
      requestSequence.current += 1;
      setSchedule([]);
      setSelectedPublication("");
      setDate(event.target.value);
    }} /></label></div>
    <div className="live-list"><h4>Published sessions</h4>{schedule.length ? schedule.map(item => <button className={`publication-choice ${currentPublication?.id === item.id ? "selected" : ""}`} key={item.id} onClick={() => setSelectedPublication(item.id)}><strong>{item.title}</strong><span>Published v{item.version} · {item.scheduledFor}{item.visibility === "PRIVATE" ? " · Private" : ""}</span></button>) : <p>No published workouts are scheduled for this date.</p>}</div>
    {currentPublication && <TodaySurface title={currentPublication.title} visibility={currentPublication.visibility} sections={blocksToSections(currentPublication.blocks)} />}
    {currentPublication && <PublicationCard publication={currentPublication} actions={actions} onError={setContextError} onBusy={setContextBusy} onSaved={load} busy={busy} />}
    <div className="workspace-columns"><div className="live-list"><h4>Workout history</h4>{history.length ? history.map(item => <div className="live-list-row" key={item.id}><strong>{scoreLabel(item.score)}</strong><span>{item.prescriptionId}</span><code>{item.publicationId.slice(0, 8)}</code></div>) : <p>No results yet.</p>}</div><div className="live-list"><h4>Personal bests</h4>{bests.length ? bests.map(item => <div className="live-list-row" key={`${item.metricId}-${item.prescriptionId}`}><strong>{scoreLabel(item.score)}</strong><span>{item.prescriptionId}</span><code>{item.metricId.slice(0, 8)}</code></div>) : <p>Personal bests appear after you log a result.</p>}</div></div>
  </div>{feedback}</>;
}

function OwnerMemberships({ actions, onError, busy, setBusy }: { actions: { call: <T>(path: string, init?: RequestInit) => Promise<T> }; onError: (value: string) => void; busy: boolean; setBusy: (value: boolean) => void }) {
  const [members, setMembers] = useState<Membership[]>([]);
  async function loadMembers() {
    setBusy(true); onError("");
    try { setMembers(await actions.call<Membership[]>("/api/box-owner/memberships")); }
    catch (reason) { onError(parseError(reason)); }
    finally { setBusy(false); }
  }
  useEffect(() => { void loadMembers(); }, []);
  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element); setBusy(true); onError("");
    try {
      await actions.call<Membership>("/api/box-owner/memberships", { method: "POST", body: JSON.stringify({ userId: String(form.get("userId")), role: String(form.get("role")) }) });
      element.reset(); await loadMembers();
    } catch (reason) { onError(parseError(reason)); }
    finally { setBusy(false); }
  }
  async function deactivate(userId: string) {
    setBusy(true); onError("");
    try { await actions.call<Membership>(`/api/box-owner/memberships/${encodeURIComponent(userId)}`, { method: "DELETE" }); await loadMembers(); }
    catch (reason) { onError(parseError(reason)); }
    finally { setBusy(false); }
  }
  async function updateRole(userId: string, role: Role) {
    setBusy(true); onError("");
    try { await actions.call<Membership>(`/api/box-owner/memberships/${encodeURIComponent(userId)}`, { method: "PATCH", body: JSON.stringify({ role }) }); await loadMembers(); }
    catch (reason) { onError(parseError(reason)); }
    finally { setBusy(false); }
  }
  return <div className="workspace-card"><div className="workspace-card-heading"><div><p className="demo-overline">BOX OWNER</p><h3>Memberships</h3><p>Add a coach or athlete by their identity-provider user ID. Roles are enforced by the API for this box.</p></div><button className="button button-outline" onClick={() => void loadMembers()} disabled={busy}>Refresh</button></div>
    <form className="workspace-form membership-form" onSubmit={event => void addMember(event)}><h4>Add or reactivate a member</h4><label>User ID<input name="userId" required /></label><label>Role<select name="role"><option value="COACH">Coach</option><option value="ATHLETE">Athlete</option><option value="BOX_OWNER">Box owner</option></select></label><button className="button button-dark" disabled={busy}>Add membership</button></form>
    <div className="live-list"><h4>Members in this box</h4>{members.length ? members.map(member => <MembershipRow key={member.id} member={member} disabled={busy} onDeactivate={deactivate} onUpdateRole={updateRole} />) : <p>No memberships loaded.</p>}</div>
  </div>;
}

function MembershipRow({ member, disabled, onDeactivate, onUpdateRole }: { member: Membership; disabled: boolean; onDeactivate: (id: string) => Promise<void>; onUpdateRole: (id: string, role: Role) => Promise<void> }) {
  const [role, setRole] = useState<Role>(member.role);
  return <div className="member-row"><div><strong>{member.userId}</strong><small>{member.status}</small></div>{member.status === "ACTIVE" && <><select aria-label={`Role for ${member.userId}`} value={role} onChange={event => setRole(event.target.value as Role)}>{["BOX_OWNER", "COACH", "ATHLETE"].map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select><button type="button" className="subtle-button" disabled={disabled || role === member.role} onClick={() => void onUpdateRole(member.userId, role)}>Save role</button><button type="button" className="subtle-button" disabled={disabled} onClick={() => void onDeactivate(member.userId)}>Deactivate</button></>}</div>;
}

function DraftRow({ draft, actions, onError, onBusy, onPublished }: { draft: Draft; actions: { call: <T>(path: string, init?: RequestInit) => Promise<T> }; onError: (value: string) => void; onBusy: (value: boolean) => void; onPublished: () => Promise<void> }) {
  const [title, setTitle] = useState(draft.title);
  const [savedTitle, setSavedTitle] = useState(draft.title);
  async function rename() {
    onBusy(true); onError("");
    try { await actions.call<Draft>(`/api/coaches/workouts/${draft.id}/title`, { method: "PUT", body: JSON.stringify({ title }) }); setSavedTitle(title.trim()); await onPublished(); }
    catch (reason) { onError(parseError(reason)); }
    finally { onBusy(false); }
  }
  return <div>
    <form className="publish-row" onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      onBusy(true);
      onError("");
      actions.call<Publication>(`/api/coaches/workouts/${draft.id}/publish`, {
        method: "POST", body: JSON.stringify({ scheduledFor: String(form.get("scheduledFor")) }),
      }).then(() => onPublished()).catch(error => onError(parseError(error))).finally(() => onBusy(false));
    }}>
      <label>Draft title<input value={title} onChange={event => setTitle(event.target.value)} maxLength={160} /></label>
      <span>
        <small>Draft v{draft.version} · {draft.blocks.length} blocks</small>
        <button className="subtle-button" type="button" disabled={!title.trim() || title.trim() === savedTitle}
          onClick={() => void rename()}>Save title</button>
      </span>
      <label>Publish date<input name="scheduledFor" type="date" required defaultValue={today()} /></label>
      <button className="button button-lime" type="submit">Publish snapshot</button>
    </form>
    {draft.blocks.map(block => <BlockPrescription key={block.id} block={block} />)}
  </div>;
}

function PublicationCard({ publication, actions, onError, onBusy, onSaved, busy }: { publication: Publication; actions: { call: <T>(path: string, init?: RequestInit) => Promise<T> }; onError: (value: string) => void; onBusy: (value: boolean) => void; onSaved: () => Promise<void>; busy: boolean }) {
  const [scoreType, setScoreType] = useState("TIME");
  const [prescription, setPrescription] = useState("RX");
  const scoredBlocks = publication.blocks.filter(block => block.scoreType !== "NONE" && !["WARM_UP", "COOLDOWN", "COOL_DOWN"].includes(block.intent) && !["REST", "NOTES"].includes(block.format?.kind ?? "") && block.movements.length > 0);
  const movements = Array.from(new Map(scoredBlocks.flatMap(block =>
    block.movements.map(move => [move.exerciseId, move] as const))).values());
  const prescriptions = Object.keys(movements[0]?.variants ?? {}).filter(variant => scoredBlocks.every(block => block.movements.every(move => variant in move.variants)));
  const activePrescription = prescriptions.includes(prescription) ? prescription : prescriptions[0] ?? "RX";
  async function log(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (movements.length === 0) { onError("This publication has no movement to score."); return; }
    const form = new FormData(event.currentTarget); const value = String(form.get("score"));
    let score: Record<string, unknown>;
    switch (scoreType) {
      case "TIME": { const [minutes, seconds] = value.split(":").map(Number); score = { type: "TIME", elapsedSeconds: minutes * 60 + seconds, timeOutcome: "COMPLETED" }; break; }
      case "LOAD": score = { type: "LOAD", amount: Number(value), unit: String(form.get("unit")) }; break;
      case "REPS": score = { type: "REPS", reps: Number(value) }; break;
      case "ROUNDS_AND_REPS": { const [rounds, additionalReps] = value.split("+").map(part => Number(part.trim())); score = { type: "ROUNDS_AND_REPS", rounds, additionalReps }; break; }
      case "DISTANCE": score = { type: "DISTANCE", amount: Number(value), unit: String(form.get("unit")) }; break;
      case "CALORIES": score = { type: "CALORIES", calories: Number(value) }; break;
      default: score = { type: "COMPLETION", completionStatus: value };
    }
    onBusy(true); onError("");
    try {
      await actions.call<Result>("/api/athletes/results", { method: "POST", body: JSON.stringify({ publicationId: publication.id, metricId: readResultMetricId(form, movements), prescriptionId: activePrescription, score }) });
      await onSaved();
    } catch (reason) { onError(parseError(reason)); }
    finally { onBusy(false); }
  }
  return <article className="publication-card"><p className="demo-overline">PUBLISHED VERSION {publication.version} · {publication.scheduledFor}</p><h4>{publication.title}</h4>{publication.blocks.map(block => <BlockPrescription key={block.id} block={block} />)}
    {prescriptions.length > 0 && <form key={publication.id} className="score-live-form" onSubmit={event => void log(event)}><h4>Log a result for this publication</h4><ResultMovementField movements={movements} /><div className="workspace-form-row"><label>Prescription<select value={activePrescription} onChange={event => setPrescription(event.target.value)}>{prescriptions.map(value => <option key={value}>{value}</option>)}</select></label><label>Score type<select value={scoreType} onChange={event => setScoreType(event.target.value)}>{["TIME", "LOAD", "REPS", "ROUNDS_AND_REPS", "DISTANCE", "CALORIES", "COMPLETION"].map(value => <option key={value}>{value}</option>)}</select></label></div><label>Score{scoreType === "COMPLETION" ? <select name="score"><option value="COMPLETED">Completed</option><option value="NOT_COMPLETED">Not completed</option></select> : <input name="score" required type={scoreType === "TIME" || scoreType === "ROUNDS_AND_REPS" ? "text" : "number"} min="0" step={scoreType === "LOAD" || scoreType === "DISTANCE" ? "0.01" : "1"} placeholder={scoreType === "TIME" ? "08:42" : scoreType === "ROUNDS_AND_REPS" ? "5 + 8" : "Enter score"} />}</label>{(scoreType === "LOAD" || scoreType === "DISTANCE") && <label>Unit<select name="unit">{(scoreType === "LOAD" ? ["KILOGRAM", "POUND"] : ["METER", "KILOMETER", "MILE", "FOOT"]).map(unit => <option key={unit}>{unit}</option>)}</select></label>}<button className="button button-dark" disabled={busy}>Save result</button></form>}
  </article>;
}

function scoreLabel(score: Result["score"]) {
  switch (score.type) {
    case "TIME": return `${Math.floor((score.elapsedSeconds ?? 0) / 60)}:${String((score.elapsedSeconds ?? 0) % 60).padStart(2, "0")}`;
    case "LOAD": case "DISTANCE": return `${score.amount} ${score.unit}`;
    case "REPS": return `${score.reps} reps`;
    case "ROUNDS_AND_REPS": return `${score.rounds} + ${score.additionalReps}`;
    case "CALORIES": return `${score.calories} cal`;
    default: return score.completionStatus ?? score.type;
  }
}

function CreateExercise({ onCreate }: { onCreate: (input: { name: string; category: string; equipment: string[] }) => Promise<void> }) {
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  return <form className="workspace-form" onSubmit={event => {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    setSaving(true); setNotice("");
    void onCreate({ name: String(form.get("name")).trim(), category: String(form.get("category")), equipment: [] })
      .then(() => { element.reset(); setNotice("Movement added to your box library."); })
      .catch(reason => setNotice(parseError(reason))).finally(() => setSaving(false));
  }}><h3>Add a movement</h3><label>Movement name<input name="name" required maxLength={120} /></label><label>Category<select name="category">{["Barbell", "Dumbbell", "Kettlebell", "Gymnastics", "Cardio", "Strength machine", "Bodyweight"].map(category => <option key={category}>{category}</option>)}</select></label><button className="button button-dark" disabled={saving}>Create movement</button>{notice && <p role="status">{notice}</p>}</form>;
}
