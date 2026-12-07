import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DraftRow } from "./AuthenticatedWorkspace";
import BoardEditor, { DayCards } from "./BoardEditor";
import { addLibraryMovement, applyBoardDrag, filterMovements, movementReps, sampleDay, sampleLibrary, setMovementReps, setSectionReps } from "./board-model";
import { createDraftMutationRunner } from "./draft-mutations";
import { blocksToSections, ProgramSurface, workoutBlocks } from "./WorkoutSurfaces";

describe("movement library filters", () => {
  it("filters by category and search text", () => {
    expect(filterMovements(sampleLibrary, "row", "").map(item => item.name)).toEqual(["Row"]);
    expect(filterMovements(sampleLibrary, "", "Gymnastics").map(item => item.name)).toEqual(["Pull-Up", "Toes-to-Bar", "Bar Muscle-Up", "Handstand Walk"]);
    expect(filterMovements(sampleLibrary, "squat", "Cardio")).toEqual([]);
  });
});

describe("board drag model", () => {
  it("reorders sections and moves a movement between them", () => {
    const reordered = applyBoardDrag(sampleDay, "section-metcon", "section-warm", sampleLibrary);
    expect(reordered.map(section => section.name)).toEqual(["Metcon", "Warm-up", "Weightlifting"]);
    expect(applyBoardDrag(sampleDay, "section-metcon", "move-squat", sampleLibrary).map(section => section.name)).toEqual(["Warm-up", "Metcon", "Weightlifting"]);

    const moved = applyBoardDrag(sampleDay, "move-row", "section-warm", sampleLibrary);
    expect(moved[0].movements.map(movement => movement.name)).toEqual(["Row"]);
    expect(moved[2].movements.map(movement => movement.name)).toEqual(["Burpee"]);
  });

  it("drops a library movement into a section", () => {
    const next = applyBoardDrag(sampleDay, "library:lib-pullup", "section-warm", sampleLibrary);
    expect(next[0].movements.map(movement => movement.name)).toEqual(["Pull-Up"]);
  });

  it("keeps repeated additions independently draggable", () => {
    const first = addLibraryMovement(sampleDay, "section-warm", sampleLibrary[0]);
    const next = addLibraryMovement(first, "section-warm", sampleLibrary[0]);
    expect(new Set(next[0].movements.map(item => item.id)).size).toBe(2);
    const moved = applyBoardDrag(next, next[0].movements[1].id, "section-metcon", sampleLibrary);
    expect(moved[0].movements).toHaveLength(1);
    expect(moved[2].movements.at(-1)?.exerciseId).toBe("lib-squat");
  });
});

describe("sets and reps editing", () => {
  it("applies section reps to existing and newly added movements", () => {
    const section = setSectionReps({ ...sampleDay[1], formatDetails: { kind: "SETS_AND_REPS", sets: 4 } }, "8");
    expect(section.reps).toBe("8");
    expect(movementReps(section.movements[0])).toBe("8");
    const added = addLibraryMovement([section], section.id, sampleLibrary[2])[0];
    expect(movementReps(added.movements[1])).toBe("8");
    const block = workoutBlocks([added])[0];
    expect(block.format).toEqual({ kind: "SETS_AND_REPS", sets: 4 });
    expect(block.movements[0].variants.RX).toEqual([{ kind: "REPETITIONS", value: "8" }]);
    expect(block.movements[1].variants.RX).toEqual([{ kind: "REPETITIONS", value: "8" }]);
    expect(blocksToSections([block])[0].reps).toBe("8");
  });

  it("preserves a custom RX target when reordering within a section", () => {
    const section = setSectionReps({ ...sampleDay[1] }, "8");
    const next = addLibraryMovement([section], section.id, sampleLibrary[2])[0];
    const customized = { ...next, movements: [setMovementReps(next.movements[0], "5"), next.movements[1]] };
    const reordered = applyBoardDrag([customized], customized.movements[0].id, customized.movements[1].id, sampleLibrary)[0];
    expect(movementReps(reordered.movements[1])).toBe("5");
  });

  it("does not show shared reps when a loaded movement has no RX reps", () => {
    const section = setSectionReps({ ...sampleDay[1], formatDetails: { kind: "SETS_AND_REPS", sets: 4 } }, "8");
    const block = workoutBlocks([section])[0];
    const mixed = { ...block, movements: [...block.movements, { exerciseId: "load-only", movementName: "Carry", variants: { RX: [{ kind: "LOAD", value: "20", unit: "KILOGRAMS" }] } }] };
    expect(blocksToSections([mixed])[0].reps).toBe("");
  });

  it("updates RX reps in each existing set group", () => {
    const movement = setMovementReps(sampleDay[1].movements[0], "8");
    const detail = movement.variantDetails!.RX;
    const complex = { ...movement, variantDetails: { ...movement.variantDetails, RX: { ...detail, setGroups: [...detail.setGroups, { id: "second", sets: 1, targets: [{ kind: "REPETITIONS", value: "5" }] }] } } };
    const section = setSectionReps({ ...sampleDay[1], movements: [complex] }, "6");
    expect(section.movements[0].variantDetails?.RX.setGroups.flatMap(group => group.targets).map(target => target.value)).toEqual(["6", "6"]);
  });

  it("rejects blank and fractional reps", () => {
    const section = { ...sampleDay[1], formatDetails: { kind: "SETS_AND_REPS" as const, sets: 3 } };
    expect(() => workoutBlocks([{ ...section, movements: [setMovementReps(sampleDay[1].movements[0], "")] }])).toThrow("RX reps for Back Squat");
    expect(() => workoutBlocks([{ ...section, movements: [setMovementReps(sampleDay[1].movements[0], "1.5")] }])).toThrow("RX reps for Back Squat");
  });
});

describe("board editor", () => {
  function renderEditor(sections = sampleDay) {
    return renderToStaticMarkup(
      <BoardEditor
        library={sampleLibrary}
        sections={sections}
        onChange={() => undefined}
        title="Monday"
        onTitle={() => undefined}
        visibility="PRIVATE"
        onVisibility={() => undefined}
        athletes={[{ userId: "athlete-1", label: "Ada" }]}
        assignedAthleteIds={["athlete-1"]}
        onAssigned={() => undefined}
        templates={[{ id: "standard", name: "Standard" }]}
      />,
    );
  }

  it("renders editable sections, the library, and private assignment", () => {
    const markup = renderEditor();
    expect(markup).toContain("Warm-up");
    expect(markup).toContain("Metcon");
    expect(markup).toContain("Movement library");
    expect(markup).toContain("Ada");
    expect(markup).toContain("Add section");
    expect(markup).toContain("Reorder Warm-up");
    expect(markup).toContain("Reps for Weightlifting");
    expect(markup).not.toContain("RX reps for Back Squat");
    expect(markup).toContain("Add Pull-Up to selected section");
  });

  it("shows stored variants together with ordered sections and movements", () => {
    const movement = sampleDay[1].movements[0];
    const variants = {
      RX: [{ kind: "REPETITIONS" as const, value: "5" }],
      BEGINNER: [{ kind: "REPETITIONS" as const, value: "3" }],
    };
    const scaled = { kind: "DISTANCE" as const, value: "200", unit: "METERS" };
    const existing = {
      ...movement,
      variants: { ...variants, SCALED: [scaled] },
      variantDetails: {
        SCALED: { exerciseId: "substitute", movementName: "Row", setGroups: [{ id: "group", sets: 2, targets: [scaled], restSeconds: 30 }] },
      },
    };
    const strength = { ...sampleDay[1], formatDetails: { kind: "SETS_AND_REPS" as const, sets: 3 }, movements: [existing] };
    const sections = [sampleDay[0], strength, sampleDay[2]];
    const markup = renderEditor(sections);

    expect(markup.indexOf('aria-label="Reorder Warm-up"')).toBeLessThan(markup.indexOf('aria-label="Reorder Weightlifting"'));
    const summary = markup.match(/<dl class="prescription-summary"[^>]*aria-label="Prescriptions for Back Squat">.*?<\/dl>/)?.[0];
    expect(summary).toContain("--prescription-columns:4");
    expect(summary).not.toContain("grid-template-columns");
    expect(summary).toContain("<dt>RX</dt><dd>5 reps</dd>");
    expect(summary).toContain("<dt>Scaled</dt><dd><strong>Row</strong>");
    expect(summary).toContain("2 sets · 200 m · Rest 30s");
    expect(summary).toContain("<dt>Beginner (legacy)</dt><dd>3 reps</dd>");
    expect(summary).toContain("<dt>RX+</dt><dd><span>Not configured</span>");
    expect(summary!.indexOf("<dt>RX</dt>")).toBeLessThan(summary!.indexOf("<dt>Scaled</dt>"));
    expect(summary!.indexOf("<dt>Scaled</dt>")).toBeLessThan(summary!.indexOf("<dt>Beginner (legacy)</dt>"));
    expect(summary!.indexOf("<dt>Beginner (legacy)</dt>")).toBeLessThan(summary!.indexOf("<dt>RX+</dt>"));
    expect(workoutBlocks([strength])[0].movements[0].variants).toEqual({ ...variants, SCALED: [scaled] });
  });

  it("shows a cleared target as unconfigured without creating a default", () => {
    const section = setSectionReps(sampleDay[1], "");
    const markup = renderEditor([section]);
    expect(markup).toContain("<dt>RX</dt><dd><ul><li>Not configured</li></ul></dd>");
    expect(movementReps(section.movements[0])).toBe("");
  });

  it("does not offer a new Beginner prescription or a publish action in the editor", () => {
    const markup = renderEditor();
    expect(markup).not.toMatch(/beginner \(legacy\)/i);
    expect(markup).toContain("--prescription-columns:3");
    expect(markup).not.toContain("Publish snapshot");
    expect(markup).toContain("Save draft");
  });

  it("renders the daily view as section cards", () => {
    const markup = renderToStaticMarkup(<DayCards title="Monday" sections={sampleDay} visibility="PRIVATE" />);
    expect(markup).toContain("day-card");
    expect(markup).toContain("Weightlifting");
    expect(markup).toContain("Private");
  });

  it("keeps draft rename and publish as separate saved-draft forms", () => {
    const markup = renderToStaticMarkup(
      <DraftRow
        draft={{ id: "draft-1", title: "White line", version: 2, blocks: [] }}
        actions={{ call: async () => Promise.reject(new Error("unused")) }}
        onError={() => undefined}
        onBusy={() => undefined}
        onPublished={async () => undefined}
      />,
    );
    expect(markup).toContain('aria-label="Rename draft"');
    expect(markup).toContain('aria-label="Publish saved draft"');
    expect(markup).toContain("Publish snapshot");
    expect(markup.indexOf("Rename draft")).toBeLessThan(markup.indexOf("Publish saved draft"));
    expect(markup).toContain("Save title");
  });

  it("shows variant notes and legacy Beginner populated only in variantDetails without mutating workoutBlocks", () => {
    const movement = sampleDay[1].movements[0];
    const rx = [{ kind: "REPETITIONS" as const, value: "5" }];
    const beginnerDetail = {
      exerciseId: movement.exerciseId,
      movementName: movement.name,
      notes: "Use goblet squat if needed",
      setGroups: [{ id: "beg-1", sets: 3, targets: [{ kind: "REPETITIONS" as const, value: "8" }] }],
    };
    const existing = {
      ...movement,
      variants: { RX: rx },
      variantDetails: { BEGINNER: beginnerDetail },
    };
    const strength = { ...sampleDay[1], formatDetails: { kind: "SETS_AND_REPS" as const, sets: 3 }, movements: [existing] };
    const markup = renderEditor([strength]);
    const summary = markup.match(/<dl class="prescription-summary"[^>]*aria-label="Prescriptions for Back Squat">.*?<\/dl>/)?.[0];
    expect(summary).toContain("--prescription-columns:4");
    expect(summary).toContain("<dt>Beginner (legacy)</dt>");
    expect(summary).toContain("3 sets · 8 reps");
    expect(summary).toContain('<p class="prescription-notes">Use goblet squat if needed</p>');
    expect(workoutBlocks([strength])[0].movements[0]).toEqual({
      exerciseId: movement.exerciseId,
      movementName: movement.name,
      variants: { RX: rx },
      variantDetails: { BEGINNER: beginnerDetail },
    });
  });

  it("disables saved-draft and editor actions while busy", () => {
    const markup = renderToStaticMarkup(
      <DraftRow
        draft={{ id: "draft-1", title: "White line", version: 2, blocks: [] }}
        busy
        actions={{ call: async () => Promise.reject(new Error("unused")) }}
        onError={() => undefined}
        onBusy={() => undefined}
        onPublished={async () => undefined}
      />,
    );
    expect(markup).toContain('aria-label="Rename draft"');
    expect(markup).toContain('aria-label="Publish saved draft"');
    expect(markup).toMatch(/<input(?=[^>]*value="White line")(?=[^>]*disabled="")[^>]*>/);
    expect(markup).toMatch(/<input(?=[^>]*name="scheduledFor")(?=[^>]*disabled="")[^>]*>/);
    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>Save title<\/button>/);
    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>Publish snapshot<\/button>/);

    const editorMarkup = renderToStaticMarkup(
      <ProgramSurface
        library={sampleLibrary}
        initialSections={sampleDay}
        busy
        onSave={async () => undefined}
      />,
    );
    expect(editorMarkup).toMatch(/<button[^>]*disabled=""[^>]*>Save draft<\/button>/);
  });

  it("prevents publishing while a draft save is still in flight, then publishes the saved version", async () => {
    const requests: { path: string; method?: string; body?: string }[] = [];
    const busyStates: boolean[] = [];
    let resolveSave!: (draft: { id: string; title: string; version: number; blocks: [] }) => void;
    const heldSave = new Promise<{ id: string; title: string; version: number; blocks: [] }>(resolve => {
      resolveSave = resolve;
    });

    const runner = createDraftMutationRunner({
      async call<T>(path: string, init?: RequestInit) {
        requests.push({ path, method: init?.method, body: typeof init?.body === "string" ? init.body : undefined });
        if (path === "/api/coaches/workouts/draft-1" && init?.method === "PUT") {
          return heldSave as Promise<T>;
        }
        return { id: "pub-1", title: "White line v2", workoutId: "draft-1", version: 2, scheduledFor: "2026-12-08", publishedAt: "2026-12-07T15:00:00Z", blocks: [] } as T;
      },
      onBusy: state => busyStates.push(state),
    });

    const pendingSave = runner.run(call =>
      call<{ id: string; title: string; version: number; blocks: [] }>("/api/coaches/workouts/draft-1", {
        method: "PUT",
        body: JSON.stringify({ title: "White line v2", blocks: [], expectedVersion: 1 }),
      }),
    );

    expect(runner.isBusy()).toBe(true);
    expect(busyStates).toEqual([true]);

    const busyEditor = renderToStaticMarkup(
      <ProgramSurface library={sampleLibrary} initialSections={sampleDay} busy={runner.isBusy()} onSave={async () => undefined} />,
    );
    const busyRow = renderToStaticMarkup(
      <DraftRow
        draft={{ id: "draft-1", title: "White line", version: 1, blocks: [] }}
        busy={runner.isBusy()}
        actions={{ call: async () => Promise.reject(new Error("unused")) }}
        runMutation={runner.run}
        onError={() => undefined}
        onBusy={() => undefined}
        onPublished={async () => undefined}
      />,
    );
    expect(busyEditor).toMatch(/<button[^>]*disabled=""[^>]*>Save draft<\/button>/);
    expect(busyRow).toMatch(/<input(?=[^>]*value="White line")(?=[^>]*disabled="")[^>]*>/);
    expect(busyRow).toMatch(/<button[^>]*disabled=""[^>]*>Save title<\/button>/);
    expect(busyRow).toMatch(/<button[^>]*disabled=""[^>]*>Publish snapshot<\/button>/);

    const blockedPublish = await runner.run(call =>
      call("/api/coaches/workouts/draft-1/publish", {
        method: "POST",
        body: JSON.stringify({ scheduledFor: "2026-12-08" }),
      }),
    );
    expect(blockedPublish).toEqual({ skipped: true });
    expect(requests).toHaveLength(1);

    resolveSave({ id: "draft-1", title: "White line v2", version: 2, blocks: [] });
    const saveResult = await pendingSave;
    expect(saveResult).toEqual({ skipped: false, value: { id: "draft-1", title: "White line v2", version: 2, blocks: [] } });
    expect(runner.isBusy()).toBe(false);
    expect(busyStates).toEqual([true, false]);

    const readyRow = renderToStaticMarkup(
      <DraftRow
        draft={saveResult.skipped ? { id: "draft-1", title: "White line", version: 1, blocks: [] } : saveResult.value}
        busy={runner.isBusy()}
        actions={{ call: async () => Promise.reject(new Error("unused")) }}
        runMutation={runner.run}
        onError={() => undefined}
        onBusy={() => undefined}
        onPublished={async () => undefined}
      />,
    );
    expect(readyRow).toContain("Draft v2");
    expect(readyRow).toContain('value="White line v2"');
    expect(readyRow).not.toMatch(/<button[^>]*disabled=""[^>]*>Publish snapshot<\/button>/);

    const publishResult = await runner.run(call =>
      call("/api/coaches/workouts/draft-1/publish", {
        method: "POST",
        body: JSON.stringify({ scheduledFor: "2026-12-08" }),
      }),
    );
    expect(publishResult.skipped).toBe(false);
    expect(requests).toEqual([
      { path: "/api/coaches/workouts/draft-1", method: "PUT", body: JSON.stringify({ title: "White line v2", blocks: [], expectedVersion: 1 }) },
      { path: "/api/coaches/workouts/draft-1/publish", method: "POST", body: JSON.stringify({ scheduledFor: "2026-12-08" }) },
    ]);
    expect(runner.isBusy()).toBe(false);
  });

  it("renders Planned date on connected ProgramSurface and defaults DraftRow publish date from scheduledFor", () => {
    const plannedEditor = renderToStaticMarkup(
      <ProgramSurface library={sampleLibrary} initialSections={sampleDay} initialScheduledFor="2026-12-10" onSave={async () => undefined} />,
    );
    expect(plannedEditor).toContain("Planned date");
    expect(plannedEditor).toMatch(/<input(?=[^>]*type="date")(?=[^>]*value="2026-12-10")[^>]*>/);

    const plannedRow = renderToStaticMarkup(
      <DraftRow
        draft={{ id: "draft-9", title: "Thursday Engine", version: 2, blocks: [], scheduledFor: "2026-12-10" }}
        actions={{ call: async () => Promise.reject(new Error("unused")) }}
        onError={() => undefined}
        onBusy={() => undefined}
        onPublished={async () => undefined}
      />,
    );
    expect(plannedRow).toMatch(/<input(?=[^>]*name="scheduledFor")(?=[^>]*value="2026-12-10")[^>]*>/);

    const boxTodayFallbackRow = renderToStaticMarkup(
      <DraftRow
        draft={{ id: "draft-10", title: "Unscheduled", version: 1, blocks: [], scheduledFor: null }}
        defaultPublishDate="2026-12-07"
        actions={{ call: async () => Promise.reject(new Error("unused")) }}
        onError={() => undefined}
        onBusy={() => undefined}
        onPublished={async () => undefined}
      />,
    );
    expect(boxTodayFallbackRow).toMatch(/<input(?=[^>]*name="scheduledFor")(?=[^>]*value="2026-12-07")[^>]*>/);

    const missingTzFallbackRow = renderToStaticMarkup(
      <DraftRow
        draft={{ id: "draft-11", title: "Unscheduled Needs Date", version: 1, blocks: [], scheduledFor: null }}
        defaultPublishDate=""
        actions={{ call: async () => Promise.reject(new Error("unused")) }}
        onError={() => undefined}
        onBusy={() => undefined}
        onPublished={async () => undefined}
      />,
    );
    expect(missingTzFallbackRow).toMatch(/<input(?=[^>]*name="scheduledFor")(?=[^>]*value="")(?=[^>]*required="")[^>]*>/);
  });
});
