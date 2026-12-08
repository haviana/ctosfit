# WOD-87 Weekly programming calendar for coaches

## Goal
Give coaches a Monday–Sunday weekly programming calendar (`Week` view) showing both planned drafts and immutable published snapshots cleanly distinguished, with a direct path to open any day, draft, or published session in the coach studio (`Program` view) without losing workspace state.

## Scope and behavior
- **Coach navigation**: Add a `Week` navigation tab for coaches right before `Program`. Athletes do not see `Week` or `Program`.
- **Optional editable draft planning date (`scheduledFor`)**:
  - `WorkoutDraft.scheduledFor` is stored additively in `WorkoutDocument` JSONB (`schemaVersion = 1`, zero SQL migrations) and is never emitted into `WorkoutPublication` `content_json`.
  - `POST /api/coaches/workouts` accepts optional `scheduledFor`; `PUT /api/coaches/workouts/{workoutId}` distinguishes omitted `scheduledFor` (preserves existing draft date) from explicit `null` (clears the planned date) in the same single versioned write (`expectedVersion`).
  - `PublishWorkout` continues using the explicit publish request's `scheduledFor` date for the immutable snapshot. Replanning a draft never modifies earlier published snapshots.
  - Draft visibility and authorization still resolve exclusively from authenticated coach membership (`boxId`) and audience rules — never from dates.
- **Weekly schedule range read**:
  - Extend `GET /api/coaches/schedule` to accept either `?date=YYYY-MM-DD` or `?from=YYYY-MM-DD&to=YYYY-MM-DD` (rejecting missing, blank, mixed, invalid, reversed, or `> 31`-day ranges with `400`).
  - Back range reads with one indexed query on `workout_publications(box_id, scheduled_for, published_at DESC)` and one batched box-scoped `workout_assignments` query, applying identical viewer visibility filtering and private roster redaction as single-day reads.
  - Keep athlete schedule endpoints (`GET /api/athletes/workouts?date=`) day-only and publication-only.
- **Box timezone profile**:
  - Expose `GET /api/boxes/current` (inbound `GetBoxProfile` / `GetBoxProfileService` in `box`, `BoxController.current()` and `.authenticated()` rule in `SecurityConfiguration.kt` in `app`, resolving tenant exclusively through `RequestTenantContextResolver.current()`).
  - Load the selected box's IANA `timeZone` in `AuthenticatedWorkspace.tsx` so "Today", week defaults, and athlete today date use the box time zone (not the browser's) and roll over cleanly at box midnight.
  - If `GET /api/boxes/current` fails, surface the error via `Toast`, clear the unscheduled publish date default (`""`), and require an explicit publish date until the box time zone loads.
- **Calendar presentation & studio handoff**:
  - Use box-local calendar dates (`localIsoDate`) and DST-safe UTC ISO date arithmetic so Monday–Sunday navigation stays accurate around midnight and DST transitions.
  - Distinguish **Published** snapshots, **Draft** plans, edited-since-publish drafts (`Draft vN` when newer than the day's snapshot, or replanned drafts), and **Unscheduled** drafts (in a dedicated tray).
  - Opening an empty day prefills `Planned date` in the studio; opening a draft loads that draft (keeping or falling back to that day); opening a published snapshot loads its underlying source draft while preserving its planned date and clarifying that edits do not alter the published snapshot.
  - Remove `:${view}` from `<Workspace key>` and keep the coach studio mounted via `.coach-panel[hidden]` inside `<Workspace>` so switching between `Week` and `Program` preserves unsaved edits within the same session/box/role while still clearing private state on session, box, or role switches.
  - `DraftRow` tracks controlled `publishDate` + `publishDateEdited` state so midnight rollover updates untouched default dates without overwriting a coach's explicit selection.
  - Watch `actualNavView` to cancel delayed `openDraftById` responses on any view transition (including `Program -> Account`), and guard week fetches and delayed week publishes with sequence counters plus `activeWeekStartRef` + `canApply()` so stale or out-of-order responses never overwrite a newly selected week.

## Non-goals
- Auto-publishing planned drafts on calendar dates.
- SQL schema migrations or multi-month/recurrence scheduling rules.
- Exposing drafts or week-range schedule endpoints to athletes.

## Risk & verification
- **Risk class**: **High-risk full-stack change** (`box`, `programming`, `app`, and `web`) under `governance/approval-workflow.md`, because it adds a `SecurityConfiguration.kt` matcher and tenant-scoped `GET /api/boxes/current` plus tenant-scoped range queries (`GET /api/coaches/schedule?from=&to=`). **Independent human approval is required before merge**; the solo-founder self-merge exception does not apply.
- **Verification**: Domain/application/MockMvc tests, PostgreSQL Testcontainers tenant-isolation & JSONB legacy-read tests (`require-tenant-isolation-results.sh`), Vitest unit & SSR component tests, Headless Chrome verification across desktop/narrow mobile viewports, and CI checks on PR head.
