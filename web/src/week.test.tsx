import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import WeekCalendar from "./WeekCalendar";
import {
  buildWeekCalendar,
  formatWeekRange,
  localIsoDate,
  safeLocalIsoDate,
  sampleDemoWeek,
  shiftWeek,
  subscribeLocalDayChange,
  weekDays,
  weekStart,
} from "./week-model";
import type { WorkoutBlock } from "./workout-prescription";

const sampleBlock = (id: string, title: string, timeSlot?: string): WorkoutBlock => ({
  id,
  title,
  intent: "CONDITIONING",
  timeSlot: timeSlot ?? null,
  format: { kind: "FOR_TIME", timeCapSeconds: 600 },
  movements: [
    {
      exerciseId: `ex-${id}`,
      movementName: "Thruster",
      variants: { RX: [{ kind: "REPETITIONS", value: "21" }] },
    },
  ],
});

describe("week-model date arithmetic and calendar mapping", () => {
  it("computes box-local ISO dates around UTC midnight across time zones", () => {
    const afterUtcMidnight = new Date("2026-12-08T01:30:00Z");
    expect(localIsoDate(afterUtcMidnight, "UTC")).toBe("2026-12-08");
    expect(localIsoDate(afterUtcMidnight, "America/Los_Angeles")).toBe("2026-12-07");
    expect(localIsoDate(afterUtcMidnight, "Pacific/Auckland")).toBe("2026-12-08");

    const beforeUtcMidnight = new Date("2026-12-07T23:30:00Z");
    expect(localIsoDate(beforeUtcMidnight, "UTC")).toBe("2026-12-07");
    expect(localIsoDate(beforeUtcMidnight, "Pacific/Auckland")).toBe("2026-12-08");

    // Coach in America/Los_Angeles viewing Europe/Lisbon box on Sunday 2026-12-06 evening LA / Monday 2026-12-07 Lisbon
    const mondayBoundary = new Date("2026-12-07T01:00:00Z");
    expect(localIsoDate(mondayBoundary, "America/Los_Angeles")).toBe("2026-12-06");
    expect(safeLocalIsoDate(mondayBoundary, "Europe/Lisbon")).toBe("2026-12-07");
    expect(weekStart(localIsoDate(mondayBoundary, "America/Los_Angeles"))).toBe("2026-11-30");
    expect(weekStart(safeLocalIsoDate(mondayBoundary, "Europe/Lisbon"))).toBe("2026-12-07");
    expect(safeLocalIsoDate(mondayBoundary, "Invalid/Zone_Name")).toBe(localIsoDate(mondayBoundary));
  });

  it("notifies listeners when the box-local day rolls past midnight", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-06T23:59:45Z"));
      const observed: string[] = [];
      const stop = subscribeLocalDayChange("Europe/Lisbon", next => observed.push(next), 10_000);
      vi.advanceTimersByTime(20_000);
      expect(observed).toEqual(["2026-12-07"]);
      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it("handles Monday/Sunday, month/year rollover, leap day, and DST weeks deterministically", () => {
    expect(weekStart("2026-12-07")).toBe("2026-12-07"); // Mon
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sun
    expect(weekStart("2026-12-01")).toBe("2026-11-30"); // month rollover
    expect(weekStart("2027-01-01")).toBe("2026-12-28"); // year rollover
    expect(weekStart("2024-03-01")).toBe("2024-02-26"); // leap year
    expect(shiftWeek("2026-12-28", 1)).toBe("2027-01-04");
    expect(shiftWeek("2026-03-09", -1)).toBe("2026-03-02"); // US DST spring
    expect(weekDays("2026-10-26")).toEqual([
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
      "2026-10-31",
      "2026-11-01",
    ]);
    expect(formatWeekRange("2026-12-28")).toBe("28 Dec – 3 Jan");
  });

  it("distinguishes published snapshots, edited drafts, replanned drafts, same-title workouts, private sessions, and unscheduled drafts", () => {
    const calendar = buildWeekCalendar({
      weekStartIso: "2026-12-07",
      todayIso: "2026-12-08",
      publications: [
        // Mon: published v1 matching draft w-mon v1 (should hide duplicate Draft card)
        {
          id: "pub-mon",
          workoutId: "w-mon",
          version: 1,
          title: "Engine",
          scheduledFor: "2026-12-07",
          publishedAt: "2026-12-07T07:00:00Z",
          visibility: "BOX",
          blocks: [sampleBlock("b1", "Conditioning", "09:00")],
        },
        // Tue: published v1 while draft w-tue is now v2 on Tue (shows BOTH Published w/ edited flag AND Draft v2)
        {
          id: "pub-tue-a",
          workoutId: "w-tue",
          version: 1,
          title: "Engine",
          scheduledFor: "2026-12-08",
          publishedAt: "2026-12-07T08:00:00Z",
          visibility: "BOX",
          blocks: [sampleBlock("b2", "Strength", "10:00")],
        },
        // Tue: second private session on same date
        {
          id: "pub-tue-b",
          workoutId: "w-priv-pub",
          version: 1,
          title: "Private rehab",
          scheduledFor: "2026-12-08",
          publishedAt: "2026-12-07T09:00:00Z",
          visibility: "PRIVATE",
          assignedAthleteIds: ["ath-1"],
          blocks: [sampleBlock("b3", "Mobility")],
        },
        // Wed: another workout that shares the title "Engine" (different workoutId!)
        {
          id: "pub-wed",
          workoutId: "w-wed-other",
          version: 1,
          title: "Engine",
          scheduledFor: "2026-12-09",
          publishedAt: "2026-12-07T10:00:00Z",
          visibility: "BOX",
          blocks: [sampleBlock("b4", "Sprint")],
        },
      ],
      drafts: [
        { id: "w-mon", title: "Engine", version: 1, scheduledFor: "2026-12-07", visibility: "BOX", blocks: [sampleBlock("b1", "Conditioning", "09:00")] },
        { id: "w-tue", title: "Engine (Updated)", version: 2, scheduledFor: "2026-12-08", visibility: "BOX", blocks: [sampleBlock("b2", "Strength", "10:00")] },
        // Replanned w-wed-other? Different draft sharing title "Engine" planned for Wed stays visible!
        { id: "w-wed-draft", title: "Engine", version: 1, scheduledFor: "2026-12-09", visibility: "PRIVATE", blocks: [sampleBlock("b5", "Skill")] },
        // Draft unscheduled -> appears only in unscheduled tray
        { id: "w-unsched", title: "Benchmark Prep", version: 3, scheduledFor: null, visibility: "BOX", blocks: [sampleBlock("b6", "Test")] },
      ],
    });

    expect(calendar.days[0].published).toHaveLength(1);
    expect(calendar.days[0].published[0].hasNewerDraftContent).toBe(false);
    expect(calendar.days[0].drafts).toHaveLength(0);

    expect(calendar.days[1].isToday).toBe(true);
    expect(calendar.days[1].published).toHaveLength(2);
    expect(calendar.days[1].published[0].hasNewerDraftContent).toBe(true);
    expect(calendar.days[1].published[0].timeSlots).toEqual(["10:00"]);
    expect(calendar.days[1].drafts.map(d => d.draft.id)).toEqual(["w-tue"]);

    expect(calendar.days[2].published).toHaveLength(1);
    expect(calendar.days[2].drafts.map(d => d.draft.id)).toEqual(["w-wed-draft"]);

    expect(calendar.days[3].published).toHaveLength(0);
    expect(calendar.days[3].drafts).toHaveLength(0);

    expect(calendar.unscheduledDrafts.map(d => d.draft.id)).toEqual(["w-unsched"]);
  });
});

describe("WeekCalendar rendering", () => {
  it("renders distinct published/draft badges, detail actions, loading/error states, and unscheduled tray", () => {
    const demo = sampleDemoWeek("2026-12-08");
    const markup = renderToStaticMarkup(
      <WeekCalendar
        weekStartIso={demo.weekStartIso}
        todayIso="2026-12-08"
        selectedDate="2026-12-07"
        onSelectDate={() => undefined}
        onShiftWeek={() => undefined}
        onJumpToday={() => undefined}
        drafts={demo.drafts}
        publications={demo.publications}
        demo
        loading
        error="Could not refresh schedule"
        onOpenEmptyDay={() => undefined}
        onOpenDraft={() => undefined}
        onOpenPublication={() => undefined}
      />,
    );

    expect(markup).toContain("Demo calendar: Fictional sample week");
    expect(markup).toContain("Could not refresh schedule");
    expect(markup).toContain("Loading week schedule");
    expect(markup).toContain("Published");
    expect(markup).toContain("Draft");
    expect(markup).toContain("Private");
    expect(markup).toContain("Edited since publish (Draft v3)");
    expect(markup).toContain("Open in studio");
    expect(markup).toContain("New draft for this day");
    expect(markup).toContain("Unscheduled drafts");
    expect(markup).toContain("Unscheduled");
    expect(markup).toContain("Sample: Saturday Partner Chipper");
    expect(markup).toMatch(/<button[^>]*>Previous week<\/button>/);
    expect(markup).not.toMatch(/<button[^>]*disabled=""[^>]*>Previous week<\/button>/);

    const emptyDayMarkup = renderToStaticMarkup(
      <WeekCalendar
        weekStartIso="2026-12-07"
        todayIso="2026-12-08"
        selectedDate="2026-12-10"
        onSelectDate={() => undefined}
        onShiftWeek={() => undefined}
        onJumpToday={() => undefined}
        drafts={[]}
        publications={[]}
        onOpenEmptyDay={() => undefined}
        onOpenDraft={() => undefined}
        onOpenPublication={() => undefined}
      />,
    );
    expect(emptyDayMarkup).toContain("No workout is scheduled for this day.");
    expect(emptyDayMarkup).not.toContain("Unscheduled drafts");
  });
});
