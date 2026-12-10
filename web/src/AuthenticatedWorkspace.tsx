import { Button, EmptyState, ScoreField, SegmentedControl, StatusPill, Toast } from "./workspace-components";
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, createApiClient } from "./api-client";
import { createAuthService, sessionRoles, type AuthSession } from "./auth";
import {
  BOX_UNAVAILABLE_MESSAGE, SELECTED_BOX_STORAGE_KEY, canCreateBox, findMemberBox, isBoxCompatibleWithWorkspace,
  isBoxUnavailable, isBoxUuid, normalizeBoxUuid, planBoxCreationSelection, reconcileBoxDiscovery,
  resolveManualBoxInput, resolveWorkspaceLoadFailure, resolveWorkspaceRole, shouldClearUnavailableBox, type MemberBox,
} from "./box-onboarding";
import type { ShellView } from "./AppShell";
import { createDraftMutationRunner, type DraftMutationCall, type DraftMutationResult } from "./draft-mutations";
import InviteManager from "./InviteManager";
import { LibrarySurface, ProgramSurface, TodaySurface, workoutBlocks, blocksToSections, formatPayload, positive } from "./WorkoutSurfaces";
import type { NewExercise } from "./ExerciseCreateForm";
import type { BoardSection } from "./board-model";
import { readDemoBoard } from "./demo-board";
import {
  BlockPrescription, readResultMetricId, ResultMovementField, type WorkoutBlock, type WorkoutFormat,
} from "./workout-prescription";
import WeekCalendar from "./WeekCalendar";
import { localIsoDate, safeLocalIsoDate, sampleDemoWeek, shiftWeek, subscribeLocalDayChange, weekDays, weekStart } from "./week-model";

type BoxProfile = { id: string; name: string; timeZone: string };

type Exercise = { id: string; name: string; category: string; equipment: string[]; defaultMeasure?: string | null };
type DayLayout = { id: string; name: string; sections: { name: string; format: WorkoutFormat | null; timeCapSeconds: number | null; timeSlot: string | null }[] };
type BoxAthlete = { userId: string; email: string | null; displayName: string | null; role: string };
type Draft = { id: string; title: string; version: number; blocks: WorkoutBlock[]; visibility?: "BOX" | "PRIVATE"; assignedAthleteIds?: string[]; scheduledFor?: string | null };
type Publication = { id: string; title: string; workoutId: string; version: number; scheduledFor: string; publishedAt: string; blocks: WorkoutBlock[]; visibility?: string; assignedAthleteIds?: string[] };
type Result = { id: string; publicationId: string; metricId: string; prescriptionId: string; submittedAt: string; score: { type: string; amount?: number; unit?: string; elapsedSeconds?: number; timeOutcome?: string; reps?: number; rounds?: number; additionalReps?: number; calories?: number; completionStatus?: string } };
type Best = { metricId: string; prescriptionId: string; resultId: string; achievedAt: string; score: Result["score"] };
type Membership = { id: string; userId: string; boxId: string; role: Role; status: "ACTIVE" | "INACTIVE" };
export type Role = "BOX_OWNER" | "COACH" | "ATHLETE";

function parseError(error: unknown) { return error instanceof Error ? error.message : "Something went wrong."; }

/** Owners and coaches can start a box. When roles are unknown (opaque OIDC token) only the open landing page offers it. */
function mayCreateBox(session: AuthSession, lockRole: boolean) {
  const roles = sessionRoles(session);
  return roles.length ? canCreateBox(roles) : !lockRole;
}

function layoutToTemplate(layout: DayLayout): { id: string; name: string; sections: BoardSection[] } {
  return {
    id: layout.id,
    name: layout.name,
    sections: layout.sections.map((section, index) => ({
      id: `${layout.id}-${index}`,
      name: section.name,
      format: section.format?.kind ?? "NOTES",
      formatDetails: section.format,
      intent: section.format?.kind === "FIND_1RM" ? "STRENGTH" : undefined,
      scoreType: section.format?.kind === "FIND_1RM" ? "LOAD" : undefined,
      repSchemeText: section.format?.repScheme?.join("-") ?? "",
      timeCapSeconds: section.timeCapSeconds ? String(section.timeCapSeconds) : "",
      timeSlot: section.timeSlot ?? "",
      movements: [],
    })),
  };
}

export default function AuthenticatedWorkspace({ initialRole = "COACH", lockRole = false, view = "account", onNavigate }: {
  initialRole?: Role; lockRole?: boolean; view?: ShellView; onNavigate?: (view: ShellView) => void;
}) {
  const auth = useMemo(() => createAuthService(), []);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [myBoxes, setMyBoxes] = useState<MemberBox[]>([]);
  const [boxesLoaded, setBoxesLoaded] = useState(false);
  const [showCreateBox, setShowCreateBox] = useState(false);
  const [createdCoachBox, setCreatedCoachBox] = useState<{ id: string; name: string } | null>(null);
  const [boxIdInput, setBoxIdInput] = useState(() => sessionStorage.getItem(SELECTED_BOX_STORAGE_KEY)?.trim() ?? "");
  const [boxId, setBoxId] = useState("");
  const [selectedRole, setSelectedRole] = useState<Role>(initialRole);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const boxCreation = useRef<AbortController | null>(null);
  const activeBoxIdRef = useRef("");
  const myBoxesRef = useRef<MemberBox[]>([]);
  myBoxesRef.current = myBoxes;
  const boxesLoadedRef = useRef(false);
  const boxIdInputRef = useRef(boxIdInput);
  const manualBoxInputRef = useRef(false);
  const commitActiveBoxId = useCallback((nextBoxId: string) => {
    activeBoxIdRef.current = nextBoxId;
    setBoxId(nextBoxId);
  }, []);
  const commitBoxIdInput = useCallback((nextInput: string) => {
    boxIdInputRef.current = nextInput;
    setBoxIdInput(nextInput);
  }, []);
  const invalidateSession = useCallback(() => {
    manualBoxInputRef.current = false;
    boxesLoadedRef.current = false;
    boxCreation.current?.abort();
    auth.logout();
    setSession(null);
    setMyBoxes([]);
    setBoxesLoaded(false);
    setShowCreateBox(false);
    setCreatedCoachBox(null);
    commitActiveBoxId("");
    setDrafts([]);
    setBusy(false);
    setNotice("");
    setError("Your session expired. Sign in again.");
    onNavigate?.("account");
  }, [auth, commitActiveBoxId, onNavigate]);
  useEffect(() => setSelectedRole(initialRole), [initialRole]);
  useEffect(() => {
    let cancelled = false;
    auth.restore().then(restored => {
      if (!cancelled && restored) { setSession(restored); setError(""); }
    }).catch((reason: unknown) => { if (!cancelled) setError(parseError(reason)); });
    return () => { cancelled = true; };
  }, [auth]);
  useEffect(() => {
    if (!session) {
      manualBoxInputRef.current = false;
      boxesLoadedRef.current = false;
      setMyBoxes([]);
      setBoxesLoaded(false);
      setShowCreateBox(false);
      setCreatedCoachBox(null);
      commitActiveBoxId("");
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    manualBoxInputRef.current = false;
    boxesLoadedRef.current = false;
    setBoxesLoaded(false);
    const client = createApiClient({
      apiUrl: auth.apiUrl,
      accessToken: session.accessToken,
      onUnauthorized: () => { if (!cancelled) invalidateSession(); },
    });
    client.request<MemberBox[]>("/api/boxes/mine", { signal: controller.signal }).then(loaded => {
      if (cancelled) return;
      boxesLoadedRef.current = true;
      myBoxesRef.current = loaded;
      setMyBoxes(loaded);
      const outcome = reconcileBoxDiscovery({
        manualEditDuringLoad: manualBoxInputRef.current,
        storedBoxId: sessionStorage.getItem(SELECTED_BOX_STORAGE_KEY) ?? "",
        result: { ok: true, boxes: loaded },
        initialRole,
        lockRole,
      });
      if (outcome.kind === "apply") {
        commitActiveBoxId(outcome.boxId);
        commitBoxIdInput(outcome.boxIdInput);
        if (outcome.boxId) sessionStorage.setItem(SELECTED_BOX_STORAGE_KEY, outcome.boxId);
        else sessionStorage.removeItem(SELECTED_BOX_STORAGE_KEY);
        setNotice(outcome.notice);
        setError(outcome.error);
        setShowCreateBox(false);
      } else {
        const manual = resolveManualBoxInput({
          input: boxIdInputRef.current,
          boxes: loaded,
          initialRole,
          lockRole,
          boxesLoaded: true,
        });
        if (manual.kind === "select") {
          commitActiveBoxId(manual.boxId);
          sessionStorage.setItem(SELECTED_BOX_STORAGE_KEY, manual.boxId);
          setShowCreateBox(false);
        } else if (manual.kind === "incompatible") {
          commitActiveBoxId("");
          sessionStorage.removeItem(SELECTED_BOX_STORAGE_KEY);
          setError(manual.error);
        } else if (manual.kind === "empty") {
          commitActiveBoxId("");
          sessionStorage.removeItem(SELECTED_BOX_STORAGE_KEY);
        }
      }
      setBoxesLoaded(true);
    }).catch((reason: unknown) => {
      if (cancelled || controller.signal.aborted) return;
      if (reason instanceof ApiError && reason.status === 401) return;
      boxesLoadedRef.current = true;
      const errorMessage = parseError(reason);
      const outcome = reconcileBoxDiscovery({
        manualEditDuringLoad: manualBoxInputRef.current,
        storedBoxId: sessionStorage.getItem(SELECTED_BOX_STORAGE_KEY) ?? "",
        result: { ok: false, error: errorMessage },
        initialRole,
        lockRole,
      });
      if (outcome.kind === "apply") {
        commitActiveBoxId(outcome.boxId);
        commitBoxIdInput(outcome.boxIdInput);
        if (outcome.boxId) sessionStorage.setItem(SELECTED_BOX_STORAGE_KEY, outcome.boxId);
        else sessionStorage.removeItem(SELECTED_BOX_STORAGE_KEY);
        setError(outcome.error);
      } else {
        const manual = resolveManualBoxInput({
          input: boxIdInputRef.current,
          boxes: [],
          initialRole,
          lockRole,
          boxesLoaded: true,
        });
        if (manual.kind === "select") {
          commitActiveBoxId(manual.boxId);
          sessionStorage.setItem(SELECTED_BOX_STORAGE_KEY, manual.boxId);
        } else if (manual.kind === "empty") {
          commitActiveBoxId("");
          sessionStorage.removeItem(SELECTED_BOX_STORAGE_KEY);
        }
        setError(errorMessage);
      }
      setBoxesLoaded(true);
    });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [auth.apiUrl, commitActiveBoxId, commitBoxIdInput, initialRole, invalidateSession, lockRole, session]);
  useEffect(() => {
    if (!session) return;
    const remaining = session.expiresAt - Date.now();
    if (remaining <= 0) { invalidateSession(); return; }
    const timeout = window.setTimeout(invalidateSession, remaining);
    return () => window.clearTimeout(timeout);
  }, [invalidateSession, session]);

  function signOut() {
    manualBoxInputRef.current = false;
    boxesLoadedRef.current = false;
    boxCreation.current?.abort(); auth.logout(); setSession(null); setDrafts([]); setBusy(false); setError(""); setNotice("");
    setMyBoxes([]);
    setBoxesLoaded(false);
    setShowCreateBox(false);
    setCreatedCoachBox(null);
    sessionStorage.removeItem(SELECTED_BOX_STORAGE_KEY);
    commitActiveBoxId("");
    commitBoxIdInput("");
    onNavigate?.("account");
  }
  function selectBox(value: string) {
    manualBoxInputRef.current = true;
    const normalized = isBoxUuid(value) ? normalizeBoxUuid(value) : value.trim();
    boxCreation.current?.abort();
    setDrafts([]);
    setError("");
    setBusy(false);
    setNotice("");
    setShowCreateBox(false);
    commitActiveBoxId(normalized);
    commitBoxIdInput(normalized);
    if (normalized) sessionStorage.setItem(SELECTED_BOX_STORAGE_KEY, normalized);
    else sessionStorage.removeItem(SELECTED_BOX_STORAGE_KEY);
  }
  // The stored box ID is not usable by this account (no active membership or no such box): forget it so the
  // create-box / enter-box-ID step is shown instead of a workspace that fails every request.
  function handleBoxUnavailable(unavailableId: string) {
    const normalizedUnavailable = normalizeBoxUuid(unavailableId);
    setMyBoxes(items => items.filter(item => item.id.toLowerCase() !== normalizedUnavailable));
    if (!shouldClearUnavailableBox(activeBoxIdRef.current, unavailableId)) return;
    selectBox("");
    setError(BOX_UNAVAILABLE_MESSAGE);
  }
  function changeBoxInput(nextInput: string) {
    manualBoxInputRef.current = true;
    commitBoxIdInput(nextInput);
    setNotice("");
    setError("");
    const outcome = resolveManualBoxInput({
      input: nextInput,
      boxes: myBoxesRef.current,
      initialRole,
      lockRole,
      boxesLoaded: boxesLoadedRef.current,
    });
    if (outcome.kind === "select") {
      if (outcome.boxId.toLowerCase() !== activeBoxIdRef.current.toLowerCase()) {
        boxCreation.current?.abort();
        setDrafts([]);
        setBusy(false);
        setShowCreateBox(false);
        commitActiveBoxId(outcome.boxId);
      }
      sessionStorage.setItem(SELECTED_BOX_STORAGE_KEY, outcome.boxId);
      return;
    }
    if (activeBoxIdRef.current) {
      boxCreation.current?.abort();
      setDrafts([]);
      setBusy(false);
      commitActiveBoxId("");
    }
    if (outcome.kind === "empty" || outcome.kind === "incompatible") {
      sessionStorage.removeItem(SELECTED_BOX_STORAGE_KEY);
    }
    if (outcome.kind === "incompatible") {
      setError(outcome.error);
    }
  }

  async function createBox(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    boxCreation.current?.abort();
    const request = new AbortController();
    boxCreation.current = request;
    setError(""); setBusy(true);
    try {
      const client = createApiClient({
        apiUrl: auth.apiUrl, accessToken: session.accessToken,
        onUnauthorized: () => { if (!request.signal.aborted) invalidateSession(); },
      });
      const created = await client.request<BoxProfile>("/api/boxes", {
        method: "POST",
        body: JSON.stringify({ name: String(form.get("boxName")), timeZone: String(form.get("timeZone")) }),
        signal: request.signal,
      });
      if (!request.signal.aborted) {
        formEl.reset();
        const creationPlan = planBoxCreationSelection({
          createdBoxId: created.id,
          initialRole,
          lockRole,
          currentBoxId: activeBoxIdRef.current,
          boxes: myBoxesRef.current,
        });
        setMyBoxes(items => [
          ...items.filter(item => item.id.toLowerCase() !== created.id.toLowerCase()),
          { ...created, role: "BOX_OWNER" },
        ]);
        if (creationPlan.selectCreated) {
          setCreatedCoachBox(null);
          selectBox(creationPlan.nextBoxId);
          if (!lockRole) {
            setSelectedRole("BOX_OWNER");
          }
          setNotice("Box created. You are now its owner.");
        } else {
          setShowCreateBox(false);
          if (creationPlan.nextBoxId.toLowerCase() !== activeBoxIdRef.current.toLowerCase()) {
            selectBox(creationPlan.nextBoxId);
          }
          setCreatedCoachBox({ id: created.id, name: created.name });
          setNotice(`Box "${created.name}" created. You are now its owner.`);
        }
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

  if (!session && view === "today") {
    const demo = readDemoBoard();
    return <TodaySurface title={demo?.title ?? "Monday"} sections={demo?.sections} visibility={demo?.visibility} />;
  }
  if (!session && view === "library") return <LibrarySurface />;
  if (!session && view === "program") return <ProgramSurface />;
  if (!session && view === "week") return <DemoWeekSurface onOpenStudio={() => onNavigate?.("program")} />;

  if (!session) return <section className="connected-section" id="member-workspace" aria-label="Member workspace">
    {notice && <Toast>{notice}</Toast>}
    {error && <Toast tone="error">{error}</Toast>}
    <a className="button button-dark" href={lockRole ? `/sign-in?workspace=${initialRole === "ATHLETE" ? "athlete" : "coach"}` : "/sign-in"}>Sign in</a>
  </section>;

  const canCreate = mayCreateBox(session, lockRole);
  const isLockedAthlete = lockRole && initialRole === "ATHLETE";
  const visibleBoxes = myBoxes.filter(item => isBoxCompatibleWithWorkspace(item, initialRole, lockRole));
  const selectedMembership = findMemberBox(myBoxes, boxId);
  const selectedVisibleBox = findMemberBox(visibleBoxes, boxId);
  const effectiveRole: Role = resolveWorkspaceRole({
    initialRole,
    lockRole,
    selectedRole,
    selectedMembership,
    sessionRoles: sessionRoles(session),
  });

  return <section className="connected-section" id="member-workspace">
    <div className="connected-heading"><div><p className="eyebrow"><span className="eyebrow-line" /> MEMBER WORKSPACE</p><h2>Your box,<br /><em>in the flow.</em></h2><p>Sign in to work with your box’s live workouts and results. Access is checked against your active membership.</p></div>
      <button className="button button-outline" onClick={signOut}>Sign out</button>
    </div>
    {!lockRole && <nav className="workspace-entry-links" aria-label="Open a workspace">
      <a className="button button-outline" href="/coach">Coach workspace</a>
      <a className="button button-outline" href="/athlete">Athlete workspace</a>
    </nav>}
    <div className="connected-toolbar">
      {visibleBoxes.length > 0 && <label>Your box<select value={selectedVisibleBox ? selectedVisibleBox.id : ""} onChange={event => { if (event.target.value) selectBox(event.target.value); }}>{!selectedVisibleBox && <option value="">Choose a box</option>}{visibleBoxes.map(item => <option key={item.id} value={item.id}>{item.name} ({item.role === "BOX_OWNER" ? "Owner" : item.role === "COACH" ? "Coach" : "Athlete"})</option>)}</select></label>}
      <label>Box ID<input value={boxIdInput} onChange={event => changeBoxInput(event.target.value)} placeholder="Paste your box ID" spellCheck={false} /></label>
      {!lockRole && <label>Workspace<select value={selectedRole} onChange={event => setSelectedRole(event.target.value as Role)}><option value="BOX_OWNER">Box owner</option><option value="COACH">Coach</option><option value="ATHLETE">Athlete</option></select></label>}
      {canCreate && boxId && <button type="button" className="button button-outline" disabled={busy} onClick={() => setShowCreateBox(value => !value)}>{showCreateBox ? "Hide new box" : "New box"}</button>}
      <span className="connected-session">Signed in · token held for this tab</span>
    </div>
    {!boxesLoaded && <Toast>Loading your boxes…</Toast>}
    {createdCoachBox && isLockedAthlete && (
      <div className="connected-card" role="status">
        <h3>Box ready in coach workspace</h3>
        <p>You are the owner of {createdCoachBox.name}. Athlete routes require an athlete membership, so open the coach workspace to manage {createdCoachBox.name}.</p>
        <a className="button button-dark" href="/coach" onClick={() => sessionStorage.setItem(SELECTED_BOX_STORAGE_KEY, createdCoachBox.id)}>Open coach workspace</a>
      </div>
    )}
    {boxesLoaded && ((!boxId && !canCreate)
      ? <div className="connected-card"><h3>Select your box</h3><p>Enter a box ID above. Your active membership determines which actions the API allows in this workspace.</p></div>
      : (!boxId || showCreateBox) && canCreate && <div className="connected-onboarding"><div><p className="demo-overline">GET STARTED</p><h3>Create your box</h3><p>Creating a box makes your signed-in account its first owner. Coaches and athletes can instead enter an existing box ID supplied by an owner.</p></div><form className="workspace-form" onSubmit={event => void createBox(event)}><label>Box name<input name="boxName" required maxLength={120} /></label><label>Time zone<input name="timeZone" required defaultValue={Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"} /></label><button className="button button-dark" disabled={busy}>Create box</button></form></div>)}
    {session.user && (session.user.roles.includes("BOX_OWNER") || session.user.roles.includes("COACH")) && <InviteManager apiUrl={auth.apiUrl} accessToken={session.accessToken} roles={session.user.roles} />}
    {boxId && (!lockRole || boxesLoaded) && <Workspace key={`${session.expiresAt}:${boxId}:${effectiveRole}`} apiUrl={auth.apiUrl} session={session} boxId={boxId} role={effectiveRole} view={view} onNavigate={onNavigate} onUnauthorized={invalidateSession} onBoxUnavailable={() => handleBoxUnavailable(boxId)} drafts={drafts} onDraftCreated={draft => setDrafts(items => [draft, ...items])} />}
    {notice && <Toast>{notice}</Toast>}
    {error && <Toast tone="error">{error}</Toast>}
  </section>;
}

function DemoWeekSurface({ onOpenStudio }: { onOpenStudio: () => void }) {
  const [todayIso, setTodayIso] = useState(() => safeLocalIsoDate());
  const demo = useMemo(() => sampleDemoWeek(todayIso), [todayIso]);
  const [weekStartIso, setWeekStartIso] = useState(demo.weekStartIso);
  const [selectedDate, setSelectedDate] = useState(todayIso);

  useEffect(() => subscribeLocalDayChange(undefined, nextToday => {
    setTodayIso(nextToday);
  }), []);

  return <section className="connected-section" id="member-workspace" aria-label="Demo weekly calendar">
    <WeekCalendar
      weekStartIso={weekStartIso}
      todayIso={todayIso}
      selectedDate={selectedDate}
      onSelectDate={setSelectedDate}
      onShiftWeek={delta => {
        const nextStart = shiftWeek(weekStartIso, delta);
        setWeekStartIso(nextStart);
        setSelectedDate(nextStart);
      }}
      onJumpToday={() => {
        const currentToday = safeLocalIsoDate();
        setTodayIso(currentToday);
        setWeekStartIso(weekStart(currentToday));
        setSelectedDate(currentToday);
      }}
      drafts={demo.drafts}
      publications={demo.publications}
      demo
      onOpenEmptyDay={onOpenStudio}
      onOpenDraft={onOpenStudio}
      onOpenPublication={onOpenStudio}
    />
  </section>;
}

function Workspace({ apiUrl, session, boxId, role, view, onNavigate, onUnauthorized, onBoxUnavailable, onDraftCreated }: {
  apiUrl: string; session: AuthSession; boxId: string; role: Role; view: ShellView; onNavigate?: (view: ShellView) => void;
  onUnauthorized: () => void; onBoxUnavailable: () => void; drafts: Draft[]; onDraftCreated: (draft: Draft) => void;
}) {
  const [boxTimeZone, setBoxTimeZone] = useState<string | undefined>(undefined);
  const [boxProfileError, setBoxProfileError] = useState("");
  const [todayIso, setTodayIso] = useState(() => safeLocalIsoDate());
  const [drafts, setStoredDrafts] = useState<Draft[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [studioDate, setStudioDate] = useState("");
  const [studioContextNote, setStudioContextNote] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [layouts, setLayouts] = useState<DayLayout[]>([]);
  const [athletes, setAthletes] = useState<BoxAthlete[]>([]);
  const [error, onError] = useState("");
  const [busy, setBusy] = useState(false);
  const [coachSubView, setCoachSubView] = useState<"program" | "week">("program");
  const [weekStartIso, setWeekStartIso] = useState(() => weekStart(todayIso));
  const activeWeekStartRef = useRef(weekStartIso);
  activeWeekStartRef.current = weekStartIso;
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(todayIso);
  const [weekPublications, setWeekPublications] = useState<Publication[]>([]);
  const [weekLoading, setWeekLoading] = useState(false);
  const [weekError, setWeekError] = useState("");
  const userNavigatedCalendarRef = useRef(false);
  const userSelectedAthleteDateRef = useRef(false);
  const [schedule, setSchedule] = useState<Publication[]>([]);
  const [history, setHistory] = useState<Result[]>([]);
  const [bests, setBests] = useState<Best[]>([]);
  const [date, setDate] = useState(todayIso);
  const currentDate = useRef(date);
  const [selectedPublication, setSelectedPublication] = useState("");
  const requestSequence = useRef(0);
  const weekScheduleSequence = useRef(0);
  const openDraftSequence = useRef(0);
  const pendingOpenRef = useRef(false);
  const studioHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const shouldFocusStudio = useRef(false);
  const mounted = useRef(true);
  const isCoachRole = role === "COACH" || role === "BOX_OWNER";
  const actualNavView = onNavigate ? view : coachSubView;
  const activeNavViewRef = useRef(actualNavView);
  activeNavViewRef.current = actualNavView;
  const effectiveCoachView: "program" | "week" | "library" | "account" =
    role === "BOX_OWNER" && view === "account"
      ? "account"
      : view === "library"
        ? "library"
        : onNavigate
          ? (view === "week" ? "week" : "program")
          : coachSubView;
  const currentPublication = schedule.find(item => item.id === selectedPublication) ?? schedule[0];
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      requestSequence.current += 1;
      weekScheduleSequence.current += 1;
      openDraftSequence.current += 1;
      pendingOpenRef.current = false;
    };
  }, []);
  useEffect(() => {
    if (effectiveCoachView === "program" && shouldFocusStudio.current) {
      shouldFocusStudio.current = false;
      studioHeadingRef.current?.focus();
    }
  }, [effectiveCoachView, editorKey]);
  const setContextError = useCallback((value: string) => { if (mounted.current) onError(value); }, [onError]);
  const setContextBusy = useCallback((value: boolean) => { if (mounted.current) setBusy(value); }, [setBusy]);
  useEffect(() => subscribeLocalDayChange(boxTimeZone, nextToday => {
    setTodayIso(nextToday);
  }), [boxTimeZone]);
  useEffect(() => {
    openDraftSequence.current += 1;
    if (pendingOpenRef.current) {
      pendingOpenRef.current = false;
      setContextBusy(false);
    }
  }, [actualNavView, setContextBusy]);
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
  const draftMutations = useMemo(
    () => createDraftMutationRunner({ call: actions.call, onBusy: setContextBusy }),
    [actions, setContextBusy],
  );
  function applyLoadedBoxProfile(boxProfile: BoxProfile | null): boolean {
    if (!boxProfile?.timeZone) return false;
    setBoxTimeZone(boxProfile.timeZone);
    const boxToday = safeLocalIsoDate(new Date(), boxProfile.timeZone);
    setTodayIso(boxToday);
    if (!userNavigatedCalendarRef.current) {
      const nextStart = weekStart(boxToday);
      activeWeekStartRef.current = nextStart;
      setWeekStartIso(nextStart);
      setSelectedCalendarDate(boxToday);
    }
    if (!isCoachRole && !userSelectedAthleteDateRef.current && boxToday !== currentDate.current) {
      currentDate.current = boxToday;
      setSchedule([]);
      setSelectedPublication("");
      setDate(boxToday);
      return true;
    }
    return false;
  }
  function handleBoxProfileResult(
    boxResult: { ok: true; value: BoxProfile } | { ok: false; unavailable?: boolean },
  ): boolean {
    if (boxResult.ok && boxResult.value.timeZone) {
      setBoxProfileError("");
      return applyLoadedBoxProfile(boxResult.value);
    }
    setBoxTimeZone(undefined);
    if (!boxResult.ok && boxResult.unavailable) { onBoxUnavailable(); return false; }
    setBoxProfileError("Could not load this box’s time zone. Choose an explicit publish date before publishing.");
    return false;
  }
  async function load() {
    if (!mounted.current) return;
    const requestId = ++requestSequence.current;
    setContextError(""); setBoxProfileError(""); setContextBusy(true);
    const boxProfileRequest = actions.call<BoxProfile>("/api/boxes/current").then(
      value => ({ ok: true as const, value }),
      reason => ({ ok: false as const, unavailable: isBoxUnavailable(reason) }),
    );
    try {
      if (role === "COACH" || role === "BOX_OWNER") {
        const [loadedExercises, loadedLayouts, loadedAthletes, loadedDrafts, boxResult] = await Promise.all([
          actions.call<Exercise[]>("/api/coaches/exercises"),
          actions.call<DayLayout[]>("/api/coaches/day-layouts"),
          actions.call<BoxAthlete[]>("/api/coaches/members"),
          actions.call<Draft[]>("/api/coaches/workouts"),
          boxProfileRequest,
        ]);
        if (mounted.current && requestId === requestSequence.current) {
          setExercises(loadedExercises);
          setLayouts(loadedLayouts);
          setAthletes(loadedAthletes);
          setStoredDrafts(loadedDrafts);
          handleBoxProfileResult(boxResult);
        }
      }
      else {
        const [workouts, results, records, library, boxResult] = await Promise.all([
          actions.call<Publication[]>(`/api/athletes/workouts?date=${encodeURIComponent(currentDate.current)}`),
          actions.call<Result[]>("/api/athletes/results"),
          actions.call<Best[]>("/api/athletes/personal-bests"),
          view === "library" ? actions.call<Exercise[]>("/api/athletes/exercises") : Promise.resolve([] as Exercise[]),
          boxProfileRequest,
        ]);
        if (mounted.current && requestId === requestSequence.current) {
          setHistory(results); setBests(records); setExercises(library);
          const switchedAthleteDate = handleBoxProfileResult(boxResult);
          if (!switchedAthleteDate) setSchedule(workouts);
        }
      }
    } catch (reason) {
      await resolveWorkspaceLoadFailure({
        isCurrent: () => mounted.current && requestId === requestSequence.current,
        boxProfileRequest,
        onBoxUnavailable,
        onError: setContextError,
        errorMessage: parseError(reason),
      });
    } finally {
      if (mounted.current && requestId === requestSequence.current) setContextBusy(false);
    }
  }
  const loadWeekSchedule = useCallback(async (targetWeekStart: string) => {
    if (!mounted.current || !isCoachRole) return;
    const seq = ++weekScheduleSequence.current;
    const weekEnd = weekDays(targetWeekStart)[6];
    const canApply = () =>
      mounted.current && seq === weekScheduleSequence.current && targetWeekStart === activeWeekStartRef.current;
    setWeekLoading(true);
    setWeekError("");
    try {
      const loaded = await actions.call<Publication[]>(
        `/api/coaches/schedule?from=${encodeURIComponent(targetWeekStart)}&to=${encodeURIComponent(weekEnd)}`,
      );
      if (canApply()) {
        setWeekPublications(loaded);
      }
    } catch (reason) {
      if (canApply()) {
        setWeekError(parseError(reason));
      }
    } finally {
      if (canApply()) {
        setWeekLoading(false);
      }
    }
  }, [actions, isCoachRole]);
  const refreshAllCoach = useCallback(async () => {
    const currentWeek = activeWeekStartRef.current;
    await Promise.all([load(), loadWeekSchedule(currentWeek)]);
  }, [loadWeekSchedule]);
  const athleteViewKey = isCoachRole ? "coach" : view;
  useEffect(() => { void load(); }, [role, boxId, date, athleteViewKey]);
  useEffect(() => {
    if (isCoachRole) void loadWeekSchedule(weekStartIso);
  }, [isCoachRole, boxId, weekStartIso, loadWeekSchedule]);
  function goToProgram() {
    if (onNavigate) onNavigate("program");
    else setCoachSubView("program");
  }
  function openEmptyDay(day: string) {
    openDraftSequence.current += 1;
    pendingOpenRef.current = false;
    setEditing(null);
    setStudioDate(day);
    setStudioContextNote("");
    setEditorKey(key => key + 1);
    shouldFocusStudio.current = true;
    goToProgram();
  }
  async function openDraftById(draftId: string, fallbackDate: string, note: string, preserveDraftDate: boolean) {
    if (busy) return;
    const originNavView = activeNavViewRef.current;
    const seq = ++openDraftSequence.current;
    pendingOpenRef.current = true;
    setContextError("");
    setContextBusy(true);
    try {
      const draft = await actions.call<Draft>(`/api/coaches/workouts/${encodeURIComponent(draftId)}`);
      if (!mounted.current || seq !== openDraftSequence.current || activeNavViewRef.current !== originNavView) return;
      setEditing(draft);
      setStudioDate(preserveDraftDate ? (draft.scheduledFor ?? "") : (draft.scheduledFor ?? fallbackDate));
      setStudioContextNote(note);
      setEditorKey(key => key + 1);
      shouldFocusStudio.current = true;
      pendingOpenRef.current = false;
      goToProgram();
    } catch (reason) {
      if (mounted.current && seq === openDraftSequence.current && activeNavViewRef.current === originNavView) {
        setContextError(parseError(reason));
      }
    } finally {
      if (mounted.current && seq === openDraftSequence.current) {
        pendingOpenRef.current = false;
        setContextBusy(false);
      }
    }
  }
  async function createExercise(input: NewExercise) {
    const created = await actions.call<Exercise>("/api/coaches/exercises", { method: "POST", body: JSON.stringify(input) });
    if (mounted.current) setExercises(items => [...items, created].sort((a, b) => a.name.localeCompare(b.name)));
  }
  const feedback = <>{boxProfileError && <Toast tone="error">{boxProfileError}</Toast>}{error && <Toast tone="error">{error}</Toast>}</>;
  if (isCoachRole) return <><div className="workspace-card">
    {!onNavigate && effectiveCoachView !== "library" && effectiveCoachView !== "account" && (
      <div className="coach-subnav" role="navigation" aria-label="Coach views">
        <Button variant={effectiveCoachView === "program" ? "primary" : "outline"} onClick={() => setCoachSubView("program")}>Program studio</Button>
        <Button variant={effectiveCoachView === "week" ? "primary" : "outline"} onClick={() => setCoachSubView("week")}>Week calendar</Button>
      </div>
    )}
    {effectiveCoachView === "account" && role === "BOX_OWNER" && <OwnerMemberships actions={actions} onError={setContextError} busy={busy} setBusy={setContextBusy} />}
    {effectiveCoachView === "library" && <LibrarySurface movements={exercises.map(item => ({ id: item.id, name: item.name, category: item.category, defaultMeasure: item.defaultMeasure }))} onCreateExercise={createExercise} />}
    {effectiveCoachView === "week" && (
      <WeekCalendar
        weekStartIso={weekStartIso}
        todayIso={todayIso}
        selectedDate={selectedCalendarDate}
        onSelectDate={selected => {
          userNavigatedCalendarRef.current = true;
          setSelectedCalendarDate(selected);
        }}
        onShiftWeek={delta => {
          userNavigatedCalendarRef.current = true;
          const nextStart = shiftWeek(activeWeekStartRef.current, delta);
          activeWeekStartRef.current = nextStart;
          setWeekPublications([]);
          setWeekStartIso(nextStart);
          setSelectedCalendarDate(nextStart);
        }}
        onJumpToday={() => {
          userNavigatedCalendarRef.current = true;
          const currentToday = safeLocalIsoDate(new Date(), boxTimeZone);
          const nextStart = weekStart(currentToday);
          activeWeekStartRef.current = nextStart;
          setTodayIso(currentToday);
          setWeekStartIso(nextStart);
          setSelectedCalendarDate(currentToday);
        }}
        drafts={drafts}
        publications={weekPublications}
        loading={weekLoading}
        error={weekError}
        busy={busy}
        onOpenEmptyDay={openEmptyDay}
        onOpenDraft={(draftId, day) => void openDraftById(draftId, day, "", false)}
        onOpenPublication={publication => void openDraftById(
          publication.workoutId,
          "",
          `Editing source draft for Published v${publication.version} (${publication.scheduledFor}). Saving changes does not alter that published snapshot.`,
          true,
        )}
      />
    )}
    <div className="coach-panel" hidden={effectiveCoachView !== "program"}>
    <button type="button" className="button button-outline" disabled={busy} onClick={() => { openDraftSequence.current += 1; pendingOpenRef.current = false; setEditing(null); setStudioDate(""); setStudioContextNote(""); setEditorKey(key => key + 1); }}>New workout</button>
    {studioContextNote && <p className="board-notice board-context-note">{studioContextNote}</p>}
    <ProgramSurface
      key={editorKey}
      busy={busy}
      headingRef={studioHeadingRef}
      initialTitle={editing?.title ?? "New workout"}
      initialScheduledFor={studioDate}
      initialVisibility={editing?.visibility ?? "BOX"}
      initialAthleteIds={editing?.assignedAthleteIds ?? []}
      benchmarks={drafts}
      library={exercises.map(item => ({ id: item.id, name: item.name, category: item.category, defaultMeasure: item.defaultMeasure }))}
      onCreateExercise={createExercise}
      initialSections={editing ? blocksToSections(editing.blocks) : []}
      athletes={athletes.map(athlete => ({ userId: athlete.userId, label: athlete.displayName || athlete.email || athlete.userId }))}
      templates={layouts.map(layoutToTemplate)}
      onSaveLayout={async (name, sections) => {
        const created = await actions.call<DayLayout>("/api/coaches/day-layouts", { method: "POST", body: JSON.stringify({ name, sections: sections.map(section => ({ name: section.name, format: formatPayload(section), timeCapSeconds: section.timeCapSeconds ? positive(section.timeCapSeconds, "Time cap") : null, timeSlot: section.timeSlot || null })) }) });
        setLayouts(items => [...items, created]);
      }}
      onSave={async input => {
        const blocks = workoutBlocks(input.sections);
        const result = await draftMutations.run(call => call<Draft>(editing ? `/api/coaches/workouts/${editing.id}` : "/api/coaches/workouts", {
          method: editing ? "PUT" : "POST",
          body: JSON.stringify({
            title: input.title, blocks, expectedVersion: editing?.version,
            scheduledFor: input.scheduledFor,
            audience: { visibility: input.visibility, athleteIds: input.athleteIds },
          }),
        }));
        if (result.skipped) throw new Error("Wait for the current draft request to finish.");
        if (mounted.current) {
          setEditing(result.value);
          setStudioDate(result.value.scheduledFor ?? "");
          setStoredDrafts(items => [result.value, ...items.filter(item => item.id !== result.value.id)]);
          onDraftCreated(result.value);
        }
      }}
    />
    <section className="live-list" aria-labelledby="saved-drafts-title"><h4 id="saved-drafts-title">Saved drafts and publishing</h4><p>Open a saved draft to edit it or copy it from the benchmark menu. Publishing sends the last saved version to its assigned audience.</p>{drafts.length ? drafts.map(item => <div key={item.id}><button type="button" className="button button-outline" disabled={busy} onClick={() => void openDraftById(item.id, "", "", true)}>Open {item.title}</button><DraftRow draft={item} busy={busy} defaultPublishDate={boxTimeZone ? todayIso : ""} actions={actions} runMutation={draftMutations.run} onError={setContextError} onBusy={setContextBusy} onPublished={refreshAllCoach} /></div>) : <EmptyState>Save a draft before publishing a workout.</EmptyState>}</section>
    </div>
  </div>{feedback}</>;
  if (view === "library") return <><LibrarySurface movements={exercises.map(item => ({ id: item.id, name: item.name, category: item.category, defaultMeasure: item.defaultMeasure }))} />{feedback}</>;
  return <><div className="workspace-card">
    <div className="workspace-card-heading"><div><p className="demo-overline">ATHLETE TRAINING</p><h3>Today, history and personal bests</h3></div><label className="date-control">Schedule date<input type="date" value={date} onChange={event => {
      userSelectedAthleteDateRef.current = true;
      currentDate.current = event.target.value;
      requestSequence.current += 1;
      setSchedule([]);
      setSelectedPublication("");
      setDate(event.target.value);
    }} /></label></div>
    <div className="live-list"><h4>Published sessions</h4>{schedule.length ? schedule.map(item => <button className={`publication-choice ${currentPublication?.id === item.id ? "selected" : ""}`} key={item.id} onClick={() => setSelectedPublication(item.id)}><strong>{item.title}</strong><span><StatusPill tone="live">Published v{item.version}</StatusPill> · {item.scheduledFor}{item.visibility === "PRIVATE" ? " · Private" : ""}</span></button>) : <EmptyState>No published workouts are scheduled for this date.</EmptyState>}</div>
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

export function DraftRow({ draft, busy = false, defaultPublishDate, actions, runMutation, onError, onBusy, onPublished }: {
  draft: Draft;
  busy?: boolean;
  defaultPublishDate?: string;
  actions: { call: DraftMutationCall };
  runMutation?: <T>(task: (call: DraftMutationCall) => Promise<T>) => Promise<DraftMutationResult<T>>;
  onError: (value: string) => void;
  onBusy: (value: boolean) => void;
  onPublished: () => Promise<void>;
}) {
  const [title, setTitle] = useState(draft.title);
  const [savedTitle, setSavedTitle] = useState(draft.title);
  const computedPublishDefault = draft.scheduledFor ?? (defaultPublishDate !== undefined ? defaultPublishDate : localIsoDate());
  const [publishDate, setPublishDate] = useState(computedPublishDefault);
  const [publishDateEdited, setPublishDateEdited] = useState(false);
  useEffect(() => {
    setTitle(draft.title);
    setSavedTitle(draft.title);
  }, [draft.title]);
  useEffect(() => {
    setPublishDate(computedPublishDefault);
    setPublishDateEdited(false);
  }, [draft.id, draft.scheduledFor]);
  useEffect(() => {
    if (!publishDateEdited && !draft.scheduledFor) {
      setPublishDate(computedPublishDefault);
    }
  }, [computedPublishDefault, draft.scheduledFor, publishDateEdited]);
  const trimmed = title.trim();
  const canRename = !busy && trimmed.length > 0 && trimmed !== savedTitle;
  async function runWithLock<T>(task: (call: DraftMutationCall) => Promise<T>): Promise<DraftMutationResult<T>> {
    if (runMutation) return runMutation(task);
    if (busy) return { skipped: true };
    onBusy(true);
    try {
      return { skipped: false, value: await task(actions.call) };
    } finally {
      onBusy(false);
    }
  }
  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canRename) return;
    onError("");
    try {
      const result = await runWithLock(async call => {
        const updated = await call<Draft>(`/api/coaches/workouts/${draft.id}/title`, { method: "PUT", body: JSON.stringify({ title: trimmed }) });
        setTitle(trimmed);
        setSavedTitle(trimmed);
        await onPublished();
        return updated;
      });
      if (result.skipped) return;
    } catch (reason) {
      onError(parseError(reason));
    }
  }
  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const scheduledFor = publishDate.trim();
    if (!scheduledFor) {
      onError("Choose a publish date before publishing.");
      return;
    }
    onError("");
    try {
      const result = await runWithLock(async call => {
        const publication = await call<Publication>(`/api/coaches/workouts/${draft.id}/publish`, {
          method: "POST", body: JSON.stringify({ scheduledFor }),
        });
        await onPublished();
        return publication;
      });
      if (result.skipped) return;
    } catch (reason) {
      onError(parseError(reason));
    }
  }
  return <div>
    <form className="draft-title-row" aria-label="Rename draft" onSubmit={event => void rename(event)}>
      <label>Draft title<input value={title} onChange={event => setTitle(event.target.value)} maxLength={160} disabled={busy} /></label>
      <span>
        <small><StatusPill tone="draft">Draft v{draft.version}</StatusPill> · {draft.blocks.length} blocks</small>
        <button className="subtle-button" type="submit" disabled={!canRename}>Save title</button>
      </span>
    </form>
    <form className="publish-row" aria-label="Publish saved draft" onSubmit={event => void publish(event)}>
      <label>Publish date<input name="scheduledFor" type="date" required value={publishDate} onChange={event => { setPublishDate(event.target.value); setPublishDateEdited(true); }} disabled={busy} /></label>
      <button className="button button-lime" type="submit" disabled={busy}>Publish snapshot</button>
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
    {prescriptions.length > 0 && <form key={publication.id} className="score-live-form" onSubmit={event => void log(event)}><h4>Log a result for this publication</h4><ResultMovementField movements={movements} /><div className="workspace-form-row"><SegmentedControl label="Prescription" value={activePrescription} onChange={setPrescription} options={prescriptions.map(value => ({ value, label: value === "RX_PLUS" ? "RX+" : value }))} /><label>Score type<select value={scoreType} onChange={event => setScoreType(event.target.value)}>{["TIME", "LOAD", "REPS", "ROUNDS_AND_REPS", "DISTANCE", "CALORIES", "COMPLETION"].map(value => <option key={value}>{value}</option>)}</select></label></div><ScoreField label="Score">{scoreType === "COMPLETION" ? <select name="score"><option value="COMPLETED">Completed</option><option value="NOT_COMPLETED">Not completed</option></select> : <input name="score" required type={scoreType === "TIME" || scoreType === "ROUNDS_AND_REPS" ? "text" : "number"} min="0" step={scoreType === "LOAD" || scoreType === "DISTANCE" ? "0.01" : "1"} placeholder={scoreType === "TIME" ? "08:42" : scoreType === "ROUNDS_AND_REPS" ? "5 + 8" : "Enter score"} />}</ScoreField>{(scoreType === "LOAD" || scoreType === "DISTANCE") && <label>Unit<select name="unit">{(scoreType === "LOAD" ? ["KILOGRAM", "POUND"] : ["METER", "KILOMETER", "MILE", "FOOT"]).map(unit => <option key={unit}>{unit}</option>)}</select></label>}<Button type="submit" disabled={busy}>Save result</Button></form>}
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
