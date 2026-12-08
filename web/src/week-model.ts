import type { WorkoutBlock } from "./workout-prescription";

export type WeekDraft = {
  id: string;
  title: string;
  version: number;
  blocks: WorkoutBlock[];
  visibility?: "BOX" | "PRIVATE" | string;
  assignedAthleteIds?: string[];
  scheduledFor?: string | null;
};

export type WeekPublication = {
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

export type CalendarPublishedEntry = {
  publication: WeekPublication;
  linkedDraft: WeekDraft | null;
  hasNewerDraftContent: boolean;
  timeSlots: string[];
};

export type CalendarDraftEntry = {
  draft: WeekDraft;
  timeSlots: string[];
};

export type WeekDayModel = {
  date: string;
  weekday: string;
  dayNumber: string;
  fullLabel: string;
  isToday: boolean;
  published: CalendarPublishedEntry[];
  drafts: CalendarDraftEntry[];
};

export type WeekCalendarModel = {
  weekStartIso: string;
  weekEndIso: string;
  rangeLabel: string;
  days: WeekDayModel[];
  unscheduledDrafts: CalendarDraftEntry[];
};

export function localIsoDate(now = new Date(), timeZone?: string): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  });
  const parts = formatter.formatToParts(now);
  const year = parts.find(part => part.type === "year")?.value ?? "1970";
  const month = parts.find(part => part.type === "month")?.value ?? "01";
  const day = parts.find(part => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function safeLocalIsoDate(now = new Date(), timeZone?: string): string {
  if (timeZone) {
    try {
      return localIsoDate(now, timeZone);
    } catch {
      // Ignore invalid or unsupported time zones and fall back to browser local date.
    }
  }
  return localIsoDate(now);
}

export function subscribeLocalDayChange(
  timeZone: string | undefined,
  onChange: (isoDate: string) => void,
  intervalMs = 30_000,
): () => void {
  let lastDate = safeLocalIsoDate(new Date(), timeZone);
  const check = () => {
    const nextDate = safeLocalIsoDate(new Date(), timeZone);
    if (nextDate !== lastDate) {
      lastDate = nextDate;
      onChange(nextDate);
    }
  };
  const timer = globalThis.setInterval(check, intervalMs);
  const hasWindow = typeof window !== "undefined";
  const hasDocument = typeof document !== "undefined";
  if (hasWindow) window.addEventListener("focus", check);
  if (hasDocument) document.addEventListener("visibilitychange", check);
  return () => {
    globalThis.clearInterval(timer);
    if (hasWindow) window.removeEventListener("focus", check);
    if (hasDocument) document.removeEventListener("visibilitychange", check);
  };
}

function parseIsoDateUtc(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function toIsoDateUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, deltaDays: number): string {
  const parsed = parseIsoDateUtc(isoDate);
  parsed.setUTCDate(parsed.getUTCDate() + deltaDays);
  return toIsoDateUtc(parsed);
}

export function weekStart(isoDate: string): string {
  const parsed = parseIsoDateUtc(isoDate);
  const mondayOffset = (parsed.getUTCDay() + 6) % 7;
  parsed.setUTCDate(parsed.getUTCDate() - mondayOffset);
  return toIsoDateUtc(parsed);
}

export function weekDays(mondayIso: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDaysIso(mondayIso, index));
}

export function shiftWeek(mondayIso: string, deltaWeeks: number): string {
  return addDaysIso(mondayIso, deltaWeeks * 7);
}

const shortDayMonthFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const weekdayFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "UTC",
});

const fullDayFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export function formatWeekRange(mondayIso: string): string {
  const start = parseIsoDateUtc(mondayIso);
  const end = parseIsoDateUtc(addDaysIso(mondayIso, 6));
  return `${shortDayMonthFormatter.format(start)} – ${shortDayMonthFormatter.format(end)}`;
}

export function formatDayHeader(isoDate: string): { weekday: string; dayNumber: string; full: string } {
  const parsed = parseIsoDateUtc(isoDate);
  return {
    weekday: weekdayFormatter.format(parsed),
    dayNumber: String(parsed.getUTCDate()),
    full: fullDayFormatter.format(parsed),
  };
}

export function uniqueTimeSlots(blocks: WorkoutBlock[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const block of blocks) {
    const slot = block.timeSlot?.trim();
    if (slot && !seen.has(slot)) {
      seen.add(slot);
      result.push(slot);
    }
  }
  return result;
}

export function buildWeekCalendar({
  weekStartIso,
  todayIso,
  drafts,
  publications,
}: {
  weekStartIso: string;
  todayIso: string;
  drafts: WeekDraft[];
  publications: WeekPublication[];
}): WeekCalendarModel {
  const draftsById = new Map(drafts.map(draft => [draft.id, draft]));
  const orderedDates = weekDays(weekStartIso);

  const days: WeekDayModel[] = orderedDates.map(date => {
    const header = formatDayHeader(date);
    const dayPublications = publications.filter(publication => publication.scheduledFor === date);
    const published: CalendarPublishedEntry[] = dayPublications.map(publication => {
      const linkedDraft = draftsById.get(publication.workoutId) ?? null;
      return {
        publication,
        linkedDraft,
        hasNewerDraftContent: Boolean(linkedDraft && linkedDraft.version > publication.version),
        timeSlots: uniqueTimeSlots(publication.blocks),
      };
    });

    const dayDrafts: CalendarDraftEntry[] = drafts
      .filter(draft => {
        if (draft.scheduledFor !== date) return false;
        return !dayPublications.some(
          publication => publication.workoutId === draft.id && publication.version === draft.version,
        );
      })
      .map(draft => ({
        draft,
        timeSlots: uniqueTimeSlots(draft.blocks),
      }));

    return {
      date,
      weekday: header.weekday,
      dayNumber: header.dayNumber,
      fullLabel: header.full,
      isToday: date === todayIso,
      published,
      drafts: dayDrafts,
    };
  });

  const unscheduledDrafts: CalendarDraftEntry[] = drafts
    .filter(draft => !draft.scheduledFor)
    .map(draft => ({
      draft,
      timeSlots: uniqueTimeSlots(draft.blocks),
    }));

  return {
    weekStartIso,
    weekEndIso: orderedDates[6],
    rangeLabel: formatWeekRange(weekStartIso),
    days,
    unscheduledDrafts,
  };
}

export function sampleDemoWeek(todayIso: string): {
  weekStartIso: string;
  drafts: WeekDraft[];
  publications: WeekPublication[];
} {
  const monday = weekStart(todayIso);
  const days = weekDays(monday);
  const demoBlock = (id: string, title: string, timeSlot: string, movementName: string, reps: string): WorkoutBlock => ({
    id,
    title,
    intent: "CONDITIONING",
    timeSlot,
    format: { kind: "FOR_TIME", timeCapSeconds: 900 },
    movements: [
      {
        exerciseId: `demo-${id}`,
        movementName,
        variants: { RX: [{ kind: "REPETITIONS", value: reps }] },
      },
    ],
  });

  return {
    weekStartIso: monday,
    publications: [
      {
        id: "demo-pub-mon",
        workoutId: "demo-wod-mon",
        version: 2,
        title: "Sample: Monday Engine (21-15-9)",
        scheduledFor: days[0],
        publishedAt: `${days[0]}T06:00:00Z`,
        visibility: "BOX",
        blocks: [demoBlock("mon-a", "Conditioning", "09:00", "Thruster", "21-15-9")],
      },
      {
        id: "demo-pub-wed",
        workoutId: "demo-wod-wed",
        version: 1,
        title: "Sample: Midweek Squats & Sprint",
        scheduledFor: days[2],
        publishedAt: `${days[2]}T06:00:00Z`,
        visibility: "BOX",
        blocks: [demoBlock("wed-a", "Strength", "12:00", "Front Squat", "5")],
      },
    ],
    drafts: [
      {
        id: "demo-wod-mon",
        title: "Sample: Monday Engine (Edited v3)",
        version: 3,
        scheduledFor: days[0],
        visibility: "BOX",
        blocks: [demoBlock("mon-a", "Conditioning", "09:00", "Thruster", "21-15-9")],
      },
      {
        id: "demo-wod-thu",
        title: "Sample: Thursday GymnasticsEMOM (Draft)",
        version: 1,
        scheduledFor: days[3],
        visibility: "BOX",
        blocks: [demoBlock("thu-a", "EMOM 12", "17:00", "Toes-to-Bar", "6")],
      },
      {
        id: "demo-wod-fri",
        title: "Sample: Private Skill Session (Draft)",
        version: 1,
        scheduledFor: days[4],
        visibility: "PRIVATE",
        assignedAthleteIds: ["demo-athlete"],
        blocks: [demoBlock("fri-a", "Skill", "18:00", "Ring Muscle-Up", "3")],
      },
      {
        id: "demo-wod-unscheduled",
        title: "Sample: Saturday Partner Chipper",
        version: 1,
        scheduledFor: null,
        visibility: "BOX",
        blocks: [demoBlock("sat-a", "Chipper", "10:00", "Burpee Box Jump Over", "40")],
      },
    ],
  };
}
