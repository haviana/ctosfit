import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AppShell from "./AppShell";
import AthleteToday from "./AthleteToday";
import {
  classifyBlockKind,
  computeSuggestedLoad,
  createEmptyScoreFormValues,
  createTimerState,
  findMovementHistoryContext,
  formatBlockSummary,
  formatMovementTarget,
  formatPrescriptionLabel,
  formatTimerClock,
  getElapsedSeconds,
  pauseTimer,
  resetTimer,
  resolveDisplayLevels,
  resolveLoggingEligibility,
  resolvePublicationForLevel,
  startTimer,
  stopTimer,
  updateDemoPersonalBests,
  validateAndBuildScorePayload,
  type AthleteExercise,
  type AthletePersonalBest,
  type AthletePublication,
  type AthleteResult,
  type ScoreTypeKey,
} from "./athlete-today-model";
import { TodaySurface } from "./WorkoutSurfaces";

const UUID_SQUAT = "11111111-aaaa-4111-8111-111111111111";
const UUID_RUN = "22222222-bbbb-4222-8222-222222222222";
const UUID_ROW = "33333333-cccc-4333-8333-333333333333";
const UUID_PUB = "44444444-dddd-4444-8444-444444444444";
const UUID_PUB_OTHER = "55555555-eeee-4555-8555-555555555555";
const UUID_WARM = "66666666-ffff-4666-8666-666666666666";

function makeBasePublication(overrides: Partial<AthletePublication> = {}): AthletePublication {
  return {
    id: UUID_PUB,
    workoutId: "77777777-aaaa-4777-8777-777777777777",
    version: 2,
    scheduledFor: "2026-12-11",
    publishedAt: "2026-12-11T06:00:00Z",
    title: "Friday Grind",
    visibility: "BOX",
    blocks: [
      {
        id: "block-warm",
        title: "General Prep",
        intent: "WARM_UP",
        format: { kind: "NOTES" },
        scoreType: "NONE",
        timeSlot: "06:00",
        instructions: "Easy pace",
        movements: [
          {
            exerciseId: UUID_WARM,
            movementName: "Air Squat",
            variants: {
              RX: [{ kind: "REPETITIONS", value: "10" }],
              SCALED: [{ kind: "REPETITIONS", value: "8" }],
            },
          },
        ],
      },
      {
        id: "block-strength",
        title: "Front Squat",
        intent: "STRENGTH",
        format: { kind: "SETS_AND_REPS", sets: 5, restSeconds: 120 },
        scoreType: "LOAD",
        timeSlot: "06:15",
        movements: [
          {
            exerciseId: UUID_SQUAT,
            movementName: "Front Squat",
            variants: {
              RX: [
                { kind: "REPETITIONS", value: "3" },
                { kind: "PERCENTAGE_1RM", value: "80", exerciseId: UUID_SQUAT },
              ],
              SCALED: [
                { kind: "REPETITIONS", value: "3" },
                { kind: "LOAD", value: "40", femaleValue: "30", unit: "KILOGRAMS" },
              ],
            },
            variantDetails: {
              RX: {
                exerciseId: UUID_SQUAT,
                movementName: "Front Squat",
                notes: "Tempo 2-0-X-0",
                setGroups: [
                  {
                    id: "sg-1",
                    sets: 5,
                    restSeconds: 120,
                    targets: [
                      { kind: "REPETITIONS", value: "3" },
                      { kind: "PERCENTAGE_1RM", value: "80", exerciseId: UUID_SQUAT },
                    ],
                  },
                ],
              },
              SCALED: {
                exerciseId: UUID_SQUAT,
                movementName: "Front Squat",
                notes: "Move smoothly",
                setGroups: [
                  {
                    id: "sg-2",
                    sets: 5,
                    restSeconds: 120,
                    targets: [
                      { kind: "REPETITIONS", value: "3" },
                      { kind: "LOAD", value: "40", femaleValue: "30", unit: "KILOGRAMS" },
                    ],
                  },
                ],
              },
            },
          },
        ],
      },
      {
        id: "block-wod",
        title: "Track & Erg",
        intent: "CONDITIONING",
        format: { kind: "FOR_TIME", timeCapSeconds: 900 },
        scoreType: "TIME",
        timeCapSeconds: 900,
        movements: [
          {
            exerciseId: UUID_RUN,
            movementName: "Run",
            variants: {
              RX: [{ kind: "DISTANCE", value: "400", unit: "METERS" }],
              SCALED: [{ kind: "DISTANCE", value: "500", unit: "METERS" }],
            },
            variantDetails: {
              SCALED: {
                exerciseId: UUID_ROW,
                movementName: "Row",
                notes: "Erg substitution for Scaled",
                setGroups: [
                  {
                    id: "sg-sub",
                    sets: 1,
                    targets: [{ kind: "DISTANCE", value: "500", unit: "METERS" }],
                  },
                ],
              },
            },
          },
        ],
      },
    ],
    ...overrides,
  };
}

function assertHeadingOrderAndNoRawUuids(markup: string) {
  const levels = Array.from(markup.matchAll(/<h([1-6])\b/g)).map(m => Number(m[1]));
  expect(levels.length).toBeGreaterThanOrEqual(2);
  expect(levels[0]).toBe(1);
  for (let i = 1; i < levels.length; i += 1) {
    expect(levels[i]).toBeLessThanOrEqual(levels[i - 1] + 1);
  }

  const visibleText = markup
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const ariaLabels = Array.from(markup.matchAll(/aria-label="([^"]*)"/g)).map(m => m[1]);

  for (const sample of [visibleText, ...ariaLabels]) {
    expect(sample).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i);
    expect(sample).not.toContain("11111111");
    expect(sample).not.toContain("22222222");
    expect(sample).not.toContain("33333333");
    expect(sample).not.toContain("44444444");
    expect(sample).not.toContain("55555555");
  }
}

describe("prescription display, substitution, and logging eligibility", () => {
  it.each([
    ["RX", "RX"],
    ["SCALED", "Scaled"],
    ["BEGINNER", "Beginner"],
    ["RX_PLUS", "RX+"],
  ] as const)("formats %s as %s", (level, expected) => {
    expect(formatPrescriptionLabel(level)).toBe(expected);
  });

  it("collects available levels in canonical order without synthesizing Beginner", () => {
    const pub = makeBasePublication();
    expect(resolveDisplayLevels(pub)).toEqual({
      levels: ["RX", "SCALED"],
      defaultLevel: "RX",
    });

    const rxPlusOnly: AthletePublication = makeBasePublication({
      blocks: [
        {
          id: "b1",
          title: "Comp",
          intent: "CONDITIONING",
          format: { kind: "FOR_TIME" },
          scoreType: "TIME",
          movements: [
            {
              exerciseId: UUID_SQUAT,
              movementName: "Front Squat",
              variants: {
                RX_PLUS: [{ kind: "REPETITIONS", value: "21" }],
                SCALED: [{ kind: "REPETITIONS", value: "15" }],
              },
            },
          ],
        },
      ],
    });
    expect(resolveDisplayLevels(rxPlusOnly)).toEqual({
      levels: ["SCALED", "RX_PLUS"],
      defaultLevel: "SCALED",
    });
  });

  it("checks every scored movement across blocks before deduplicating exerciseId and rejects incomplete levels", () => {
    const pub = makeBasePublication();
    // Make block-wod ALSO use UUID_SQUAT cleanly in RX, but omit SCALED from block-wod.
    pub.blocks[2] = {
      ...pub.blocks[2],
      movements: [
        {
          exerciseId: UUID_SQUAT,
          movementName: "Front Squat",
          variants: {
            RX: [{ kind: "REPETITIONS", value: "21" }],
          },
        },
      ],
    };

    expect(resolveDisplayLevels(pub).levels).toEqual(["RX", "SCALED"]);
    const rxEligibility = resolveLoggingEligibility(pub, "RX");
    expect(rxEligibility.eligible).toBe(true);
    expect(rxEligibility.eligibleLevels).toEqual(["RX"]);
    expect(rxEligibility.targets.map(t => t.label)).toEqual([
      "Front Squat · Front Squat",
      "Track & Erg · Front Squat",
    ]);

    const scaledEligibility = resolveLoggingEligibility(pub, "SCALED");
    expect(scaledEligibility.eligible).toBe(false);
    expect(scaledEligibility.eligibleLevels).toEqual(["RX"]);
    expect(scaledEligibility.reason).toContain("Select RX to log a result");
  });

  it("resolves substituted movement identity for logging, standards, and format-only overrides", () => {
    const pub = makeBasePublication();
    pub.blocks[2] = {
      ...pub.blocks[2],
      variantFormats: {
        RX_PLUS: { kind: "AMRAP", durationSeconds: 600 },
      },
    };

    const catalog = new Map<string, AthleteExercise>([
      [
        UUID_ROW,
        {
          id: UUID_ROW,
          name: "Row",
          category: "Cardio",
          equipment: ["Rower"],
          defaultMeasure: "DISTANCE",
          instructions: "Keep damper between 4 and 6.",
        },
      ],
    ]);

    const scaledLogging = resolveLoggingEligibility(pub, "SCALED", catalog);
    expect(scaledLogging.eligible).toBe(true);
    expect(scaledLogging.targets.map(t => [t.exerciseId, t.movementName])).toEqual([
      [UUID_SQUAT, "Front Squat"],
      [UUID_ROW, "Row"],
    ]);

    const scaledCards = resolvePublicationForLevel(pub, "SCALED", catalog, [], []);
    const scaledRow = scaledCards[2].movements[0];
    expect(scaledRow.effectiveExerciseId).toBe(UUID_ROW);
    expect(scaledRow.isSubstituted).toBe(true);
    expect(scaledRow.standardsLines).toEqual([
      "Keep damper between 4 and 6.",
      "Erg substitution for Scaled",
    ]);

    const rxPlusCards = resolvePublicationForLevel(pub, "RX_PLUS", catalog, [], []);
    expect(rxPlusCards[2].effectiveFormat).toEqual({ kind: "AMRAP", durationSeconds: 600 });
    expect(rxPlusCards[2].movements[0].missingForLevel).toBe(true);
    expect(rxPlusCards[2].movements[0].missingReason).toContain("No RX+ prescription");
  });

  it("disables logging cleanly on unscored-only publications", () => {
    const pub = makeBasePublication({
      blocks: [
        makeBasePublication().blocks[0],
        {
          id: "block-cool",
          title: "Cooldown Stretch",
          intent: "COOLDOWN",
          format: { kind: "NOTES" },
          scoreType: "NONE",
          movements: [],
        },
      ],
    });
    const eligibility = resolveLoggingEligibility(pub, "RX");
    expect(eligibility.eligible).toBe(false);
    expect(eligibility.targets).toEqual([]);
    expect(eligibility.reason).toContain("no scored blocks");
  });

  it("ignores warm-up, cooldown, rest, and notes blocks when determining eligible levels", () => {
    const pub = makeBasePublication({
      blocks: [
        {
          id: "warm",
          title: "Warm-up",
          intent: "WARM_UP",
          format: { kind: "NOTES" },
          scoreType: "NONE",
          movements: [
            {
              exerciseId: UUID_WARM,
              movementName: "Jumping Jack",
              variants: {
                RX: [{ kind: "REPETITIONS", value: "20" }],
              },
            },
          ],
        },
        {
          id: "wod",
          title: "Sprint",
          intent: "CONDITIONING",
          format: { kind: "FOR_TIME" },
          scoreType: "TIME",
          movements: [
            {
              exerciseId: UUID_RUN,
              movementName: "Run",
              variants: {
                RX: [{ kind: "DISTANCE", value: "400", unit: "METERS" }],
                SCALED: [{ kind: "DISTANCE", value: "300", unit: "METERS" }],
              },
            },
          ],
        },
      ],
    });
    // Even though Warm-up only has RX, SCALED is eligible because warm-up is unscored.
    expect(resolveLoggingEligibility(pub, "SCALED").eligible).toBe(true);
    expect(resolveLoggingEligibility(pub, "SCALED").eligibleLevels).toEqual(["RX", "SCALED"]);
  });
});

describe("card classification and format summaries", () => {
  it("classifies blocks without changing eligibility", () => {
    expect(
      classifyBlockKind({ id: "1", title: "Anything", intent: "WARM_UP", format: { kind: "NOTES" }, movements: [] }),
    ).toBe("warm");
    expect(
      classifyBlockKind({ id: "2", title: "Warm-up Prep", intent: "ACCESSORY", format: { kind: "NOTES" }, movements: [] }),
    ).toBe("warm");
    expect(
      classifyBlockKind({ id: "2b", title: "Recovery Flow", intent: "ACCESSORY", format: { kind: "NOTES" }, movements: [] }),
    ).toBe("cool");
    expect(
      classifyBlockKind({ id: "3", title: "Cool-down Mobility", intent: "ACCESSORY", format: { kind: "NOTES" }, movements: [] }),
    ).toBe("cool");
    expect(
      classifyBlockKind({ id: "4", title: "Weightlifting Session", intent: "ACCESSORY", format: { kind: "SETS_AND_REPS" }, movements: [] }),
    ).toBe("strength");
    expect(
      classifyBlockKind({ id: "5", title: "Peak", intent: "ACCESSORY", format: { kind: "FIND_1RM" }, movements: [] }),
    ).toBe("strength");
    expect(
      classifyBlockKind({ id: "6", title: "Sprint", intent: "CONDITIONING", format: { kind: "FOR_TIME" }, movements: [] }),
    ).toBe("wod");
  });

  it("summarizes all core formats cleanly", () => {
    expect(formatBlockSummary({ kind: "FOR_TIME", repScheme: [21, 15, 9], timeCapSeconds: 900 })).toEqual({
      chip: "For time · Cap 15:00",
      scheme: "21–15–9 · For time",
    });
    expect(formatBlockSummary({ kind: "AMRAP", durationSeconds: 720, restBetweenRoundsSeconds: 60 })).toEqual({
      chip: "AMRAP 12 min",
      scheme: "AMRAP 12 min · Rest 60s between rounds",
    });
    expect(formatBlockSummary({ kind: "EMOM", intervalSeconds: 60, intervalCount: 15 })).toEqual({
      chip: "Every 60s × 15",
      scheme: "EMOM · Every 60s × 15 intervals",
    });
    expect(formatBlockSummary({ kind: "TABATA", rounds: 8, workSeconds: 20, restSeconds: 10 })).toEqual({
      chip: "Tabata · 8 rounds",
      scheme: "8 rounds · 20s work / 10s rest",
    });
    expect(formatBlockSummary({ kind: "FIND_1RM" })).toEqual({
      chip: "Find 1RM",
      scheme: null,
    });
    expect(formatBlockSummary({ kind: "SETS_AND_REPS", sets: 5, restSeconds: 120 })).toEqual({
      chip: "5 sets · Rest 2:00",
      scheme: null,
    });
  });

  it("renders men/women fixed loads as authored", () => {
    expect(
      formatMovementTarget({ kind: "LOAD", value: "43", femaleValue: "29", unit: "KILOGRAMS" }),
    ).toBe("43/29 kg");
  });
});

describe("score payloads and strict validation", () => {
  it("builds exact server-contract payloads for all 7 score types including zero", () => {
    const empty = createEmptyScoreFormValues();

    expect(
      validateAndBuildScorePayload("TIME", { ...empty, scoreInput: "08:42", timeOutcome: "TIME_CAP" }),
    ).toEqual({
      ok: true,
      payload: { type: "TIME", elapsedSeconds: 522, timeOutcome: "TIME_CAP" },
      displayText: "08:42 (Cap)",
    });

    expect(validateAndBuildScorePayload("TIME", { ...empty, scoreInput: "00:00" })).toEqual({
      ok: true,
      payload: { type: "TIME", elapsedSeconds: 0, timeOutcome: "COMPLETED" },
      displayText: "00:00",
    });

    expect(
      validateAndBuildScorePayload("LOAD", { ...empty, scoreInput: "102.5", loadUnit: "POUND" }),
    ).toEqual({
      ok: true,
      payload: { type: "LOAD", amount: 102.5, unit: "POUND" },
      displayText: "102.5 lb",
    });

    expect(validateAndBuildScorePayload("REPS", { ...empty, scoreInput: "0" })).toEqual({
      ok: true,
      payload: { type: "REPS", reps: 0 },
      displayText: "0 reps",
    });

    expect(
      validateAndBuildScorePayload("ROUNDS_AND_REPS", {
        ...empty,
        roundsInput: "5",
        additionalRepsInput: "8",
      }),
    ).toEqual({
      ok: true,
      payload: { type: "ROUNDS_AND_REPS", rounds: 5, additionalReps: 8 },
      displayText: "5 + 8",
    });

    expect(
      validateAndBuildScorePayload("DISTANCE", {
        ...empty,
        scoreInput: "1.5",
        distanceUnit: "KILOMETER",
      }),
    ).toEqual({
      ok: true,
      payload: { type: "DISTANCE", amount: 1.5, unit: "KILOMETER" },
      displayText: "1.5 km",
    });

    expect(validateAndBuildScorePayload("CALORIES", { ...empty, scoreInput: "84" })).toEqual({
      ok: true,
      payload: { type: "CALORIES", calories: 84 },
      displayText: "84 cal",
    });

    expect(
      validateAndBuildScorePayload("COMPLETION", {
        ...empty,
        completionStatus: "NOT_COMPLETED",
      }),
    ).toEqual({
      ok: true,
      payload: { type: "COMPLETION", completionStatus: "NOT_COMPLETED" },
      displayText: "Not completed",
    });

    // Ensure switched types carry zero stale fields in the returned payload
    const repsPayload = validateAndBuildScorePayload("REPS", {
      ...empty,
      scoreInput: "25",
      loadUnit: "POUND",
      timeOutcome: "DID_NOT_FINISH",
      roundsInput: "9",
    });
    expect(repsPayload.ok).toBe(true);
    if (repsPayload.ok) {
      expect(Object.keys(repsPayload.payload)).toEqual(["type", "reps"]);
    }
  });

  it.each([
    ["TIME", { scoreInput: "" }],
    ["TIME", { scoreInput: "   " }],
    ["TIME", { scoreInput: "8:42" }],
    ["TIME", { scoreInput: "00:60" }],
    ["TIME", { scoreInput: "08:42s" }],
    ["TIME", { scoreInput: "-01:00" }],
    ["TIME", { scoreInput: "99999999:00" }],
    ["LOAD", { scoreInput: "-5" }],
    ["LOAD", { scoreInput: "+50" }],
    ["LOAD", { scoreInput: "1e2" }],
    ["LOAD", { scoreInput: "" }],
    ["REPS", { scoreInput: "12.5" }],
    ["REPS", { scoreInput: "2147483648" }],
    ["ROUNDS_AND_REPS", { roundsInput: "5", additionalRepsInput: "-1" }],
    ["ROUNDS_AND_REPS", { roundsInput: "5.2", additionalRepsInput: "0" }],
    ["ROUNDS_AND_REPS", { roundsInput: "2147483648", additionalRepsInput: "0" }],
    ["DISTANCE", { scoreInput: "1e3" }],
    ["CALORIES", { scoreInput: "100abc" }],
  ] as [ScoreTypeKey, Partial<ReturnType<typeof createEmptyScoreFormValues>>][])(
    "rejects invalid %s input %j",
    (type, partial) => {
      const result = validateAndBuildScorePayload(type, {
        ...createEmptyScoreFormValues(),
        ...partial,
      });
      expect(result.ok).toBe(false);
    },
  );
});

describe("history, PR matching, and PB-based suggested load", () => {
  it("picks greatest submittedAt from unsorted history and matches PRs strictly by resultId", () => {
    const rOld: AthleteResult = {
      id: "res-1",
      publicationId: UUID_PUB_OTHER,
      metricId: UUID_SQUAT,
      prescriptionId: "RX",
      submittedAt: "2026-11-01T10:00:00Z",
      score: { type: "LOAD", amount: 110, unit: "KILOGRAM" },
    };
    const rNew: AthleteResult = {
      id: "res-2",
      publicationId: UUID_PUB_OTHER,
      metricId: UUID_SQUAT,
      prescriptionId: "RX",
      submittedAt: "2026-12-01T10:00:00Z",
      score: { type: "LOAD", amount: 110, unit: "KILOGRAM" },
    };
    const pbOnlyRes1: AthletePersonalBest[] = [
      {
        metricId: UUID_SQUAT,
        prescriptionId: "RX",
        resultId: "res-1",
        achievedAt: "2026-11-01T10:00:00Z",
        score: rOld.score,
      },
    ];

    const ctx = findMovementHistoryContext(
      [rOld, rNew],
      pbOnlyRes1,
      UUID_SQUAT,
      "RX",
      UUID_PUB,
    );
    expect(ctx.lastResult?.result.id).toBe("res-2");
    expect(ctx.lastResult?.isPr).toBe(false);
    expect(ctx.sessionResult).toBeNull();
  });

  it("uses chronological submittedAt across mixed score types and resolves session badge independently", () => {
    const dec1Load: AthleteResult = {
      id: "res-load",
      publicationId: UUID_PUB,
      metricId: UUID_SQUAT,
      prescriptionId: "RX",
      submittedAt: "2026-12-01T10:00:00Z",
      score: { type: "LOAD", amount: 100, unit: "KILOGRAM" },
    };
    const dec2Reps: AthleteResult = {
      id: "res-reps",
      publicationId: UUID_PUB_OTHER,
      metricId: UUID_SQUAT,
      prescriptionId: "RX",
      submittedAt: "2026-12-02T10:00:00Z",
      score: { type: "REPS", reps: 15 },
    };
    const pub = makeBasePublication();
    const cards = resolvePublicationForLevel(pub, "RX", new Map(), [dec1Load, dec2Reps], []);
    expect(cards[1].movements[0].lastResult?.result.id).toBe("res-reps");
    expect(cards[1].movements[0].lastResult?.displayText).toBe("15 reps");
    expect(cards[1].movements[0].sessionResult?.result.id).toBe("res-load");
    expect(cards[1].movements[0].sessionResult?.displayText).toBe("100 kg");
  });

  it("sums total sets across unequal setGroups", () => {
    const pub = makeBasePublication({
      blocks: [
        {
          id: "b-unequal",
          title: "Back Squat Waves",
          intent: "STRENGTH",
          format: { kind: "SETS_AND_REPS", sets: 5 },
          scoreType: "LOAD",
          movements: [
            {
              exerciseId: UUID_SQUAT,
              movementName: "Back Squat",
              variants: { RX: [{ kind: "REPETITIONS", value: "5" }] },
              variantDetails: {
                RX: {
                  exerciseId: UUID_SQUAT,
                  movementName: "Back Squat",
                  setGroups: [
                    { id: "g1", sets: 2, targets: [{ kind: "REPETITIONS", value: "5" }] },
                    { id: "g2", sets: 3, targets: [{ kind: "REPETITIONS", value: "3" }] },
                  ],
                },
              },
            },
          ],
        },
      ],
    });
    const cards = resolvePublicationForLevel(pub, "RX", new Map(), [], []);
    expect(cards[0].movements[0].primaryValueText).toBe("5 sets");
  });

  it("preserves winning comparable PB and separate units in updateDemoPersonalBests", () => {
    const heavierKg: AthletePersonalBest = {
      metricId: UUID_SQUAT,
      prescriptionId: "RX",
      resultId: "pb-100",
      achievedAt: "2026-12-01T10:00:00Z",
      score: { type: "LOAD", amount: 100, unit: "KILOGRAM" },
    };
    const lighterLift: AthleteResult = {
      id: "demo-60",
      publicationId: UUID_PUB,
      metricId: UUID_SQUAT,
      prescriptionId: "RX",
      submittedAt: "2026-12-02T10:00:00Z",
      score: { type: "LOAD", amount: 60, unit: "KILOGRAM" },
    };
    const kept = updateDemoPersonalBests([heavierKg], lighterLift);
    expect(kept).toEqual([heavierKg]);

    const poundLift: AthleteResult = {
      id: "demo-205lb",
      publicationId: UUID_PUB,
      metricId: UUID_SQUAT,
      prescriptionId: "RX",
      submittedAt: "2026-12-03T10:00:00Z",
      score: { type: "LOAD", amount: 205, unit: "POUND" },
    };
    const bothUnits = updateDemoPersonalBests(kept, poundLift);
    expect(bothUnits).toHaveLength(2);

    const timeCapAttempt: AthleteResult = {
      id: "demo-cap",
      publicationId: UUID_PUB,
      metricId: UUID_RUN,
      prescriptionId: "RX",
      submittedAt: "2026-12-03T11:00:00Z",
      score: { type: "TIME", elapsedSeconds: 300, timeOutcome: "TIME_CAP" },
    };
    expect(updateDemoPersonalBests(bothUnits, timeCapAttempt)).toEqual(bothUnits);
  });

  it("compares mixed kg/lb PBs across levels, rounds once to 0.1, ignores wrong exercise/units, and handles missing PBs", () => {
    const targets = [{ kind: "PERCENTAGE_1RM", value: "75", exerciseId: UUID_SQUAT }];
    const mixedPbs: AthletePersonalBest[] = [
      {
        metricId: UUID_SQUAT,
        prescriptionId: "RX",
        resultId: "pb-kg",
        achievedAt: "2026-11-01T00:00:00Z",
        score: { type: "LOAD", amount: 100, unit: "KILOGRAM" },
      },
      {
        metricId: UUID_SQUAT,
        prescriptionId: "SCALED",
        resultId: "pb-lb",
        achievedAt: "2026-11-05T00:00:00Z",
        // 225 lb * 0.45359237 = 102.058 kg > 100 kg
        score: { type: "LOAD", amount: 225, unit: "POUNDS" },
      },
      {
        metricId: UUID_SQUAT,
        prescriptionId: "RX",
        resultId: "pb-bad-unit",
        achievedAt: "2026-11-06T00:00:00Z",
        score: { type: "LOAD", amount: 999, unit: "STONE" },
      },
      {
        metricId: UUID_ROW,
        prescriptionId: "RX",
        resultId: "pb-other",
        achievedAt: "2026-11-06T00:00:00Z",
        score: { type: "LOAD", amount: 500, unit: "KILOGRAM" },
      },
    ];

    const suggested = computeSuggestedLoad(targets, UUID_SQUAT, mixedPbs);
    // 225 * 0.75 = 168.75 -> rounded once to nearest 0.1 = 168.8 lb
    expect(suggested).toEqual({
      status: "suggested",
      percentage: 75,
      amount: 168.8,
      unit: "POUND",
      unitShort: "lb",
      pbAmount: 225,
      text: "Suggested 168.8 lb · 75% of your 225 lb load PB",
    });

    expect(
      computeSuggestedLoad(
        [{ kind: "PERCENTAGE_1RM", value: "80", exerciseId: UUID_ROW }],
        UUID_SQUAT,
        mixedPbs,
      ),
    ).toBeNull();

    // Require explicit target.exerciseId matching effectiveExerciseId
    expect(
      computeSuggestedLoad(
        [{ kind: "PERCENTAGE_1RM", value: "80" }],
        UUID_SQUAT,
        mixedPbs,
      ),
    ).toBeNull();

    expect(computeSuggestedLoad(targets, UUID_SQUAT, [])).toEqual({
      status: "missing_pb",
      percentage: 75,
      text: "75% of 1RM · No load PB for this movement",
    });
  });

  it("uses the substituted exercise PB rather than the base exercise PB", () => {
    const pub = makeBasePublication({
      blocks: [
        {
          id: "b-sub-pct",
          title: "Pull Work",
          intent: "STRENGTH",
          format: { kind: "SETS_AND_REPS", sets: 3 },
          scoreType: "LOAD",
          movements: [
            {
              exerciseId: UUID_SQUAT,
              movementName: "Back Squat",
              variants: {
                RX: [{ kind: "REPETITIONS", value: "5" }],
                SCALED: [{ kind: "PERCENTAGE_1RM", value: "80", exerciseId: UUID_ROW }],
              },
              variantDetails: {
                SCALED: {
                  exerciseId: UUID_ROW,
                  movementName: "Power Clean",
                  setGroups: [
                    {
                      id: "sg-sub-pct",
                      sets: 3,
                      targets: [{ kind: "PERCENTAGE_1RM", value: "80", exerciseId: UUID_ROW }],
                    },
                  ],
                },
              },
            },
          ],
        },
      ],
    });
    const bests: AthletePersonalBest[] = [
      {
        metricId: UUID_SQUAT,
        prescriptionId: "RX",
        resultId: "pb-base",
        achievedAt: "2026-11-01T00:00:00Z",
        score: { type: "LOAD", amount: 200, unit: "KILOGRAM" },
      },
      {
        metricId: UUID_ROW,
        prescriptionId: "RX",
        resultId: "pb-sub",
        achievedAt: "2026-11-02T00:00:00Z",
        score: { type: "LOAD", amount: 90, unit: "KILOGRAM" },
      },
    ];
    const cards = resolvePublicationForLevel(pub, "SCALED", new Map(), [], bests);
    expect(cards[0].movements[0].suggestedLoad?.text).toBe(
      "Suggested 72 kg · 80% of your 90 kg load PB",
    );
  });
});

describe("monotonic timer behavior", () => {
  it("accumulates across pause/resume, handles delayed ticks, stops to whole seconds, and resets", () => {
    let t = createTimerState();
    t = startTimer(t, 1000);
    expect(getElapsedSeconds(t, 1000)).toBe(0);
    expect(getElapsedSeconds(t, 6500)).toBe(5);

    t = pauseTimer(t, 6500);
    // Delayed clock read while paused must stay frozen at 5s
    expect(getElapsedSeconds(t, 20000)).toBe(5);

    t = startTimer(t, 20000);
    // Delayed tick after resuming jumps straight to true elapsed seconds (5.5s + 60.0s = 65s)
    expect(getElapsedSeconds(t, 80000)).toBe(65);
    expect(formatTimerClock(65)).toBe("01:05");

    t = stopTimer(t, 80900);
    expect(t.status).toBe("stopped");
    expect(t.stoppedSeconds).toBe(66);

    t = resetTimer();
    expect(t.status).toBe("idle");
    expect(getElapsedSeconds(t, 90000)).toBe(0);
  });
});

describe("Athlete Today SSR inside AppShell", () => {
  it("renders signed-out demo with sample class roster, ordered headings, single nav/dock, and no raw UUIDs", () => {
    const markup = renderToStaticMarkup(
      <AppShell role="athlete" view="today" onView={() => undefined}>
        <TodaySurface />
      </AppShell>,
    );
    expect(markup).toContain("Northline (Demo)");
    expect(markup).toContain("White line");
    expect(markup).toContain("Sample class roster");
    expect(markup).toContain("Suggested 80 kg");
    expect(markup.match(/<nav\b/g)).toHaveLength(1);
    expect(markup.match(/athlete-today-dock/g)?.length).toBe(1);
    assertHeadingOrderAndNoRawUuids(markup);
  });

  it("renders live BOX, live PRIVATE, and empty states cleanly without leaking roster or UUIDs", () => {
    const pubBox = makeBasePublication();
    const boxMarkup = renderToStaticMarkup(
      <AppShell role="athlete" view="today" onView={() => undefined}>
        <AthleteToday
          mode="live"
          boxName="Northline Lisbon"
          date="2026-12-11"
          publications={[pubBox]}
          selectedPublicationId={pubBox.id}
          exercises={[]}
          history={[]}
          personalBests={[]}
        />
      </AppShell>,
    );
    expect(boxMarkup).toContain("Northline Lisbon");
    expect(boxMarkup).toContain("Published to your box");
    expect(boxMarkup).not.toContain("Sample class roster");
    expect(boxMarkup).toContain("Front Squat");
    expect(boxMarkup.match(/athlete-today-dock/g)?.length).toBe(1);
    // Uncapped Front Squat is the initial active block; must not show Track & Erg's 15:00 cap in the dock.
    expect(boxMarkup).not.toContain("dock-clock-cap");
    assertHeadingOrderAndNoRawUuids(boxMarkup);

    const pubPriv = makeBasePublication({ visibility: "PRIVATE" });
    const privateMarkup = renderToStaticMarkup(
      <AppShell role="athlete" view="today" onView={() => undefined}>
        <AthleteToday
          mode="live"
          boxName="Northline Lisbon"
          date="2026-12-11"
          publications={[pubPriv]}
          selectedPublicationId={pubPriv.id}
          exercises={[]}
          history={[]}
          personalBests={[]}
        />
      </AppShell>,
    );
    expect(privateMarkup).toContain("Assigned to you");
    expect(privateMarkup).not.toContain("Sample class roster");
    assertHeadingOrderAndNoRawUuids(privateMarkup);

    const emptyMarkup = renderToStaticMarkup(
      <AppShell role="athlete" view="today" onView={() => undefined}>
        <AthleteToday
          mode="live"
          boxName="Northline Lisbon"
          date="2026-12-11"
          publications={[]}
          exercises={[]}
          history={[]}
          personalBests={[]}
        />
      </AppShell>,
    );
    expect(emptyMarkup).toContain("No workout published for this day");
    expect(emptyMarkup).not.toContain("Sample class roster");
    assertHeadingOrderAndNoRawUuids(emptyMarkup);
  });

  it("renders legacy Beginner, RX+, substituted archived movement, and unscored-only publications safely", () => {
    const legacyPub = makeBasePublication({
      blocks: [
        {
          id: "b-leg",
          title: "Legacy Metcon",
          intent: "CONDITIONING",
          format: { kind: "FOR_TIME" },
          scoreType: "TIME",
          movements: [
            {
              exerciseId: UUID_SQUAT,
              movementName: "Front Squat",
              variants: {
                RX: [{ kind: "REPETITIONS", value: "10" }],
                BEGINNER: [{ kind: "REPETITIONS", value: "6" }],
                RX_PLUS: [{ kind: "REPETITIONS", value: "15" }],
              },
              variantDetails: {
                RX: {
                  exerciseId: UUID_ROW,
                  movementName: "Archived Row Snapshot",
                  notes: "Retained note even without catalog entry",
                  setGroups: [
                    { id: "g1", sets: 1, targets: [{ kind: "REPETITIONS", value: "10" }] },
                  ],
                },
              },
            },
          ],
        },
      ],
    });
    const markup = renderToStaticMarkup(
      <AppShell role="athlete" view="today" onView={() => undefined}>
        <AthleteToday
          mode="live"
          boxName="Northline Lisbon"
          date="2026-12-11"
          publications={[legacyPub]}
          selectedPublicationId={legacyPub.id}
          exercises={[]}
          history={[]}
          personalBests={[]}
        />
      </AppShell>,
    );
    expect(markup).toContain(">Beginner<");
    expect(markup).toContain(">RX+<");
    expect(markup).toContain("Archived Row Snapshot");
    expect(markup).toContain("Retained note even without catalog entry");
    assertHeadingOrderAndNoRawUuids(markup);

    const unscoredOnly = makeBasePublication({
      blocks: [makeBasePublication().blocks[0]],
    });
    const unscoredMarkup = renderToStaticMarkup(
      <AppShell role="athlete" view="today" onView={() => undefined}>
        <AthleteToday
          mode="live"
          boxName="Northline Lisbon"
          date="2026-12-11"
          publications={[unscoredOnly]}
          selectedPublicationId={unscoredOnly.id}
          exercises={[]}
          history={[]}
          personalBests={[]}
        />
      </AppShell>,
    );
    expect(unscoredMarkup).toContain("This workout has no scored blocks to log.");
    expect(unscoredMarkup.match(/athlete-today-dock/g)?.length).toBe(1);
    assertHeadingOrderAndNoRawUuids(unscoredMarkup);
  });
});
