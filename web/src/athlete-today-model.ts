import type { BoardSection } from "./board-model";
import { parseRepScheme } from "./wod-model";
import {
  workoutFormats,
  type Movement,
  type MovementTarget,
  type SetGroup,
  type WorkoutBlock,
  type WorkoutFormat,
} from "./workout-prescription";

export type AthleteExercise = {
  id: string;
  name: string;
  category: string;
  equipment: string[];
  defaultMeasure?: string | null;
  instructions?: string | null;
};

export type AthletePublication = {
  id: string;
  title: string;
  workoutId: string;
  version: number;
  scheduledFor: string;
  publishedAt: string;
  blocks: WorkoutBlock[];
  visibility?: string;
  assignedAthleteIds?: string[];
};

export type AthleteResultScore = {
  type: string;
  amount?: number;
  unit?: string;
  elapsedSeconds?: number;
  timeOutcome?: string;
  reps?: number;
  rounds?: number;
  additionalReps?: number;
  calories?: number;
  completionStatus?: string;
};

export type AthleteResult = {
  id: string;
  publicationId: string;
  metricId: string;
  prescriptionId: string;
  submittedAt: string;
  score: AthleteResultScore;
};

export type AthletePersonalBest = {
  metricId: string;
  prescriptionId: string;
  resultId: string;
  achievedAt: string;
  score: AthleteResultScore;
};

export type ScoreTypeKey =
  | "TIME"
  | "LOAD"
  | "REPS"
  | "ROUNDS_AND_REPS"
  | "DISTANCE"
  | "CALORIES"
  | "COMPLETION";

export type TimeOutcomeKey = "COMPLETED" | "TIME_CAP" | "DID_NOT_FINISH";
export type LoadUnitKey = "KILOGRAM" | "POUND";
export type DistanceUnitKey = "METER" | "KILOMETER" | "MILE" | "FOOT";
export type CompletionStatusKey = "COMPLETED" | "NOT_COMPLETED";

export type TodayCardKind = "warm" | "strength" | "wod" | "cool";

export type EligibleScoringTarget = {
  key: string;
  blockId: string;
  blockTitle: string;
  exerciseId: string;
  movementName: string;
  label: string;
  blockScoreType?: string | null;
  blockFormat: WorkoutFormat | null;
  defaultMeasure?: string | null;
};

export type LoggingEligibility = {
  eligible: boolean;
  eligibleLevels: string[];
  targets: EligibleScoringTarget[];
  reason: string;
};

export type SuggestedLoad =
  | {
      status: "suggested";
      percentage: number;
      amount: number;
      unit: LoadUnitKey;
      unitShort: "kg" | "lb";
      pbAmount: number;
      text: string;
    }
  | {
      status: "missing_pb";
      percentage: number;
      text: string;
    };

export type LastResultSummary = {
  result: AthleteResult;
  displayText: string;
  isPr: boolean;
  isCurrentSession: boolean;
  label: string;
};

export type ResolvedMovement = {
  key: string;
  baseExerciseId: string;
  effectiveExerciseId: string;
  movementName: string;
  baseMovementName: string;
  isSubstituted: boolean;
  missingForLevel: boolean;
  missingReason: string;
  setGroups: SetGroup[];
  flatTargets: MovementTarget[];
  targetDetailLines: string[];
  primaryValueText: string;
  standardsLines: string[];
  standardsText: string | null;
  category: string | null;
  suggestedLoad: SuggestedLoad | null;
  lastResult: LastResultSummary | null;
  sessionResult: LastResultSummary | null;
};

export type ResolvedBlockCard = {
  block: WorkoutBlock;
  index: number;
  kind: TodayCardKind;
  intentLabel: string;
  effectiveFormat: WorkoutFormat | null;
  formatChip: string | null;
  schemeText: string | null;
  unscored: boolean;
  movements: ResolvedMovement[];
};

export type TimerState = {
  status: "idle" | "running" | "paused" | "stopped";
  accumulatedMs: number;
  startedAtMs: number | null;
  stoppedSeconds: number | null;
};

export type DemoRosterEntry = {
  initials: string;
  name: string;
};

export type ScoreFormValues = {
  scoreInput: string;
  roundsInput: string;
  additionalRepsInput: string;
  timeOutcome: TimeOutcomeKey;
  loadUnit: LoadUnitKey;
  distanceUnit: DistanceUnitKey;
  completionStatus: CompletionStatusKey;
};

export type ScoreValidationResult =
  | { ok: true; payload: AthleteResultScore; displayText: string }
  | { ok: false; error: string };

export const SCORE_TYPES: readonly { value: ScoreTypeKey; label: string }[] = [
  { value: "TIME", label: "Time" },
  { value: "LOAD", label: "Load" },
  { value: "REPS", label: "Reps" },
  { value: "ROUNDS_AND_REPS", label: "Rounds + reps" },
  { value: "DISTANCE", label: "Distance" },
  { value: "CALORIES", label: "Calories" },
  { value: "COMPLETION", label: "Completion" },
];

export const TIME_OUTCOMES: readonly { value: TimeOutcomeKey; label: string }[] = [
  { value: "COMPLETED", label: "Completed" },
  { value: "TIME_CAP", label: "Time cap" },
  { value: "DID_NOT_FINISH", label: "Did not finish" },
];

export const LOAD_UNITS: readonly { value: LoadUnitKey; label: string; short: "kg" | "lb" }[] = [
  { value: "KILOGRAM", label: "kg (Kilograms)", short: "kg" },
  { value: "POUND", label: "lb (Pounds)", short: "lb" },
];

export const DISTANCE_UNITS: readonly { value: DistanceUnitKey; label: string; short: string }[] = [
  { value: "METER", label: "m (Meters)", short: "m" },
  { value: "KILOMETER", label: "km (Kilometers)", short: "km" },
  { value: "MILE", label: "mi (Miles)", short: "mi" },
  { value: "FOOT", label: "ft (Feet)", short: "ft" },
];

export const COMPLETION_STATUSES: readonly { value: CompletionStatusKey; label: string }[] = [
  { value: "COMPLETED", label: "Completed" },
  { value: "NOT_COMPLETED", label: "Not completed" },
];

const CANONICAL_LEVEL_ORDER = ["RX", "SCALED", "BEGINNER", "RX_PLUS"] as const;
const MAX_KOTLIN_INT = 2_147_483_647;
const MAX_ELAPSED_SECONDS = 86_400 * 365;
const MAX_DECIMAL_AMOUNT = 1_000_000_000;
const POUNDS_TO_KG = 0.45359237;

export function formatPrescriptionLabel(level: string): string {
  switch (level) {
    case "RX":
      return "RX";
    case "SCALED":
      return "Scaled";
    case "BEGINNER":
      return "Beginner";
    case "RX_PLUS":
      return "RX+";
    default:
      return level;
  }
}

export function sortLevelKeys(keys: Iterable<string>): string[] {
  const unique = Array.from(new Set(keys)).filter(Boolean);
  return unique.sort((a, b) => {
    const aIdx = CANONICAL_LEVEL_ORDER.indexOf(a as (typeof CANONICAL_LEVEL_ORDER)[number]);
    const bIdx = CANONICAL_LEVEL_ORDER.indexOf(b as (typeof CANONICAL_LEVEL_ORDER)[number]);
    if (aIdx >= 0 && bIdx >= 0) return aIdx - bIdx;
    if (aIdx >= 0) return -1;
    if (bIdx >= 0) return 1;
    return a.localeCompare(b);
  });
}

export function resolveDisplayLevels(publication: AthletePublication): {
  levels: string[];
  defaultLevel: string;
} {
  const keys = new Set<string>();
  for (const block of publication.blocks) {
    for (const key of Object.keys(block.variantFormats ?? {})) keys.add(key);
    for (const move of block.movements) {
      for (const key of Object.keys(move.variants ?? {})) keys.add(key);
      for (const key of Object.keys(move.variantDetails ?? {})) keys.add(key);
    }
  }
  const levels = sortLevelKeys(keys);
  const defaultLevel = levels.includes("RX") ? "RX" : (levels[0] ?? "RX");
  return { levels, defaultLevel };
}

/** Matches backend WorkoutBlock.isUnscored plus empty-movement blocks that cannot carry metrics. */
export function isUnscoredBlock(block: WorkoutBlock): boolean {
  const kind = block.format?.kind ?? "";
  return (
    block.scoreType === "NONE" ||
    block.intent === "WARM_UP" ||
    block.intent === "COOLDOWN" ||
    block.intent === "COOL_DOWN" ||
    kind === "REST" ||
    kind === "NOTES" ||
    block.movements.length === 0
  );
}

function hasVariantKey(move: Movement, level: string): boolean {
  return Boolean(move.variants && Object.prototype.hasOwnProperty.call(move.variants, level));
}

export function resolveLoggingEligibility(
  publication: AthletePublication,
  selectedLevel: string,
  catalogById?: Map<string, AthleteExercise>,
): LoggingEligibility {
  const scoredBlocks = publication.blocks.filter(block => !isUnscoredBlock(block));
  const scoredMovements = scoredBlocks.flatMap(block => block.movements);

  if (scoredMovements.length === 0) {
    return {
      eligible: false,
      eligibleLevels: [],
      targets: [],
      reason: "This workout has no scored blocks to log.",
    };
  }

  const candidateLevels = sortLevelKeys(
    scoredMovements.flatMap(move => Object.keys(move.variants ?? {})),
  );
  // Backend checks every scored movement before deduplicating exerciseId.
  const eligibleLevels = candidateLevels.filter(level =>
    scoredMovements.every(move => hasVariantKey(move, level)),
  );

  if (eligibleLevels.length === 0) {
    return {
      eligible: false,
      eligibleLevels: [],
      targets: [],
      reason: "No single prescription level covers all scored movements in this workout.",
    };
  }

  if (!eligibleLevels.includes(selectedLevel)) {
    const levelNames = eligibleLevels.map(formatPrescriptionLabel).join(", ");
    return {
      eligible: false,
      eligibleLevels,
      targets: [],
      reason: `${formatPrescriptionLabel(selectedLevel)} is incomplete across scored movements. Select ${levelNames} to log a result.`,
    };
  }

  const rawTargets: {
    key: string;
    blockId: string;
    blockTitle: string;
    exerciseId: string;
    movementName: string;
    blockScoreType?: string | null;
    blockFormat: WorkoutFormat | null;
    defaultMeasure?: string | null;
  }[] = [];
  const seenKeys = new Set<string>();

  for (const block of scoredBlocks) {
    const blockFormat = block.variantFormats?.[selectedLevel] ?? block.format;
    for (const move of block.movements) {
      const detail = move.variantDetails?.[selectedLevel];
      const exerciseId = detail?.exerciseId || move.exerciseId;
      const movementName = detail?.movementName || move.movementName;
      const key = `${block.id}:${exerciseId}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      rawTargets.push({
        key,
        blockId: block.id,
        blockTitle: block.title,
        exerciseId,
        movementName,
        blockScoreType: block.scoreType,
        blockFormat,
        defaultMeasure: catalogById?.get(exerciseId)?.defaultMeasure ?? null,
      });
    }
  }

  const nameCounts = new Map<string, number>();
  for (const target of rawTargets) {
    nameCounts.set(target.movementName, (nameCounts.get(target.movementName) ?? 0) + 1);
  }
  const hasMultipleBlocks = new Set(rawTargets.map(target => target.blockId)).size > 1;

  const targets: EligibleScoringTarget[] = rawTargets.map(target => {
    const ambiguousName = (nameCounts.get(target.movementName) ?? 0) > 1;
    const label =
      ambiguousName || hasMultipleBlocks
        ? `${target.blockTitle} · ${target.movementName}`
        : target.movementName;
    return { ...target, label };
  });

  return {
    eligible: true,
    eligibleLevels,
    targets,
    reason: "",
  };
}

export function classifyBlockKind(block: WorkoutBlock): TodayCardKind {
  if (block.intent === "WARM_UP") return "warm";
  if (block.intent === "COOLDOWN" || block.intent === "COOL_DOWN") return "cool";
  if (block.intent === "STRENGTH") return "strength";
  if (block.intent === "CONDITIONING") return "wod";

  const title = block.title.trim();
  if (/\bwarm[\s-]*up\b/i.test(title)) return "warm";
  if (/\bcool[\s-]*down\b/i.test(title)) return "cool";
  if (/\b(?:mobility|prep)\b/i.test(title)) return "warm";
  if (/\b(?:recovery|stretch)\b/i.test(title)) return "cool";
  if (/\b(?:strength|weightlifting)\b/i.test(title)) return "strength";
  if (block.format?.kind === "FIND_1RM") return "strength";
  return "wod";
}

export function formatClockCompact(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatMinutesOrSeconds(seconds: number): string {
  if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} min`;
  if (seconds >= 60) return formatClockCompact(seconds);
  return `${seconds}s`;
}

export function formatBlockSummary(
  format: WorkoutFormat | null,
  blockTimeCapSeconds?: number | null,
): { chip: string | null; scheme: string | null } {
  if (!format) {
    return blockTimeCapSeconds
      ? { chip: `Cap ${formatClockCompact(blockTimeCapSeconds)}`, scheme: null }
      : { chip: null, scheme: null };
  }
  const cap = format.timeCapSeconds ?? blockTimeCapSeconds ?? null;
  switch (format.kind) {
    case "FOR_TIME": {
      const scheme = format.repScheme?.length ? `${format.repScheme.join("–")} · For time` : null;
      const chip = cap ? `For time · Cap ${formatClockCompact(cap)}` : "For time";
      return { chip, scheme };
    }
    case "AMRAP": {
      const durationText = format.durationSeconds != null ? formatMinutesOrSeconds(format.durationSeconds) : "";
      const restText =
        format.restBetweenRoundsSeconds != null ? `Rest ${format.restBetweenRoundsSeconds}s between rounds` : "";
      const parts = [durationText ? `AMRAP ${durationText}` : "AMRAP", restText].filter(Boolean);
      return {
        chip: parts[0],
        scheme: restText ? `${parts[0]} · ${restText}` : null,
      };
    }
    case "EMOM": {
      const interval = format.intervalSeconds != null ? `${format.intervalSeconds}s` : "?s";
      const count = format.intervalCount != null ? String(format.intervalCount) : "?";
      return { chip: `Every ${interval} × ${count}`, scheme: `EMOM · Every ${interval} × ${count} intervals` };
    }
    case "TABATA": {
      const rounds = format.rounds ?? "?";
      const work = format.workSeconds ?? "?";
      const rest = format.restSeconds ?? "?";
      return { chip: `Tabata · ${rounds} rounds`, scheme: `${rounds} rounds · ${work}s work / ${rest}s rest` };
    }
    case "INTERVALS": {
      const rounds = format.rounds ?? "?";
      const work = format.workSeconds ?? "?";
      const rest = format.restSeconds ?? "?";
      return { chip: `Intervals · ${rounds} rounds`, scheme: `${rounds} rounds · ${work}s work / ${rest}s rest` };
    }
    case "FIND_1RM":
      return { chip: "Find 1RM", scheme: null };
    case "SETS_AND_REPS": {
      const setsText = format.sets != null ? `${format.sets} ${format.sets === 1 ? "set" : "sets"}` : "Sets & reps";
      const restText = format.restSeconds != null ? `Rest ${formatClockCompact(format.restSeconds)}` : "";
      return { chip: restText ? `${setsText} · ${restText}` : setsText, scheme: null };
    }
    case "CHIPPER":
      return {
        chip: cap ? `Chipper · Cap ${formatClockCompact(cap)}` : "Chipper",
        scheme: null,
      };
    case "ROUNDS_AND_REPS":
      return {
        chip: format.rounds != null ? `${format.rounds} ${format.rounds === 1 ? "round" : "rounds"}` : "Rounds & reps",
        scheme: null,
      };
    case "REST":
      return {
        chip: format.durationSeconds != null ? `Rest ${formatClockCompact(format.durationSeconds)}` : "Rest",
        scheme: null,
      };
    case "NOTES":
      return { chip: "Notes", scheme: null };
    default: {
      const unknownKind = String(format.kind);
      const def = (workoutFormats as Record<string, { label: string } | undefined>)[unknownKind];
      return { chip: def?.label ?? unknownKind, scheme: null };
    }
  }
}

function unitShortName(unit?: string | null): string {
  switch (unit) {
    case "KILOGRAMS":
    case "KILOGRAM":
      return "kg";
    case "POUNDS":
    case "POUND":
      return "lb";
    case "METERS":
    case "METER":
      return "m";
    case "KILOMETERS":
    case "KILOMETER":
      return "km";
    case "MILES":
    case "MILE":
      return "mi";
    case "FEET":
    case "FOOT":
      return "ft";
    case "REPETITIONS":
      return "reps";
    case "CALORIES":
      return "cal";
    case "DURATION":
      return "s";
    default:
      return unit ? unit.toLowerCase() : "";
  }
}

export function formatMovementTarget(target: MovementTarget): string {
  if (target.kind === "PERCENTAGE_1RM") return `${target.value}% 1RM`;
  if (target.kind === "LOAD") {
    const unit = unitShortName(target.unit);
    if (target.femaleValue) return `${target.value}/${target.femaleValue}${unit ? ` ${unit}` : ""}`;
    return `${target.value}${unit ? ` ${unit}` : ""}`;
  }
  if (target.kind === "REPETITIONS") return `${target.value} reps`;
  if (target.kind === "CALORIES") return `${target.value} cal`;
  if (target.kind === "DURATION") return `${target.value} s`;
  if (target.kind === "DISTANCE") {
    const unit = unitShortName(target.unit);
    return `${target.value}${unit ? ` ${unit}` : ""}`;
  }
  const unit = unitShortName(target.unit ?? target.kind);
  return target.femaleValue
    ? `${target.value}/${target.femaleValue}${unit ? ` ${unit}` : ""}`
    : `${target.value}${unit ? ` ${unit}` : ""}`;
}

function formatCompactPrimaryTarget(target: MovementTarget): string {
  if (target.kind === "REPETITIONS") return `${target.value} reps`;
  if (target.kind === "CALORIES") return `${target.value} cal`;
  if (target.kind === "DISTANCE") return formatMovementTarget(target);
  if (target.kind === "DURATION") return `${target.value} s`;
  if (target.kind === "PERCENTAGE_1RM") return `${target.value}%`;
  return formatMovementTarget(target);
}

function normalizeLoadUnit(unit?: string | null): LoadUnitKey | null {
  if (unit === "KILOGRAM" || unit === "KILOGRAMS") return "KILOGRAM";
  if (unit === "POUND" || unit === "POUNDS") return "POUND";
  return null;
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatDisplayDecimal(value: number): string {
  const rounded = roundToOneDecimal(value);
  return Object.is(rounded, -0) ? "0" : Number(rounded.toFixed(1)).toString();
}

export function computeSuggestedLoad(
  targets: MovementTarget[],
  effectiveExerciseId: string,
  personalBests: AthletePersonalBest[],
): SuggestedLoad | null {
  const pctTarget = targets.find(target => {
    if (target.kind !== "PERCENTAGE_1RM") return false;
    if (target.exerciseId !== effectiveExerciseId) return false;
    const pct = Number(target.value);
    return Number.isFinite(pct) && pct > 0;
  });
  if (!pctTarget) return null;

  const percentage = Number(pctTarget.value);
  let bestCandidate: {
    amount: number;
    unit: LoadUnitKey;
    unitShort: "kg" | "lb";
    normalizedKg: number;
    achievedAtMs: number;
  } | null = null;

  for (const pb of personalBests) {
    if (pb.metricId !== effectiveExerciseId) continue;
    if (pb.score.type !== "LOAD") continue;
    const amount = pb.score.amount;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) continue;
    const unit = normalizeLoadUnit(pb.score.unit);
    if (!unit) continue;

    const normalizedKg = unit === "POUND" ? amount * POUNDS_TO_KG : amount;
    const achievedAtMs = Date.parse(pb.achievedAt);
    const safeAchievedAtMs = Number.isFinite(achievedAtMs) ? achievedAtMs : -Infinity;

    if (
      !bestCandidate ||
      normalizedKg > bestCandidate.normalizedKg ||
      (normalizedKg === bestCandidate.normalizedKg && safeAchievedAtMs > bestCandidate.achievedAtMs)
    ) {
      bestCandidate = {
        amount,
        unit,
        unitShort: unit === "POUND" ? "lb" : "kg",
        normalizedKg,
        achievedAtMs: safeAchievedAtMs,
      };
    }
  }

  if (!bestCandidate) {
    return {
      status: "missing_pb",
      percentage,
      text: `${percentage}% of 1RM · No load PB for this movement`,
    };
  }

  const calculated = roundToOneDecimal(bestCandidate.amount * (percentage / 100));
  return {
    status: "suggested",
    percentage,
    amount: calculated,
    unit: bestCandidate.unit,
    unitShort: bestCandidate.unitShort,
    pbAmount: bestCandidate.amount,
    text: `Suggested ${formatDisplayDecimal(calculated)} ${bestCandidate.unitShort} · ${percentage}% of your ${formatDisplayDecimal(bestCandidate.amount)} ${bestCandidate.unitShort} load PB`,
  };
}

export function formatScoreDisplay(score: AthleteResultScore): string {
  switch (score.type) {
    case "TIME": {
      const clock = formatTimerClock(score.elapsedSeconds ?? 0);
      if (score.timeOutcome === "TIME_CAP") return `${clock} (Cap)`;
      if (score.timeOutcome === "DID_NOT_FINISH") return `${clock} (DNF)`;
      return clock;
    }
    case "LOAD":
      return `${score.amount ?? 0} ${unitShortName(score.unit) || score.unit || ""}`.trim();
    case "DISTANCE":
      return `${score.amount ?? 0} ${unitShortName(score.unit) || score.unit || ""}`.trim();
    case "REPS":
      return `${score.reps ?? 0} reps`;
    case "ROUNDS_AND_REPS":
      return `${score.rounds ?? 0} + ${score.additionalReps ?? 0}`;
    case "CALORIES":
      return `${score.calories ?? 0} cal`;
    case "COMPLETION":
      return score.completionStatus === "COMPLETED" ? "Completed" : "Not completed";
    default:
      return score.type;
  }
}

export function findMovementHistoryContext(
  history: AthleteResult[],
  personalBests: AthletePersonalBest[],
  effectiveExerciseId: string,
  selectedLevel: string,
  currentPublicationId: string,
): { lastResult: LastResultSummary | null; sessionResult: LastResultSummary | null } {
  const prIds = new Set(personalBests.map(pb => pb.resultId));
  const candidates = history
    .filter(row => row.metricId === effectiveExerciseId && row.prescriptionId === selectedLevel)
    .slice()
    .sort((a, b) => {
      const ta = Date.parse(a.submittedAt);
      const tb = Date.parse(b.submittedAt);
      const safeA = Number.isFinite(ta) ? ta : -Infinity;
      const safeB = Number.isFinite(tb) ? tb : -Infinity;
      return safeB - safeA;
    });

  const toSummary = (result: AthleteResult | undefined): LastResultSummary | null => {
    if (!result) return null;
    const isPr = prIds.has(result.id);
    const isCurrentSession = result.publicationId === currentPublicationId;
    const displayText = formatScoreDisplay(result.score);
    const levelText = formatPrescriptionLabel(selectedLevel);
    const prefix = isCurrentSession ? `Logged this session (${levelText})` : `Last (${levelText})`;
    return {
      result,
      displayText,
      isPr,
      isCurrentSession,
      label: `${prefix} · ${displayText}${isPr ? " · PR" : ""}`,
    };
  };

  const sessionMatch = candidates.find(row => row.publicationId === currentPublicationId);
  const latestMatch = candidates[0];

  return {
    lastResult: toSummary(latestMatch),
    sessionResult: toSummary(sessionMatch),
  };
}

function scoreComparabilityKey(score: AthleteResultScore): string | null {
  switch (score.type) {
    case "LOAD":
      return score.unit ? `LOAD:${score.unit}` : null;
    case "TIME":
      return score.timeOutcome === "COMPLETED" ? "TIME:COMPLETED" : null;
    case "REPS":
      return "REPS";
    case "ROUNDS_AND_REPS":
      return "ROUNDS_AND_REPS";
    case "DISTANCE":
      return score.unit ? `DISTANCE:${score.unit}` : null;
    case "CALORIES":
      return "CALORIES";
    case "COMPLETION":
      return "COMPLETION";
    default:
      return null;
  }
}

function isStrictlyBetterScore(candidate: AthleteResultScore, incumbent: AthleteResultScore): boolean {
  switch (candidate.type) {
    case "LOAD":
    case "DISTANCE":
      return (candidate.amount ?? 0) > (incumbent.amount ?? 0);
    case "TIME":
      return (candidate.elapsedSeconds ?? Infinity) < (incumbent.elapsedSeconds ?? Infinity);
    case "REPS":
      return (candidate.reps ?? 0) > (incumbent.reps ?? 0);
    case "ROUNDS_AND_REPS": {
      const cRounds = candidate.rounds ?? 0;
      const iRounds = incumbent.rounds ?? 0;
      return cRounds !== iRounds
        ? cRounds > iRounds
        : (candidate.additionalReps ?? 0) > (incumbent.additionalReps ?? 0);
    }
    case "CALORIES":
      return (candidate.calories ?? 0) > (incumbent.calories ?? 0);
    case "COMPLETION":
      return (
        (candidate.completionStatus === "COMPLETED" ? 1 : 0) >
        (incumbent.completionStatus === "COMPLETED" ? 1 : 0)
      );
    default:
      return false;
  }
}

/** Updates in-memory demo personal bests using backend score comparison and comparability groups. */
export function updateDemoPersonalBests(
  existing: AthletePersonalBest[],
  result: AthleteResult,
): AthletePersonalBest[] {
  const newKey = scoreComparabilityKey(result.score);
  if (!newKey) return existing;

  let foundComparable = false;
  const updated = existing.map(pb => {
    if (
      pb.metricId === result.metricId &&
      pb.prescriptionId === result.prescriptionId &&
      scoreComparabilityKey(pb.score) === newKey
    ) {
      foundComparable = true;
      return isStrictlyBetterScore(result.score, pb.score)
        ? {
            metricId: result.metricId,
            prescriptionId: result.prescriptionId,
            resultId: result.id,
            achievedAt: result.submittedAt,
            score: result.score,
          }
        : pb;
    }
    return pb;
  });

  if (foundComparable) return updated;

  return [
    ...updated,
    {
      metricId: result.metricId,
      prescriptionId: result.prescriptionId,
      resultId: result.id,
      achievedAt: result.submittedAt,
      score: result.score,
    },
  ];
}

export function inferDefaultScoreType(
  block: WorkoutBlock | undefined,
  effectiveFormat: WorkoutFormat | null | undefined,
  catalogDefaultMeasure?: string | null,
): ScoreTypeKey | "" {
  const explicit = block?.scoreType;
  if (
    explicit === "TIME" ||
    explicit === "LOAD" ||
    explicit === "REPS" ||
    explicit === "ROUNDS_AND_REPS" ||
    explicit === "DISTANCE" ||
    explicit === "CALORIES" ||
    explicit === "COMPLETION"
  ) {
    return explicit;
  }

  switch (effectiveFormat?.kind) {
    case "FOR_TIME":
    case "CHIPPER":
      return "TIME";
    case "FIND_1RM":
      return "LOAD";
    case "AMRAP":
    case "ROUNDS_AND_REPS":
      return "ROUNDS_AND_REPS";
    default:
      break;
  }

  switch (catalogDefaultMeasure) {
    case "WEIGHT":
      return "LOAD";
    case "REPS":
      return "REPS";
    case "CALORIES":
      return "CALORIES";
    case "DISTANCE":
      return "DISTANCE";
    case "TIME":
      return "TIME";
    default:
      return "";
  }
}

function buildMovementPrimarySummary(setGroups: SetGroup[], flatTargets: MovementTarget[]): {
  targetDetailLines: string[];
  primaryValueText: string;
} {
  if (setGroups.length > 0) {
    const lines = setGroups.map(group => {
      const targetText = group.targets.map(formatMovementTarget).join(" · ");
      const setsPrefix = group.sets > 1 ? `${group.sets} × ` : "";
      const restSuffix = group.restSeconds ? ` · Rest ${formatClockCompact(group.restSeconds)}` : "";
      return `${setsPrefix}${targetText}${restSuffix}`.trim();
    });
    const firstGroup = setGroups[0];
    const firstPrimary = firstGroup.targets.length
      ? formatCompactPrimaryTarget(firstGroup.targets[0])
      : "";
    const totalSets = setGroups.reduce((sum, group) => sum + group.sets, 0);
    const primaryValueText =
      setGroups.length > 1
        ? `${totalSets} ${totalSets === 1 ? "set" : "sets"}`
        : firstGroup.sets > 1 && firstPrimary
          ? `${firstGroup.sets} × ${firstPrimary}`
          : firstPrimary;
    return { targetDetailLines: lines, primaryValueText };
  }

  if (flatTargets.length > 0) {
    return {
      targetDetailLines: [flatTargets.map(formatMovementTarget).join(" · ")],
      primaryValueText: formatCompactPrimaryTarget(flatTargets[0]),
    };
  }

  return { targetDetailLines: [], primaryValueText: "" };
}

export function resolvePublicationForLevel(
  publication: AthletePublication,
  selectedLevel: string,
  catalogById: Map<string, AthleteExercise>,
  history: AthleteResult[],
  personalBests: AthletePersonalBest[],
): ResolvedBlockCard[] {
  return publication.blocks.map((block, index) => {
    const effectiveFormat = block.variantFormats?.[selectedLevel] ?? block.format;
    const unscored = isUnscoredBlock(block);
    const kind = classifyBlockKind(block);
    const { chip, scheme } = formatBlockSummary(effectiveFormat, block.timeCapSeconds);
    const intentLabel = (block.intent || kind).replaceAll("_", " ");

    const movements: ResolvedMovement[] = block.movements.map((move, moveIndex) => {
      const detail = move.variantDetails?.[selectedLevel];
      const flatTargets = move.variants?.[selectedLevel] ?? [];
      const hasDetail = Boolean(detail);
      const hasVariants = hasVariantKey(move, selectedLevel) && flatTargets.length > 0;
      const missingForLevel = !hasDetail && !hasVariants;

      const effectiveExerciseId = detail?.exerciseId || move.exerciseId;
      const movementName = detail?.movementName || move.movementName;
      const isSubstituted = Boolean(detail && detail.exerciseId && detail.exerciseId !== move.exerciseId);
      const setGroups = detail?.setGroups ?? [];
      const allTargets = setGroups.length ? setGroups.flatMap(group => group.targets) : flatTargets;

      const catalog = catalogById.get(effectiveExerciseId);
      const catalogStandard = catalog?.instructions?.trim() || null;
      const variantNote = detail?.notes?.trim() || null;
      const standardsLines: string[] = [];
      if (catalogStandard) standardsLines.push(catalogStandard);
      if (variantNote && variantNote !== catalogStandard) standardsLines.push(variantNote);

      const { targetDetailLines, primaryValueText } = missingForLevel
        ? { targetDetailLines: [], primaryValueText: "" }
        : buildMovementPrimarySummary(setGroups, flatTargets);

      const suggestedLoad = missingForLevel
        ? null
        : computeSuggestedLoad(allTargets, effectiveExerciseId, personalBests);

      const { lastResult, sessionResult } = findMovementHistoryContext(
        history,
        personalBests,
        effectiveExerciseId,
        selectedLevel,
        publication.id,
      );

      return {
        key: `${block.id}:${move.exerciseId}:${moveIndex}`,
        baseExerciseId: move.exerciseId,
        effectiveExerciseId,
        movementName,
        baseMovementName: move.movementName,
        isSubstituted,
        missingForLevel,
        missingReason: missingForLevel
          ? `No ${formatPrescriptionLabel(selectedLevel)} prescription for ${move.movementName}.`
          : "",
        setGroups,
        flatTargets,
        targetDetailLines,
        primaryValueText,
        standardsLines,
        standardsText: standardsLines.length ? standardsLines.join(" · ") : null,
        category: catalog?.category ?? null,
        suggestedLoad,
        lastResult,
        sessionResult,
      };
    });

    return {
      block,
      index,
      kind,
      intentLabel,
      effectiveFormat,
      formatChip: chip,
      schemeText: scheme,
      unscored,
      movements,
    };
  });
}

export function resolveHumanMovementName(
  metricId: string,
  publications: AthletePublication[],
  catalogById: Map<string, AthleteExercise>,
): string {
  const fromCatalog = catalogById.get(metricId)?.name;
  for (const pub of publications) {
    for (const block of pub.blocks) {
      for (const move of block.movements) {
        if (move.exerciseId === metricId) return move.movementName;
        for (const detail of Object.values(move.variantDetails ?? {})) {
          if (detail.exerciseId === metricId) return detail.movementName;
        }
      }
    }
  }
  return fromCatalog || "Movement result";
}

export function resolveHumanPublicationName(
  publicationId: string,
  publications: AthletePublication[],
): string | null {
  return publications.find(pub => pub.id === publicationId)?.title ?? null;
}

export function createEmptyScoreFormValues(): ScoreFormValues {
  return {
    scoreInput: "",
    roundsInput: "",
    additionalRepsInput: "",
    timeOutcome: "COMPLETED",
    loadUnit: "KILOGRAM",
    distanceUnit: "METER",
    completionStatus: "COMPLETED",
  };
}

export function validateAndBuildScorePayload(
  scoreType: ScoreTypeKey | "",
  values: ScoreFormValues,
): ScoreValidationResult {
  if (!scoreType) {
    return { ok: false, error: "Choose a score type before saving." };
  }

  switch (scoreType) {
    case "TIME": {
      const trimmed = values.scoreInput.trim();
      if (!/^\d{2,}:[0-5]\d$/.test(trimmed)) {
        return {
          ok: false,
          error: "Enter elapsed time as mm:ss with two second digits in 00–59 (for example, 08:42).",
        };
      }
      const [minPart, secPart] = trimmed.split(":");
      const minutes = Number(minPart);
      const seconds = Number(secPart);
      const elapsedSeconds = minutes * 60 + seconds;
      if (
        !Number.isSafeInteger(elapsedSeconds) ||
        elapsedSeconds < 0 ||
        elapsedSeconds > MAX_ELAPSED_SECONDS
      ) {
        return { ok: false, error: "Elapsed time is too large." };
      }
      if (!TIME_OUTCOMES.some(item => item.value === values.timeOutcome)) {
        return { ok: false, error: "Choose a valid time outcome." };
      }
      const payload: AthleteResultScore = {
        type: "TIME",
        elapsedSeconds,
        timeOutcome: values.timeOutcome,
      };
      return { ok: true, payload, displayText: formatScoreDisplay(payload) };
    }
    case "LOAD": {
      const trimmed = values.scoreInput.trim();
      if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
        return { ok: false, error: "Enter a non-negative number for load (for example, 80 or 82.5)." };
      }
      const amount = Number(trimmed);
      if (!Number.isFinite(amount) || amount < 0 || amount > MAX_DECIMAL_AMOUNT) {
        return { ok: false, error: "Load amount is out of range." };
      }
      if (!LOAD_UNITS.some(item => item.value === values.loadUnit)) {
        return { ok: false, error: "Choose a valid load unit." };
      }
      const payload: AthleteResultScore = {
        type: "LOAD",
        amount,
        unit: values.loadUnit,
      };
      return { ok: true, payload, displayText: formatScoreDisplay(payload) };
    }
    case "REPS": {
      const trimmed = values.scoreInput.trim();
      if (!/^\d+$/.test(trimmed)) {
        return { ok: false, error: "Enter a whole non-negative number of reps." };
      }
      const reps = Number(trimmed);
      if (!Number.isSafeInteger(reps) || reps < 0 || reps > MAX_KOTLIN_INT) {
        return { ok: false, error: "Reps count is out of range." };
      }
      const payload: AthleteResultScore = { type: "REPS", reps };
      return { ok: true, payload, displayText: formatScoreDisplay(payload) };
    }
    case "ROUNDS_AND_REPS": {
      const roundsTrimmed = values.roundsInput.trim();
      const repsTrimmed = values.additionalRepsInput.trim();
      if (!/^\d+$/.test(roundsTrimmed) || !/^\d+$/.test(repsTrimmed)) {
        return { ok: false, error: "Enter non-negative whole numbers for both rounds and additional reps." };
      }
      const rounds = Number(roundsTrimmed);
      const additionalReps = Number(repsTrimmed);
      if (
        !Number.isSafeInteger(rounds) ||
        !Number.isSafeInteger(additionalReps) ||
        rounds < 0 ||
        additionalReps < 0 ||
        rounds > MAX_KOTLIN_INT ||
        additionalReps > MAX_KOTLIN_INT
      ) {
        return { ok: false, error: "Rounds or additional reps exceed the allowed range." };
      }
      const payload: AthleteResultScore = {
        type: "ROUNDS_AND_REPS",
        rounds,
        additionalReps,
      };
      return { ok: true, payload, displayText: formatScoreDisplay(payload) };
    }
    case "DISTANCE": {
      const trimmed = values.scoreInput.trim();
      if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
        return { ok: false, error: "Enter a non-negative number for distance." };
      }
      const amount = Number(trimmed);
      if (!Number.isFinite(amount) || amount < 0 || amount > MAX_DECIMAL_AMOUNT) {
        return { ok: false, error: "Distance is out of range." };
      }
      if (!DISTANCE_UNITS.some(item => item.value === values.distanceUnit)) {
        return { ok: false, error: "Choose a valid distance unit." };
      }
      const payload: AthleteResultScore = {
        type: "DISTANCE",
        amount,
        unit: values.distanceUnit,
      };
      return { ok: true, payload, displayText: formatScoreDisplay(payload) };
    }
    case "CALORIES": {
      const trimmed = values.scoreInput.trim();
      if (!/^\d+$/.test(trimmed)) {
        return { ok: false, error: "Enter a whole non-negative number of calories." };
      }
      const calories = Number(trimmed);
      if (!Number.isSafeInteger(calories) || calories < 0 || calories > MAX_KOTLIN_INT) {
        return { ok: false, error: "Calories count is out of range." };
      }
      const payload: AthleteResultScore = { type: "CALORIES", calories };
      return { ok: true, payload, displayText: formatScoreDisplay(payload) };
    }
    case "COMPLETION": {
      if (!COMPLETION_STATUSES.some(item => item.value === values.completionStatus)) {
        return { ok: false, error: "Choose a completion status." };
      }
      const payload: AthleteResultScore = {
        type: "COMPLETION",
        completionStatus: values.completionStatus,
      };
      return { ok: true, payload, displayText: formatScoreDisplay(payload) };
    }
  }
}

export function createTimerState(): TimerState {
  return {
    status: "idle",
    accumulatedMs: 0,
    startedAtMs: null,
    stoppedSeconds: null,
  };
}

export function startTimer(state: TimerState, nowMs: number): TimerState {
  if (state.status === "running") return state;
  const accumulatedMs = state.status === "paused" ? state.accumulatedMs : 0;
  return {
    status: "running",
    accumulatedMs,
    startedAtMs: nowMs,
    stoppedSeconds: null,
  };
}

export function pauseTimer(state: TimerState, nowMs: number): TimerState {
  if (state.status !== "running" || state.startedAtMs == null) return state;
  const elapsedMs = state.accumulatedMs + Math.max(0, nowMs - state.startedAtMs);
  return {
    status: "paused",
    accumulatedMs: elapsedMs,
    startedAtMs: null,
    stoppedSeconds: null,
  };
}

export function stopTimer(state: TimerState, nowMs: number): TimerState {
  if (state.status === "idle" || state.status === "stopped") return state;
  const totalMs =
    state.status === "running" && state.startedAtMs != null
      ? state.accumulatedMs + Math.max(0, nowMs - state.startedAtMs)
      : state.accumulatedMs;
  const stoppedSeconds = Math.floor(Math.max(0, totalMs) / 1000);
  return {
    status: "stopped",
    accumulatedMs: stoppedSeconds * 1000,
    startedAtMs: null,
    stoppedSeconds,
  };
}

export function resetTimer(): TimerState {
  return createTimerState();
}

export function getElapsedSeconds(state: TimerState, nowMs: number): number {
  if (state.status === "running" && state.startedAtMs != null) {
    return Math.floor(Math.max(0, state.accumulatedMs + Math.max(0, nowMs - state.startedAtMs)) / 1000);
  }
  if (state.status === "stopped" && state.stoppedSeconds != null) {
    return state.stoppedSeconds;
  }
  return Math.floor(Math.max(0, state.accumulatedMs) / 1000);
}

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function resolveAudienceLabel(visibility: string | undefined, mode: "demo" | "live"): string {
  if (mode === "demo") return "Demo · Sample data";
  return visibility === "PRIVATE" ? "Assigned to you" : "Published to your box";
}

function buildSectionBlocks(sections: BoardSection[]): WorkoutBlock[] {
  return sections.map(section => {
    let format = section.formatDetails ?? null;
    if (!format) {
      if (section.format === "FIND_1RM") {
        format = { kind: "FIND_1RM" };
      } else if (section.format in workoutFormats) {
        const kind = section.format as keyof typeof workoutFormats;
        const cap = section.timeCapSeconds ? Number(section.timeCapSeconds) : null;
        let repScheme: number[] | undefined;
        if (kind === "FOR_TIME" && section.repSchemeText) {
          try {
            const parsed = parseRepScheme(section.repSchemeText);
            if (parsed.length) repScheme = parsed;
          } catch {
            repScheme = undefined;
          }
        }
        format = {
          kind,
          ...(cap && Number.isFinite(cap) && cap > 0 ? { timeCapSeconds: cap } : {}),
          ...(repScheme ? { repScheme } : {}),
        };
      }
    }

    return {
      id: section.id,
      title: section.name,
      intent: section.intent ?? inferIntentFromBoardSection(section),
      format,
      instructions: section.instructions ?? null,
      partnerMode: section.partnerMode ?? null,
      scoreType: section.scoreType ?? null,
      variantFormats: section.variantFormats ?? {},
      benchmarkId: section.benchmarkId ?? null,
      benchmarkName: section.benchmarkName ?? null,
      timeCapSeconds: section.timeCapSeconds ? Number(section.timeCapSeconds) || null : null,
      timeSlot: section.timeSlot || null,
      movements: section.movements.map(move => {
        const defaultTargets: MovementTarget[] =
          section.reps && /^\d+$/.test(section.reps.trim())
            ? [{ kind: "REPETITIONS", value: section.reps.trim() }]
            : [{ kind: "REPETITIONS", value: "10" }];
        const variants =
          move.variants && Object.keys(move.variants).length > 0
            ? move.variants
            : { RX: defaultTargets };
        return {
          exerciseId: move.exerciseId,
          movementName: move.name,
          variants,
          variantDetails: move.variantDetails ?? {},
        };
      }),
    };
  });
}

function inferIntentFromBoardSection(section: BoardSection): string {
  const lower = section.name.toLowerCase();
  if (/warm|prep|mobility/.test(lower)) return "WARM_UP";
  if (/cool|stretch|recovery/.test(lower)) return "COOLDOWN";
  if (/strength|weightlifting|lift/.test(lower)) return "STRENGTH";
  if (section.format === "FIND_1RM") return "STRENGTH";
  return "CONDITIONING";
}

export function adaptBoardSectionsToPublication(
  title: string,
  sections: BoardSection[],
  visibility?: string,
): AthletePublication {
  return {
    id: "demo-publication-board",
    workoutId: "demo-workout-board",
    version: 1,
    title: title || "Monday",
    scheduledFor: "2026-12-04",
    publishedAt: "2026-12-04T06:00:00Z",
    visibility: visibility ?? "BOX",
    blocks: buildSectionBlocks(sections),
  };
}

export function createDefaultDemoTodayData(): {
  boxName: string;
  publication: AthletePublication;
  exercises: AthleteExercise[];
  history: AthleteResult[];
  personalBests: AthletePersonalBest[];
  roster: DemoRosterEntry[];
} {
  const frontSquatId = "demo-ex-front-squat";
  const runId = "demo-ex-run";
  const rowId = "demo-ex-row";
  const ohsId = "demo-ex-ohs";
  const rowEasyId = "demo-ex-warm-row";
  const stretchId = "demo-ex-stretch";

  const exercises: AthleteExercise[] = [
    {
      id: frontSquatId,
      name: "Front Squat",
      category: "Barbell",
      equipment: ["Barbell", "Rack"],
      defaultMeasure: "WEIGHT",
      instructions: "Elbows high in the rack position. Hip crease clears below the top of the knee.",
    },
    {
      id: runId,
      name: "Run",
      category: "Cardio",
      equipment: [],
      defaultMeasure: "DISTANCE",
      instructions: "Complete the outdoor 400 m loop around the north block.",
    },
    {
      id: rowId,
      name: "Row",
      category: "Cardio",
      equipment: ["Rower"],
      defaultMeasure: "DISTANCE",
      instructions: "Drive through the heels and finish the stroke cleanly before releasing the handle.",
    },
    {
      id: ohsId,
      name: "Overhead Squat",
      category: "Barbell",
      equipment: ["Barbell"],
      defaultMeasure: "WEIGHT",
      instructions: "Keep active shoulders overhead with arms locked out and heels planted through the bottom.",
    },
    {
      id: rowEasyId,
      name: "Row & Mobility Flow",
      category: "Cardio",
      equipment: ["Rower", "PVC Pipe"],
      defaultMeasure: "DISTANCE",
      instructions: "200 m easy row, 10 air squats, and 8 PVC pass-throughs per round.",
    },
    {
      id: stretchId,
      name: "Couch Stretch & Thoracic Opener",
      category: "Mobility",
      equipment: ["Mat"],
      defaultMeasure: "TIME",
      instructions: "Hold 60 seconds per side with steady nasal breathing.",
    },
  ];

  const publication: AthletePublication = {
    id: "demo-pub-white-line-v3",
    workoutId: "demo-workout-white-line",
    title: "White line",
    version: 3,
    scheduledFor: "2026-12-04",
    publishedAt: "2026-12-04T06:00:00Z",
    visibility: "BOX",
    blocks: [
      {
        id: "demo-block-warm",
        title: "Easy prep",
        intent: "WARM_UP",
        format: { kind: "NOTES" },
        scoreType: "NONE",
        timeSlot: "06:00",
        instructions: "2 rounds at conversational pace before lifting.",
        movements: [
          {
            exerciseId: rowEasyId,
            movementName: "Row & Mobility Flow",
            variants: {
              RX: [{ kind: "DISTANCE", value: "200", unit: "METERS" }],
              SCALED: [{ kind: "DISTANCE", value: "200", unit: "METERS" }],
              BEGINNER: [{ kind: "DISTANCE", value: "150", unit: "METERS" }],
            },
          },
        ],
      },
      {
        id: "demo-block-strength",
        title: "Front squat cycle",
        intent: "STRENGTH",
        format: { kind: "SETS_AND_REPS", sets: 5, restSeconds: 120 },
        scoreType: "LOAD",
        timeSlot: "06:12",
        instructions: "Build tension at the bottom and stand smoothly. Two warm-up sets before working weights.",
        movements: [
          {
            exerciseId: frontSquatId,
            movementName: "Front Squat",
            variants: {
              RX: [
                { kind: "REPETITIONS", value: "3" },
                { kind: "PERCENTAGE_1RM", value: "80", exerciseId: frontSquatId },
              ],
              SCALED: [
                { kind: "REPETITIONS", value: "3" },
                { kind: "PERCENTAGE_1RM", value: "65", exerciseId: frontSquatId },
              ],
              BEGINNER: [
                { kind: "REPETITIONS", value: "8" },
                { kind: "LOAD", value: "20", unit: "KILOGRAMS" },
              ],
            },
            variantDetails: {
              RX: {
                exerciseId: frontSquatId,
                movementName: "Front Squat",
                notes: "Last set RPE 8. Keep elbows up on every rep.",
                setGroups: [
                  {
                    id: "fs-rx",
                    sets: 5,
                    restSeconds: 120,
                    targets: [
                      { kind: "REPETITIONS", value: "3" },
                      { kind: "PERCENTAGE_1RM", value: "80", exerciseId: frontSquatId },
                    ],
                  },
                ],
              },
              SCALED: {
                exerciseId: frontSquatId,
                movementName: "Front Squat",
                notes: "Focus on clean torso angle and steady depth.",
                setGroups: [
                  {
                    id: "fs-sc",
                    sets: 5,
                    restSeconds: 120,
                    targets: [
                      { kind: "REPETITIONS", value: "3" },
                      { kind: "PERCENTAGE_1RM", value: "65", exerciseId: frontSquatId },
                    ],
                  },
                ],
              },
              BEGINNER: {
                exerciseId: frontSquatId,
                movementName: "Front Squat (Goblet / Light Bar)",
                notes: "Use a single light dumbbell if front rack is uncomfortable.",
                setGroups: [
                  {
                    id: "fs-beg",
                    sets: 5,
                    restSeconds: 90,
                    targets: [
                      { kind: "REPETITIONS", value: "8" },
                      { kind: "LOAD", value: "20", unit: "KILOGRAMS" },
                    ],
                  },
                ],
              },
            },
          },
        ],
      },
      {
        id: "demo-block-wod",
        title: "White line metcon",
        intent: "CONDITIONING",
        format: { kind: "FOR_TIME", timeCapSeconds: 1200 },
        scoreType: "TIME",
        timeCapSeconds: 1200,
        timeSlot: "06:30",
        instructions: "5 rounds for time. First round is a pace check; break the squats before bar speed drops.",
        movements: [
          {
            exerciseId: runId,
            movementName: "Run",
            variants: {
              RX: [{ kind: "DISTANCE", value: "400", unit: "METERS" }],
              SCALED: [{ kind: "DISTANCE", value: "300", unit: "METERS" }],
              BEGINNER: [{ kind: "DISTANCE", value: "200", unit: "METERS" }],
            },
            variantDetails: {
              RX: {
                exerciseId: runId,
                movementName: "Run",
                notes: "Hold a sustainable cadence so you enter the barbell under control.",
                setGroups: [
                  {
                    id: "run-rx",
                    sets: 5,
                    targets: [{ kind: "DISTANCE", value: "400", unit: "METERS" }],
                  },
                ],
              },
              SCALED: {
                exerciseId: runId,
                movementName: "Run",
                setGroups: [
                  {
                    id: "run-sc",
                    sets: 5,
                    targets: [{ kind: "DISTANCE", value: "300", unit: "METERS" }],
                  },
                ],
              },
              BEGINNER: {
                exerciseId: rowId,
                movementName: "Row",
                notes: "Row substitution in place of outdoor loop.",
                setGroups: [
                  {
                    id: "row-beg",
                    sets: 5,
                    targets: [{ kind: "DISTANCE", value: "200", unit: "METERS" }],
                  },
                ],
              },
            },
          },
          {
            exerciseId: ohsId,
            movementName: "Overhead Squat",
            variants: {
              RX: [
                { kind: "REPETITIONS", value: "15" },
                { kind: "LOAD", value: "43", femaleValue: "29", unit: "KILOGRAMS" },
              ],
              SCALED: [
                { kind: "REPETITIONS", value: "15" },
                { kind: "LOAD", value: "29", femaleValue: "20", unit: "KILOGRAMS" },
              ],
              BEGINNER: [
                { kind: "REPETITIONS", value: "12" },
                { kind: "LOAD", value: "20", femaleValue: "15", unit: "KILOGRAMS" },
              ],
            },
            variantDetails: {
              RX: {
                exerciseId: ohsId,
                movementName: "Overhead Squat",
                notes: "Barbell starts from the floor; squat snatching the first rep is allowed.",
                setGroups: [
                  {
                    id: "ohs-rx",
                    sets: 5,
                    targets: [
                      { kind: "REPETITIONS", value: "15" },
                      { kind: "LOAD", value: "43", femaleValue: "29", unit: "KILOGRAMS" },
                    ],
                  },
                ],
              },
              SCALED: {
                exerciseId: ohsId,
                movementName: "Overhead Squat",
                notes: "Choose a weight you can move in at most 2 sets each round.",
                setGroups: [
                  {
                    id: "ohs-sc",
                    sets: 5,
                    targets: [
                      { kind: "REPETITIONS", value: "15" },
                      { kind: "LOAD", value: "29", femaleValue: "20", unit: "KILOGRAMS" },
                    ],
                  },
                ],
              },
              BEGINNER: {
                exerciseId: ohsId,
                movementName: "Overhead Squat",
                notes: "Training bar or PVC allowed to maintain overhead mechanics.",
                setGroups: [
                  {
                    id: "ohs-beg",
                    sets: 5,
                    targets: [
                      { kind: "REPETITIONS", value: "12" },
                      { kind: "LOAD", value: "20", femaleValue: "15", unit: "KILOGRAMS" },
                    ],
                  },
                ],
              },
            },
          },
        ],
      },
      {
        id: "demo-block-cool",
        title: "Reset & breathe",
        intent: "COOLDOWN",
        format: { kind: "NOTES" },
        scoreType: "NONE",
        timeSlot: "06:52",
        instructions: "Bring heart rate down before clearing equipment.",
        movements: [
          {
            exerciseId: stretchId,
            movementName: "Couch Stretch & Thoracic Opener",
            variants: {
              RX: [{ kind: "DURATION", value: "120" }],
              SCALED: [{ kind: "DURATION", value: "120" }],
              BEGINNER: [{ kind: "DURATION", value: "120" }],
            },
          },
        ],
      },
    ],
  };

  const history: AthleteResult[] = [
    {
      id: "demo-res-fs-1",
      publicationId: "demo-pub-prior-squat",
      metricId: frontSquatId,
      prescriptionId: "RX",
      submittedAt: "2026-11-27T07:10:00Z",
      score: { type: "LOAD", amount: 100, unit: "KILOGRAM" },
    },
    {
      id: "demo-res-wod-prev",
      publicationId: "demo-pub-prior-loop",
      metricId: ohsId,
      prescriptionId: "RX",
      submittedAt: "2026-11-18T18:45:00Z",
      score: { type: "TIME", elapsedSeconds: 862, timeOutcome: "COMPLETED" },
    },
  ];

  const personalBests: AthletePersonalBest[] = [
    {
      metricId: frontSquatId,
      prescriptionId: "RX",
      resultId: "demo-res-fs-1",
      achievedAt: "2026-11-27T07:10:00Z",
      score: { type: "LOAD", amount: 100, unit: "KILOGRAM" },
    },
    {
      metricId: ohsId,
      prescriptionId: "RX",
      resultId: "demo-res-wod-prev",
      achievedAt: "2026-11-18T18:45:00Z",
      score: { type: "TIME", elapsedSeconds: 862, timeOutcome: "COMPLETED" },
    },
  ];

  const roster: DemoRosterEntry[] = [
    { initials: "JR", name: "Joana Reis (fictional)" },
    { initials: "TG", name: "Tomás Gomes (fictional)" },
    { initials: "IF", name: "Inês Ferreira (fictional)" },
    { initials: "MR", name: "Maya Ribeiro (fictional)" },
  ];

  return {
    boxName: "Northline (Demo)",
    publication,
    exercises,
    history,
    personalBests,
    roster,
  };
}
