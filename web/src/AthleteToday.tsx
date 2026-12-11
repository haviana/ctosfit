import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  COMPLETION_STATUSES,
  DISTANCE_UNITS,
  LOAD_UNITS,
  SCORE_TYPES,
  TIME_OUTCOMES,
  createEmptyScoreFormValues,
  createTimerState,
  formatPrescriptionLabel,
  formatScoreDisplay,
  formatTimerClock,
  getElapsedSeconds,
  inferDefaultScoreType,
  pauseTimer,
  resetTimer,
  resolveAudienceLabel,
  resolveDisplayLevels,
  resolveHumanMovementName,
  resolveHumanPublicationName,
  resolveLoggingEligibility,
  resolvePublicationForLevel,
  startTimer,
  stopTimer,
  validateAndBuildScorePayload,
  type AthleteExercise,
  type AthletePersonalBest,
  type AthletePublication,
  type AthleteResult,
  type AthleteResultScore,
  type CompletionStatusKey,
  type DemoRosterEntry,
  type DistanceUnitKey,
  type LoadUnitKey,
  type ResolvedBlockCard,
  type ResolvedMovement,
  type ScoreFormValues,
  type ScoreTypeKey,
  type TimeOutcomeKey,
  type TimerState,
} from "./athlete-today-model";

export type AthleteTodayProps = {
  mode: "demo" | "live";
  boxName?: string;
  date?: string;
  onDateChange?: (nextDate: string) => void;
  publications: AthletePublication[];
  selectedPublicationId?: string;
  onSelectPublication?: (publicationId: string) => void;
  exercises: AthleteExercise[];
  history: AthleteResult[];
  personalBests: AthletePersonalBest[];
  boxSwitchOptions?: { id: string; label: string }[];
  selectedBoxId?: string;
  onSelectBox?: (boxId: string) => void;
  catalogNotice?: string;
  boxProfileError?: string;
  error?: string;
  demoRoster?: DemoRosterEntry[];
  onSubmitResult?: (input: {
    publicationId: string;
    metricId: string;
    prescriptionId: string;
    score: AthleteResultScore;
  }) => Promise<void>;
  contextKey?: string;
  nowMs?: () => number;
};

type SaveConfirmation = {
  publicationId: string;
  publicationTitle: string;
  version: number;
  levelLabel: string;
  movementName: string;
  displayText: string;
};

const defaultNowMs = () =>
  typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();

function MovementGlyph({ kind }: { kind: ResolvedBlockCard["kind"] }) {
  if (kind === "warm") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 14h16M7 10l5-4 5 4M8 18h8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "strength") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 10v4M6 8v8M6 12h12M18 8v8M21 10v4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "cool") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4v16M5 12h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="13" r="7" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 13V9.5M9.5 4h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function MovementItem({
  cardKind,
  movement,
  expanded,
  onToggleStandard,
}: {
  cardKind: ResolvedBlockCard["kind"];
  movement: ResolvedMovement;
  expanded: boolean;
  onToggleStandard: () => void;
}) {
  const stdPanelId = useId();
  const hasStandards = movement.standardsLines.length > 0;
  return (
    <div className="today-move-item">
      <div className="today-move-row">
        <span className="today-move-ico" aria-hidden="true">
          <MovementGlyph kind={cardKind} />
        </span>
        <div className="today-move-text">
          <div className="today-move-title-line">
            <strong>{movement.movementName}</strong>
            {movement.isSubstituted && (
              <span className="today-sub-tag">Substitutes {movement.baseMovementName}</span>
            )}
          </div>
          {movement.missingForLevel ? (
            <p className="today-move-missing">{movement.missingReason}</p>
          ) : (
            <div className="today-move-targets">
              {movement.targetDetailLines.map((line, idx) => (
                <span key={idx}>{line}</span>
              ))}
            </div>
          )}
          {movement.suggestedLoad && (
            <p className={`today-suggest-inline${movement.suggestedLoad.status === "missing_pb" ? " is-missing" : ""}`}>
              {movement.suggestedLoad.text}
            </p>
          )}
          {(movement.sessionResult || movement.lastResult) && (
            <div className="today-move-history">
              {movement.sessionResult && (
                <span className="today-history-pill is-session">{movement.sessionResult.label}</span>
              )}
              {movement.lastResult &&
                (!movement.sessionResult || movement.lastResult.result.id !== movement.sessionResult.result.id) && (
                  <span className={`today-history-pill${movement.lastResult.isPr ? " is-pr" : ""}`}>
                    {movement.lastResult.label}
                  </span>
                )}
            </div>
          )}
          {hasStandards && (
            <>
              <button
                type="button"
                className="today-std-btn"
                aria-expanded={expanded}
                aria-controls={stdPanelId}
                onClick={onToggleStandard}
              >
                {expanded ? "Hide standards" : "Standards"}
              </button>
              <div id={stdPanelId} className="today-std-note" hidden={!expanded}>
                {movement.standardsLines.map((line, idx) => (
                  <p key={idx}>{line}</p>
                ))}
              </div>
            </>
          )}
        </div>
        {movement.primaryValueText && <b className="today-move-primary">{movement.primaryValueText}</b>}
      </div>
    </div>
  );
}

function PartCard({
  card,
  publicationId,
  selectedLevel,
  expandedStandards,
  onToggleStandard,
  canQuickLog,
  onQuickLogBlock,
}: {
  card: ResolvedBlockCard;
  publicationId: string;
  selectedLevel: string;
  expandedStandards: Record<string, boolean>;
  onToggleStandard: (key: string) => void;
  canQuickLog: boolean;
  onQuickLogBlock: (blockId: string) => void;
}) {
  const { block, index, kind, intentLabel, formatChip, schemeText, unscored, movements } = card;
  const partNumber = String(index + 1).padStart(2, "0");

  return (
    <article className={`today-card kind-${kind}`}>
      <header className="today-card-header">
        <div>
          <p className="today-part-kicker">
            {partNumber} · {intentLabel}
            {unscored ? " · NOT SCORED" : ""}
          </p>
          <h3>{block.title}</h3>
        </div>
        <div className="today-card-chips">
          {block.timeSlot && <span className="today-chip today-chip-slot">{block.timeSlot}</span>}
          {formatChip && <span className="today-chip">{formatChip}</span>}
        </div>
      </header>
      {schemeText && <p className="today-scheme">{schemeText}</p>}
      {(block.benchmarkName || block.partnerMode) && (
        <p className="today-block-meta">
          {block.benchmarkName ? `Benchmark: ${block.benchmarkName}` : ""}
          {block.benchmarkName && block.partnerMode ? " · " : ""}
          {block.partnerMode === "SHARED_WORK"
            ? "In pairs · Split work"
            : block.partnerMode === "SYNCHRONIZED"
              ? "In pairs · Synchronized"
              : ""}
        </p>
      )}
      {block.instructions && <p className="today-block-note">{block.instructions}</p>}
      {movements.length === 0 ? (
        <p className="today-block-empty">Follow coach briefing for this part.</p>
      ) : (
        <div className="today-move-list">
          {movements.map(move => {
            const stdKey = `${publicationId}:${selectedLevel}:${move.key}`;
            return (
              <MovementItem
                key={move.key}
                cardKind={kind}
                movement={move}
                expanded={Boolean(expandedStandards[stdKey])}
                onToggleStandard={() => onToggleStandard(stdKey)}
              />
            );
          })}
        </div>
      )}
      {canQuickLog && (
        <div className="today-card-actions">
          <button
            type="button"
            className="today-card-log-btn"
            onClick={() => onQuickLogBlock(block.id)}
          >
            Log {block.title}
          </button>
        </div>
      )}
    </article>
  );
}

export default function AthleteToday({
  mode,
  boxName,
  date,
  onDateChange,
  publications,
  selectedPublicationId,
  onSelectPublication,
  exercises,
  history,
  personalBests,
  boxSwitchOptions,
  selectedBoxId,
  onSelectBox,
  catalogNotice,
  boxProfileError,
  error,
  demoRoster,
  onSubmitResult,
  contextKey = "",
  nowMs = defaultNowMs,
}: AthleteTodayProps) {
  const levelGroupName = useId();
  const panelId = useId();
  const errorId = useId();
  const toggleButtonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLFormElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const dockOpenRef = useRef(false);
  const mountedRef = useRef(true);
  const submitEpochRef = useRef(0);
  const submittingLockRef = useRef(false);

  const currentPublication = useMemo(
    () => publications.find(pub => pub.id === selectedPublicationId) ?? publications[0] ?? null,
    [publications, selectedPublicationId],
  );

  const catalogById = useMemo(
    () => new Map(exercises.map(exercise => [exercise.id, exercise])),
    [exercises],
  );

  const displayLevels = useMemo(
    () =>
      currentPublication
        ? resolveDisplayLevels(currentPublication)
        : { levels: [] as string[], defaultLevel: "RX" },
    [currentPublication],
  );

  const [requestedLevel, setRequestedLevel] = useState("RX");
  const selectedLevel =
    displayLevels.levels.includes(requestedLevel)
      ? requestedLevel
      : displayLevels.defaultLevel;

  const resolvedCards = useMemo(
    () =>
      currentPublication
        ? resolvePublicationForLevel(
            currentPublication,
            selectedLevel,
            catalogById,
            history,
            personalBests,
          )
        : [],
    [catalogById, currentPublication, history, personalBests, selectedLevel],
  );

  const logging = useMemo(
    () =>
      currentPublication
        ? resolveLoggingEligibility(currentPublication, selectedLevel, catalogById)
        : { eligible: false, eligibleLevels: [] as string[], targets: [], reason: "" },
    [catalogById, currentPublication, selectedLevel],
  );

  const [selectedTargetKey, setSelectedTargetKey] = useState("");
  const activeTarget = useMemo(
    () => logging.targets.find(t => t.key === selectedTargetKey) ?? logging.targets[0] ?? null,
    [logging.targets, selectedTargetKey],
  );

  const activeBlock = useMemo(
    () =>
      activeTarget && currentPublication
        ? currentPublication.blocks.find(b => b.id === activeTarget.blockId)
        : undefined,
    [activeTarget, currentPublication],
  );

  const inferredScoreType = useMemo(
    () =>
      activeTarget
        ? inferDefaultScoreType(activeBlock, activeTarget.blockFormat, activeTarget.defaultMeasure)
        : "",
    [activeBlock, activeTarget],
  );

  const [overrideScoreType, setOverrideScoreType] = useState<ScoreTypeKey | "">("");
  const activeScoreType: ScoreTypeKey | "" = overrideScoreType || inferredScoreType;

  const [dockOpen, setDockOpen] = useState(false);
  const [formValues, setFormValues] = useState<ScoreFormValues>(createEmptyScoreFormValues);
  const [timeEditedByUser, setTimeEditedByUser] = useState(false);
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveConfirmation, setSaveConfirmation] = useState<SaveConfirmation | null>(null);
  const [expandedStandards, setExpandedStandards] = useState<Record<string, boolean>>({});

  const [timerState, setTimerState] = useState<TimerState>(createTimerState);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerAnnouncement, setTimerAnnouncement] = useState("");

  useEffect(() => {
    dockOpenRef.current = dockOpen;
  }, [dockOpen]);

  // Keep layout bottom clearance matched to the actual closed dock height (even with 320px wrapping or status banners).
  useEffect(() => {
    const dockEl = dockRef.current;
    if (!dockEl || typeof document === "undefined") return;
    const syncClearance = () => {
      if (!dockOpenRef.current && dockRef.current) {
        const measured = Math.ceil(dockRef.current.getBoundingClientRect().height);
        if (measured > 0) {
          document.documentElement.style.setProperty("--athlete-dock-clearance", `${measured + 12}px`);
        }
      }
    };
    syncClearance();
    if (typeof ResizeObserver === "undefined") {
      return () => document.documentElement.style.removeProperty("--athlete-dock-clearance");
    }
    const observer = new ResizeObserver(syncClearance);
    observer.observe(dockEl);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--athlete-dock-clearance");
    };
  }, [dockOpen, currentPublication?.id]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      submitEpochRef.current += 1;
      submittingLockRef.current = false;
    };
  }, []);

  // Reset transient timer and logging drawer state cleanly when session/box/date/publication switches.
  const sessionResetSignature = `${contextKey}:${date ?? ""}:${currentPublication?.id ?? ""}`;
  useEffect(() => {
    submitEpochRef.current += 1;
    submittingLockRef.current = false;
    setIsSubmitting(false);
    setDockOpen(false);
    setSelectedTargetKey("");
    setOverrideScoreType("");
    setFormValues(createEmptyScoreFormValues());
    setTimeEditedByUser(false);
    setFormError("");
    setSaveConfirmation(null);
    setTimerState(createTimerState());
    setTimerSeconds(0);
    setTimerAnnouncement("");
  }, [sessionResetSignature]);

  useEffect(() => {
    if (timerState.status !== "running") return;
    setTimerSeconds(getElapsedSeconds(timerState, nowMs()));
    const intervalId = window.setInterval(() => {
      if (mountedRef.current) {
        setTimerSeconds(getElapsedSeconds(timerState, nowMs()));
      }
    }, 250);
    return () => window.clearInterval(intervalId);
  }, [nowMs, timerState]);

  const activeTimeCapSeconds = useMemo(() => {
    if (activeBlock) {
      const formatCap = (activeTarget?.blockFormat?.timeCapSeconds ?? activeBlock.timeCapSeconds) ?? null;
      if (formatCap != null) return formatCap;
    }
    for (const card of resolvedCards) {
      const cap = card.effectiveFormat?.timeCapSeconds ?? card.block.timeCapSeconds ?? null;
      if (cap != null) return cap;
    }
    return null;
  }, [activeBlock, activeTarget, resolvedCards]);

  function handleStartOrResumeTimer() {
    const next = startTimer(timerState, nowMs());
    setTimerState(next);
    setTimerSeconds(getElapsedSeconds(next, nowMs()));
    setTimerAnnouncement(timerState.status === "paused" ? "Timer resumed" : "Timer started");
  }

  function handlePauseTimer() {
    const next = pauseTimer(timerState, nowMs());
    const secs = getElapsedSeconds(next, nowMs());
    setTimerState(next);
    setTimerSeconds(secs);
    setTimerAnnouncement(`Timer paused at ${formatTimerClock(secs)}`);
  }

  function handleStopTimer() {
    const next = stopTimer(timerState, nowMs());
    const secs = next.stoppedSeconds ?? 0;
    const formatted = formatTimerClock(secs);
    setTimerState(next);
    setTimerSeconds(secs);
    setTimerAnnouncement(`Timer stopped at ${formatted}`);
    if (activeScoreType === "TIME" && !timeEditedByUser) {
      setFormValues(prev => ({ ...prev, scoreInput: formatted }));
    }
  }

  function handleResetTimer() {
    // Leaves manually typed scores untouched.
    setTimerState(resetTimer());
    setTimerSeconds(0);
    setTimerAnnouncement("Timer reset");
  }

  function applyStoppedTimerToInput() {
    if (timerState.stoppedSeconds == null) return;
    const formatted = formatTimerClock(timerState.stoppedSeconds);
    setFormValues(prev => ({ ...prev, scoreInput: formatted }));
    setFormError("");
    setTimeEditedByUser(false);
  }

  function handleChangeScoreType(nextType: ScoreTypeKey | "") {
    setOverrideScoreType(nextType);
    setFormValues(createEmptyScoreFormValues());
    setTimeEditedByUser(false);
    setFormError("");
  }

  function handleChangeTarget(nextTargetKey: string) {
    setSelectedTargetKey(nextTargetKey);
    setOverrideScoreType("");
    setFormValues(createEmptyScoreFormValues());
    setTimeEditedByUser(false);
    setFormError("");
  }

  function handleSelectLevel(level: string) {
    setRequestedLevel(level);
    setOverrideScoreType("");
    setFormValues(createEmptyScoreFormValues());
    setTimeEditedByUser(false);
    setFormError("");
  }

  function openDrawer() {
    setDockOpen(true);
    window.requestAnimationFrame(() => {
      const firstControl = panelRef.current?.querySelector<HTMLElement>("select:not([disabled]), input:not([disabled])");
      if (firstControl) firstControl.focus();
      else panelRef.current?.focus();
    });
  }

  function closeDrawer(restoreFocus: boolean) {
    setDockOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        toggleButtonRef.current?.focus();
      });
    }
  }

  function handleQuickLogBlock(blockId: string) {
    const matchingTarget = logging.targets.find(t => t.blockId === blockId);
    if (matchingTarget) {
      handleChangeTarget(matchingTarget.key);
    }
    openDrawer();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingLockRef.current || isSubmitting || !currentPublication || !logging.eligible || !activeTarget) {
      return;
    }

    const validated = validateAndBuildScorePayload(activeScoreType, formValues);
    if (!validated.ok) {
      setFormError(validated.error);
      return;
    }

    submittingLockRef.current = true;
    setIsSubmitting(true);
    setFormError("");
    const epoch = submitEpochRef.current;
    const pubSnapshot = {
      id: currentPublication.id,
      title: currentPublication.title,
      version: currentPublication.version,
    };
    const levelSnapshot = selectedLevel;
    const targetSnapshot = activeTarget;

    try {
      if (onSubmitResult) {
        await onSubmitResult({
          publicationId: pubSnapshot.id,
          metricId: targetSnapshot.exerciseId,
          prescriptionId: levelSnapshot,
          score: validated.payload,
        });
      }
      if (!mountedRef.current || epoch !== submitEpochRef.current) return;
      setSaveConfirmation({
        publicationId: pubSnapshot.id,
        publicationTitle: pubSnapshot.title,
        version: pubSnapshot.version,
        levelLabel: formatPrescriptionLabel(levelSnapshot),
        movementName: targetSnapshot.movementName,
        displayText: validated.displayText,
      });
      setFormValues(createEmptyScoreFormValues());
      setTimeEditedByUser(false);
      setDockOpen(false);
    } catch (reason) {
      if (!mountedRef.current || epoch !== submitEpochRef.current) return;
      setFormError(reason instanceof Error ? reason.message : "Could not save result.");
    } finally {
      if (mountedRef.current && epoch === submitEpochRef.current) {
        submittingLockRef.current = false;
        setIsSubmitting(false);
      }
    }
  }

  const prResultIds = useMemo(
    () => new Set(personalBests.map(pb => pb.resultId)),
    [personalBests],
  );

  const sortedHistory = useMemo(
    () =>
      history
        .slice()
        .sort((a, b) => {
          const ta = Date.parse(a.submittedAt);
          const tb = Date.parse(b.submittedAt);
          return (Number.isFinite(tb) ? tb : -Infinity) - (Number.isFinite(ta) ? ta : -Infinity);
        }),
    [history],
  );

  const activeConfirmation =
    saveConfirmation && currentPublication && saveConfirmation.publicationId === currentPublication.id
      ? saveConfirmation
      : null;

  const audienceText = resolveAudienceLabel(currentPublication?.visibility, mode);
  const scheduledDateText = currentPublication?.scheduledFor || date || "";

  const canUseStoppedTimerButton =
    timerState.status === "stopped" &&
    timerState.stoppedSeconds != null &&
    activeScoreType === "TIME" &&
    formValues.scoreInput.trim() !== formatTimerClock(timerState.stoppedSeconds);

  const hasSuggestedPbBasis = resolvedCards.some(card =>
    card.movements.some(move => move.suggestedLoad?.status === "suggested"),
  );

  return (
    <section className="athlete-today" aria-label="Athlete Today">
      <div className="athlete-today-stage">
        <header className="today-hero">
          <div className="today-hero-top">
            <div className="today-box-identity">
              <strong>{boxName || (mode === "demo" ? "Northline (Demo)" : "Your box")}</strong>
              {scheduledDateText && <small>{scheduledDateText}</small>}
            </div>
            <div className="today-hero-pills">
              {currentPublication && (
                <span className="today-hero-pill is-live">Published v{currentPublication.version}</span>
              )}
              <span className={`today-hero-pill${currentPublication?.visibility === "PRIVATE" && mode === "live" ? " is-private" : ""}`}>
                {audienceText}
              </span>
            </div>
          </div>

          <h2>{currentPublication ? currentPublication.title : "No workout scheduled"}</h2>

          <p className="today-hero-sub">
            {currentPublication
              ? `${resolvedCards.length} ${resolvedCards.length === 1 ? "part" : "parts"} · ${formatPrescriptionLabel(selectedLevel)} selected`
              : "Pick another date below or wait for your coach to publish a session."}
          </p>

          {(mode === "live" && onDateChange) || (boxSwitchOptions && boxSwitchOptions.length > 1 && onSelectBox) ? (
            <div className="today-hero-controls">
              {mode === "live" && onDateChange && (
                <label className="today-date-control">
                  Schedule date
                  <input
                    type="date"
                    value={date ?? ""}
                    onChange={event => onDateChange(event.target.value)}
                  />
                </label>
              )}
              {boxSwitchOptions && boxSwitchOptions.length > 1 && onSelectBox && (
                <label className="today-box-control">
                  Box
                  <select
                    value={selectedBoxId ?? ""}
                    onChange={event => {
                      if (event.target.value) onSelectBox(event.target.value);
                    }}
                  >
                    {boxSwitchOptions.map(option => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          ) : null}

          {publications.length > 1 && currentPublication && onSelectPublication && (
            <div className="today-session-picker" role="group" aria-label="Published sessions for this date">
              {publications.map(pub => (
                <button
                  key={pub.id}
                  type="button"
                  className={pub.id === currentPublication.id ? "is-selected" : ""}
                  aria-pressed={pub.id === currentPublication.id}
                  onClick={() => onSelectPublication(pub.id)}
                >
                  <strong>{pub.title}</strong>
                  <small>
                    v{pub.version} · {pub.visibility === "PRIVATE" ? "Assigned to you" : "Box"}
                  </small>
                </button>
              ))}
            </div>
          )}
        </header>

        {boxProfileError && (
          <div className="today-banner is-error" role="alert">
            {boxProfileError}
          </div>
        )}
        {error && (
          <div className="today-banner is-error" role="alert">
            {error}
          </div>
        )}
        {catalogNotice && (
          <div className="today-banner is-notice" role="status">
            {catalogNotice}
          </div>
        )}

        {mode === "demo" && demoRoster && demoRoster.length > 0 && (
          <div className="today-roster" aria-label="Sample class roster">
            <div className="today-roster-avatars" aria-hidden="true">
              {demoRoster.map(entry => (
                <span key={entry.initials} className="today-roster-avatar">
                  {entry.initials}
                </span>
              ))}
            </div>
            <div className="today-roster-copy">
              <strong>Sample class roster</strong>
              <span>Fictional demo preview · {demoRoster.length} sample athletes</span>
            </div>
          </div>
        )}

        {currentPublication && displayLevels.levels.length > 0 && (
          <fieldset className="today-segments">
            <legend className="sr-only">Prescription level</legend>
            {displayLevels.levels.map(level => (
              <label key={level}>
                <input
                  type="radio"
                  name={levelGroupName}
                  value={level}
                  checked={selectedLevel === level}
                  onChange={() => handleSelectLevel(level)}
                />
                <span>{formatPrescriptionLabel(level)}</span>
              </label>
            ))}
          </fieldset>
        )}

        {currentPublication ? (
          <div className="today-cards">
            {resolvedCards.map(card => (
              <PartCard
                key={card.block.id}
                card={card}
                publicationId={currentPublication.id}
                selectedLevel={selectedLevel}
                expandedStandards={expandedStandards}
                onToggleStandard={stdKey =>
                  setExpandedStandards(prev => ({ ...prev, [stdKey]: !prev[stdKey] }))
                }
                canQuickLog={
                  logging.eligible &&
                  logging.targets.some(target => target.blockId === card.block.id)
                }
                onQuickLogBlock={handleQuickLogBlock}
              />
            ))}
            {hasSuggestedPbBasis && (
              <p className="today-pb-footnote">
                Percentage load suggestions use your highest recorded load PB (not a separately tested 1RM).
              </p>
            )}
          </div>
        ) : (
          <article className="today-card today-empty">
            <p className="today-part-kicker">SCHEDULE</p>
            <h3>No workout published for this day</h3>
            <p className="today-empty-copy">
              {mode === "live"
                ? "Nothing is published for this box on the selected date. Pick another date or ask your coach when the next session drops."
                : "Your demo board has no workouts yet."}
            </p>
          </article>
        )}

        <section className="today-records" aria-labelledby="today-records-heading">
          <h2 id="today-records-heading" className="today-records-title">
            Your training log and records
          </h2>
          <div className="today-records-grid">
            <article className="today-record-card">
              <h3>Recent results</h3>
              {sortedHistory.length > 0 ? (
                <ul className="today-record-list">
                  {sortedHistory.slice(0, 10).map(item => {
                    const moveName = resolveHumanMovementName(item.metricId, publications, catalogById);
                    const pubName = resolveHumanPublicationName(item.publicationId, publications);
                    const isPr = prResultIds.has(item.id);
                    const isThisSession = currentPublication && item.publicationId === currentPublication.id;
                    return (
                      <li key={item.id} className="today-record-row">
                        <div>
                          <strong>{moveName}</strong>
                          <small>
                            {formatPrescriptionLabel(item.prescriptionId)}
                            {pubName ? ` · ${pubName}` : ""}
                            {isThisSession ? " · This session" : ""}
                          </small>
                        </div>
                        <div className="today-record-score">
                          <b>{formatScoreDisplay(item.score)}</b>
                          {isPr && <span className="today-pr-badge">PR</span>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="today-record-empty">No results logged yet.</p>
              )}
            </article>

            <article className="today-record-card">
              <h3>Personal bests</h3>
              {personalBests.length > 0 ? (
                <ul className="today-record-list">
                  {personalBests.map((pb, idx) => {
                    const moveName = resolveHumanMovementName(pb.metricId, publications, catalogById);
                    return (
                      <li key={`${pb.resultId}-${idx}`} className="today-record-row">
                        <div>
                          <strong>{moveName}</strong>
                          <small>{formatPrescriptionLabel(pb.prescriptionId)} PB</small>
                        </div>
                        <div className="today-record-score">
                          <b>{formatScoreDisplay(pb.score)}</b>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="today-record-empty">Personal bests appear after you log a scored result.</p>
              )}
            </article>
          </div>
        </section>
      </div>

      {currentPublication && (
        <div
          ref={dockRef}
          className="athlete-today-dock"
          onKeyDown={event => {
            if (event.key === "Escape" && dockOpen) {
              event.preventDefault();
              closeDrawer(true);
            }
          }}
        >
          <div className="athlete-dock-inner">
            <div className="sr-only" role="status" aria-live="polite">
              {timerAnnouncement}
            </div>

            {activeConfirmation && (
              <div className="athlete-dock-confirmed" role="status">
                <span>
                  <strong>
                    {mode === "demo" ? "Logged in demo" : "Saved"} · {activeConfirmation.displayText}
                  </strong>
                  <small>
                    {activeConfirmation.movementName} · {activeConfirmation.levelLabel} · {activeConfirmation.publicationTitle} (v{activeConfirmation.version})
                  </small>
                </span>
                <button type="button" className="today-dock-btn is-subtle" onClick={() => setSaveConfirmation(null)}>
                  Dismiss
                </button>
              </div>
            )}

            {dockOpen && logging.eligible && activeTarget && (
              <form
                ref={panelRef}
                id={panelId}
                tabIndex={-1}
                className="athlete-dock-panel"
                onSubmit={event => void handleSubmit(event)}
              >
                <div className="athlete-dock-panel-head">
                  <div>
                    <p className="today-part-kicker">
                      LOGGING · {formatPrescriptionLabel(selectedLevel)} · PUBLISHED v{currentPublication.version}
                    </p>
                    <h3>
                      {logging.targets.length === 1 ? activeTarget.movementName : "Log your score"}
                    </h3>
                  </div>
                  <button
                    type="button"
                    className="today-dock-btn is-subtle"
                    onClick={() => closeDrawer(true)}
                  >
                    Close
                  </button>
                </div>

                {logging.targets.length > 1 && (
                  <label className="dock-field">
                    Movement to score
                    <select
                      value={activeTarget.key}
                      onChange={event => handleChangeTarget(event.target.value)}
                      disabled={isSubmitting}
                    >
                      {logging.targets.map(target => (
                        <option key={target.key} value={target.key}>
                          {target.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="dock-field-grid">
                  <label className="dock-field">
                    Score type
                    <select
                      value={activeScoreType}
                      onChange={event => handleChangeScoreType(event.target.value as ScoreTypeKey | "")}
                      disabled={isSubmitting}
                    >
                      {!activeScoreType && <option value="">Choose score type</option>}
                      {SCORE_TYPES.map(option => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  {activeScoreType === "TIME" && (
                    <label className="dock-field">
                      Outcome
                      <select
                        value={formValues.timeOutcome}
                        onChange={event =>
                          setFormValues(prev => ({ ...prev, timeOutcome: event.target.value as TimeOutcomeKey }))
                        }
                        disabled={isSubmitting}
                      >
                        {TIME_OUTCOMES.map(item => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {activeScoreType === "LOAD" && (
                    <label className="dock-field">
                      Unit
                      <select
                        value={formValues.loadUnit}
                        onChange={event =>
                          setFormValues(prev => ({ ...prev, loadUnit: event.target.value as LoadUnitKey }))
                        }
                        disabled={isSubmitting}
                      >
                        {LOAD_UNITS.map(item => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {activeScoreType === "DISTANCE" && (
                    <label className="dock-field">
                      Unit
                      <select
                        value={formValues.distanceUnit}
                        onChange={event =>
                          setFormValues(prev => ({ ...prev, distanceUnit: event.target.value as DistanceUnitKey }))
                        }
                        disabled={isSubmitting}
                      >
                        {DISTANCE_UNITS.map(item => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                {activeScoreType === "ROUNDS_AND_REPS" ? (
                  <div className="dock-field-grid">
                    <label className="dock-field">
                      Rounds
                      <input
                        name="rounds"
                        type="text"
                        inputMode="numeric"
                        placeholder="5"
                        value={formValues.roundsInput}
                        onChange={event => {
                          setFormValues(prev => ({ ...prev, roundsInput: event.target.value }));
                          setFormError("");
                        }}
                        aria-invalid={Boolean(formError) || undefined}
                        aria-describedby={formError ? errorId : undefined}
                        disabled={isSubmitting}
                      />
                    </label>
                    <label className="dock-field">
                      Additional reps
                      <input
                        name="additionalReps"
                        type="text"
                        inputMode="numeric"
                        placeholder="8"
                        value={formValues.additionalRepsInput}
                        onChange={event => {
                          setFormValues(prev => ({ ...prev, additionalRepsInput: event.target.value }));
                          setFormError("");
                        }}
                        aria-invalid={Boolean(formError) || undefined}
                        aria-describedby={formError ? errorId : undefined}
                        disabled={isSubmitting}
                      />
                    </label>
                  </div>
                ) : activeScoreType === "COMPLETION" ? (
                  <label className="dock-field">
                    Completion status
                    <select
                      name="completionStatus"
                      value={formValues.completionStatus}
                      onChange={event =>
                        setFormValues(prev => ({
                          ...prev,
                          completionStatus: event.target.value as CompletionStatusKey,
                        }))
                      }
                      disabled={isSubmitting}
                    >
                      {COMPLETION_STATUSES.map(item => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="dock-field">
                    {activeScoreType === "TIME"
                      ? "Elapsed time (mm:ss)"
                      : activeScoreType === "LOAD"
                        ? "Load amount"
                        : activeScoreType === "REPS"
                          ? "Reps"
                          : activeScoreType === "DISTANCE"
                            ? "Distance"
                            : activeScoreType === "CALORIES"
                              ? "Calories"
                              : "Score"}
                    <input
                      name="score"
                      type="text"
                      inputMode={
                        activeScoreType === "LOAD" || activeScoreType === "DISTANCE"
                          ? "decimal"
                          : activeScoreType === "REPS" || activeScoreType === "CALORIES"
                            ? "numeric"
                            : "text"
                      }
                      placeholder={
                        activeScoreType === "TIME"
                          ? "08:42"
                          : activeScoreType === "LOAD"
                            ? "80"
                            : activeScoreType === "DISTANCE"
                              ? "1200"
                              : "0"
                      }
                      value={formValues.scoreInput}
                      onChange={event => {
                        setFormValues(prev => ({ ...prev, scoreInput: event.target.value }));
                        if (activeScoreType === "TIME") setTimeEditedByUser(true);
                        setFormError("");
                      }}
                      aria-invalid={Boolean(formError) || undefined}
                      aria-describedby={formError ? errorId : undefined}
                      disabled={isSubmitting || !activeScoreType}
                    />
                  </label>
                )}

                {canUseStoppedTimerButton && (
                  <button
                    type="button"
                    className="today-dock-btn is-subtle"
                    onClick={applyStoppedTimerToInput}
                  >
                    Use timer time ({formatTimerClock(timerState.stoppedSeconds ?? 0)})
                  </button>
                )}

                {formError && (
                  <p id={errorId} className="athlete-dock-error" role="alert">
                    {formError}
                  </p>
                )}

                <div className="athlete-dock-panel-actions">
                  <button
                    type="submit"
                    className="today-dock-btn is-accent"
                    disabled={isSubmitting || !activeScoreType}
                  >
                    {isSubmitting ? "Saving..." : mode === "demo" ? "Save demo result" : "Save result"}
                  </button>
                </div>
              </form>
            )}

            <div className="athlete-dock-bar">
              <div className="athlete-dock-clock">
                <span className="dock-clock-readout">{formatTimerClock(timerSeconds)}</span>
                {activeTimeCapSeconds != null && (
                  <span className="dock-clock-cap">Cap {formatTimerClock(activeTimeCapSeconds)}</span>
                )}
              </div>

              <div className="athlete-dock-controls">
                {timerState.status === "running" ? (
                  <button type="button" className="today-dock-btn" onClick={handlePauseTimer}>
                    Pause
                  </button>
                ) : (
                  <button type="button" className="today-dock-btn" onClick={handleStartOrResumeTimer}>
                    {timerState.status === "paused" ? "Resume" : "Start"}
                  </button>
                )}

                {(timerState.status === "running" || timerState.status === "paused") && (
                  <button type="button" className="today-dock-btn" onClick={handleStopTimer}>
                    Stop
                  </button>
                )}

                {timerState.status !== "idle" && (
                  <button type="button" className="today-dock-btn is-subtle" onClick={handleResetTimer}>
                    Reset
                  </button>
                )}

                {logging.eligible ? (
                  <button
                    ref={toggleButtonRef}
                    type="button"
                    className="today-dock-btn is-accent"
                    aria-expanded={dockOpen}
                    aria-controls={panelId}
                    onClick={() => (dockOpen ? closeDrawer(false) : openDrawer())}
                  >
                    {dockOpen ? "Hide form" : "Log result"}
                  </button>
                ) : (
                  <span className="athlete-dock-disabled-note" role="status">
                    {logging.reason}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
