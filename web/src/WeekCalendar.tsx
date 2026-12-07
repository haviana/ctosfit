import { type KeyboardEvent, useRef } from "react";
import { Button, StatusPill, Toast } from "./workspace-components";
import {
  buildWeekCalendar,
  type WeekDraft,
  type WeekPublication,
} from "./week-model";

export type WeekCalendarProps = {
  weekStartIso: string;
  todayIso: string;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onShiftWeek: (deltaWeeks: number) => void;
  onJumpToday: () => void;
  drafts: WeekDraft[];
  publications: WeekPublication[];
  loading?: boolean;
  error?: string;
  busy?: boolean;
  demo?: boolean;
  onOpenEmptyDay: (date: string) => void;
  onOpenDraft: (draftId: string, date: string) => void;
  onOpenPublication: (publication: WeekPublication) => void;
};

export default function WeekCalendar({
  weekStartIso,
  todayIso,
  selectedDate,
  onSelectDate,
  onShiftWeek,
  onJumpToday,
  drafts,
  publications,
  loading = false,
  error = "",
  busy = false,
  demo = false,
  onOpenEmptyDay,
  onOpenDraft,
  onOpenPublication,
}: WeekCalendarProps) {
  const model = buildWeekCalendar({ weekStartIso, todayIso, drafts, publications });
  const selectedDay = model.days.find(day => day.date === selectedDate) ?? model.days[0];
  const dayRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function handleDayKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % model.days.length;
    else if (event.key === "ArrowLeft") nextIndex = (index + model.days.length - 1) % model.days.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = model.days.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const targetDay = model.days[nextIndex];
    onSelectDate(targetDay.date);
    dayRefs.current[nextIndex]?.focus();
  }

  return (
    <section className="week-calendar" aria-label="Weekly programming calendar">
      <header className="week-head">
        <div>
          <p className="demo-overline">Programming · Week of {model.rangeLabel}</p>
          <h2>{model.rangeLabel}</h2>
        </div>
        <div className="week-head-tools">
          <div className="week-legend" aria-label="Session status key">
            <span><StatusPill tone="live">Published</StatusPill> Live for athletes</span>
            <span><StatusPill tone="draft">Draft</StatusPill> Coach only</span>
          </div>
          <div className="week-controls">
            <Button variant="outline" onClick={() => onShiftWeek(-1)}>Previous week</Button>
            <Button variant="outline" onClick={onJumpToday}>Today</Button>
            <Button variant="outline" onClick={() => onShiftWeek(1)}>Next week</Button>
          </div>
        </div>
      </header>

      {demo && (
        <p className="board-notice">
          Demo calendar: Fictional sample week. Sign in to load your box’s live drafts and publications.
        </p>
      )}
      {error && <Toast tone="error">{error}</Toast>}
      {loading && <p className="week-status" role="status">Loading week schedule…</p>}

      <div className="week-grid" role="group" aria-label={`Days from ${model.weekStartIso} to ${model.weekEndIso}`}>
        {model.days.map((day, index) => {
          const isSelected = day.date === selectedDay.date;
          const isEmpty = day.published.length === 0 && day.drafts.length === 0;
          return (
            <button
              key={day.date}
              ref={element => { dayRefs.current[index] = element; }}
              type="button"
              className={`week-day${day.isToday ? " is-today" : ""}${isSelected ? " is-selected" : ""}`}
              aria-pressed={isSelected}
              aria-label={`${day.fullLabel}${day.isToday ? ", Today" : ""}`}
              onClick={() => onSelectDate(day.date)}
              onKeyDown={event => handleDayKeyDown(event, index)}
            >
              <div className="week-day-head">
                <strong>{day.dayNumber}</strong>
                <span>{day.weekday}</span>
                {day.isToday && <span className="week-today-badge">Today</span>}
              </div>
              <div className="week-day-sessions">
                {isEmpty && <p className="week-empty">No workout scheduled</p>}
                {day.published.map(entry => (
                  <div key={entry.publication.id} className="week-session week-session-published">
                    <div className="week-session-meta">
                      <StatusPill tone="live">Published</StatusPill>
                      {entry.publication.visibility === "PRIVATE" && <StatusPill tone="private">Private</StatusPill>}
                      {entry.timeSlots.length > 0 && <small>{entry.timeSlots.join(" · ")}</small>}
                    </div>
                    <strong className="week-session-title">{entry.publication.title}</strong>
                    {entry.hasNewerDraftContent && entry.linkedDraft && (
                      <small className="week-session-note">Edited since publish (Draft v{entry.linkedDraft.version})</small>
                    )}
                  </div>
                ))}
                {day.drafts.map(entry => (
                  <div key={entry.draft.id} className="week-session week-session-draft">
                    <div className="week-session-meta">
                      <StatusPill tone="draft">Draft</StatusPill>
                      {entry.draft.visibility === "PRIVATE" && <StatusPill tone="private">Private</StatusPill>}
                      {entry.timeSlots.length > 0 && <small>{entry.timeSlots.join(" · ")}</small>}
                    </div>
                    <strong className="week-session-title">{entry.draft.title}</strong>
                  </div>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      <article className="week-day-detail" aria-live="polite">
        <div className="week-day-detail-head">
          <div>
            <p className="demo-overline">Selected day</p>
            <h3>{selectedDay.fullLabel}{selectedDay.isToday ? " · Today" : ""}</h3>
          </div>
          {(selectedDay.published.length > 0 || selectedDay.drafts.length > 0) && (
            <Button variant="outline" onClick={() => onOpenEmptyDay(selectedDay.date)} disabled={busy}>
              New draft for this day
            </Button>
          )}
        </div>

        {selectedDay.published.length === 0 && selectedDay.drafts.length === 0 ? (
          <div className="week-detail-empty-box">
            <p className="week-detail-empty">No workout is scheduled for this day.</p>
            <Button onClick={() => onOpenEmptyDay(selectedDay.date)} disabled={busy}>
              Open in studio
            </Button>
          </div>
        ) : (
          <div className="week-detail-list">
            {selectedDay.published.map(entry => (
              <div key={entry.publication.id} className="week-session-card week-session-card-published">
                <div className="week-session-card-head">
                  <div className="week-session-meta">
                    <StatusPill tone="live">Published v{entry.publication.version}</StatusPill>
                    {entry.publication.visibility === "PRIVATE" && <StatusPill tone="private">Private</StatusPill>}
                    {entry.timeSlots.length > 0 && <small>{entry.timeSlots.join(" · ")}</small>}
                  </div>
                  <h4>{entry.publication.title}</h4>
                  <p className="week-session-blocks">
                    {entry.publication.blocks.map(block => block.title).join(" · ") || "Structured session"}
                  </p>
                  <p className="week-session-note">
                    {entry.hasNewerDraftContent && entry.linkedDraft
                      ? `Edited since publish (Draft v${entry.linkedDraft.version}). Opening edits the source draft without changing published snapshot v${entry.publication.version}.`
                      : "Published snapshot — opening edits the underlying source draft without modifying this published workout."}
                  </p>
                </div>
                <Button onClick={() => onOpenPublication(entry.publication)} disabled={busy}>
                  Open in studio
                </Button>
              </div>
            ))}
            {selectedDay.drafts.map(entry => (
              <div key={entry.draft.id} className="week-session-card week-session-card-draft">
                <div className="week-session-card-head">
                  <div className="week-session-meta">
                    <StatusPill tone="draft">Draft v{entry.draft.version}</StatusPill>
                    {entry.draft.visibility === "PRIVATE" && <StatusPill tone="private">Private</StatusPill>}
                    {entry.timeSlots.length > 0 && <small>{entry.timeSlots.join(" · ")}</small>}
                  </div>
                  <h4>{entry.draft.title}</h4>
                  <p className="week-session-blocks">
                    {entry.draft.blocks.map(block => block.title).join(" · ") || "No blocks yet"}
                  </p>
                  <p className="week-session-note">
                    Still a draft — athletes do not see this session until it is published.
                  </p>
                </div>
                <Button onClick={() => onOpenDraft(entry.draft.id, selectedDay.date)} disabled={busy}>
                  Open in studio
                </Button>
              </div>
            ))}
          </div>
        )}
      </article>

      {model.unscheduledDrafts.length > 0 && (
        <section className="week-unscheduled" aria-labelledby="unscheduled-drafts-heading">
          <div className="week-unscheduled-head">
            <h3 id="unscheduled-drafts-heading">Unscheduled drafts</h3>
            <p className="week-session-note">
              Drafts without a planned date live here until scheduled in the studio.
            </p>
          </div>
          <div className="week-unscheduled-list">
            {model.unscheduledDrafts.map(entry => (
              <div key={entry.draft.id} className="week-unscheduled-row">
                <div className="week-session-meta">
                  <StatusPill tone="draft">Unscheduled</StatusPill>
                  {entry.draft.visibility === "PRIVATE" && <StatusPill tone="private">Private</StatusPill>}
                  <strong>{entry.draft.title}</strong>
                  <small>Draft v{entry.draft.version}{entry.timeSlots.length ? ` · ${entry.timeSlots.join(" · ")}` : ""}</small>
                </div>
                <Button variant="outline" onClick={() => onOpenDraft(entry.draft.id, "")} disabled={busy}>
                  Open in studio
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
