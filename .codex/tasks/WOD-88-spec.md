# WOD-88 Redesign athlete today for phone

## Goal
Replace the desktop/card-list Athlete Today experience inside `/athlete` (and signed-out Athlete Today demo) with a phone-first, dark-themed workout sheet modeled after the Ctosfit redesign prototype while strictly preserving backend immutable publication contracts, tenant isolation, and typed result submission rules.

## Scope and behavior
- **Frontend-only change (Option a)**: Zero backend endpoints, domain changes, security rules, or database migrations are added or modified.
- **Explicit product decisions**:
  1. **Live audience vs. demo roster**:
     - Live authenticated `BOX` sessions display `"Published to your box"`.
     - Live authenticated `PRIVATE` sessions display `"Assigned to you"`.
     - Coach-authored block `timeSlot` values render on their respective blocks when present.
     - Never invent class times, coach names, headcounts, or peer attendee lists in live sessions.
     - Signed-out demo displays an explicitly labeled `"Sample class roster"` strip with fictional athletes (for example, `JR`, `TG`, `IF`, `MR`) and no `/api/` requests.
  2. **PB-based suggested load estimate**:
     - WOD-67 (personal 1RM tracking) is deferred; existing `LOAD` personal bests cannot verify single-rep maxes.
     - Only `PERCENTAGE_1RM` targets whose `exerciseId` matches the effective movement compute a suggestion.
     - Among the athlete's valid `LOAD` PBs for that effective exercise (`KILOGRAM`/`KILOGRAMS`, `POUND`/`POUNDS`), compare normalized weights (`1 lb = 0.45359237 kg`), pick the largest normalized PB, multiply by `percentage / 100`, round once to nearest `0.1`, and display in the winning PB's unit with an explicit basis label (e.g., `"Suggested 80 kg · 80% of your 100 kg load PB"`), or `"No load PB for this movement"` when absent.
     - Fixed male/female prescribed loads render as authored.
- **Unified Today component & single selected prescription**:
  - Replace the duplicated `TodaySurface` + `PublicationCard` composition in `AuthenticatedWorkspace.tsx` with one unified `AthleteToday` view driven by a pure `athlete-today-model.ts` domain/view model.
  - Display prescription options from published `variants`, `variantDetails`, and `variantFormats` using canonical order/labels (`RX`, `Scaled`, `Beginner`, `RX+`). Default to `RX` if present, else the first available level. Never synthesize `BEGINNER` from `SCALED` or `RX+`.
  - Resolve movements from `variantDetails[level]` first (using substituted `exerciseId`, snapshot `movementName`, ordered `setGroups`, `notes`), otherwise base movement + `variants[level]`. Retain block order and render missing prescriptions inline without dropping the block.
  - Strictly distinguish **display availability** from **logging eligibility** (`GetPublishedWorkoutSnapshotService.kt:20-28`): exclude `scoreType === "NONE"`, `WARM_UP`, `COOLDOWN`/`COOL_DOWN`, `REST`, `NOTES`, or empty-movement blocks; require the selected level to exist in `variants` for every remaining scored movement across the publication (before deduplicating `exerciseId`s). Disable logging with a clear reason if empty or incomplete.
  - Submit the exact `(publicationId, metricId, prescriptionId, score)` triple matching the selected level's effective scored `exerciseId`.
- **Standards, Last Result, PRs, and no raw UUID leakage**:
  - Load `GET /api/athletes/exercises` on Athlete `Today` as well as `Library`, adding nullable `instructions` to `Exercise`. Isolate catalog failures on `Today` from the publication load (while preserving lost-box / 401 handling and stale sequence guards).
  - Merge catalog `instructions` with selected `variantDetails[level]?.notes` (deduplicating identical text) inside an accessible per-movement expandable `Standards` toggle (`aria-expanded`, `aria-controls`). Fall back to snapshot name and notes when archived movements are absent.
  - Compute "Last result" from current-box history sorted by `submittedAt`, labeled by movement/session human names (with a separate session-logged badge when `publicationId` matches and PR badge only when `best.resultId === result.id`). Omit raw UUIDs and 8-character UUID prefixes from visible text and accessible labels.
- **Cards, Result Dock, Monotonic Timer, and Mobile Layout**:
  - Render one part card per block in coach order (`WARM_UP` -> `warm`, `COOLDOWN`/`COOL_DOWN` -> `cool`, `STRENGTH`/title-matched strength/`FIND_1RM` -> `strength`, otherwise `wod`), preserving original block titles and authored `timeSlot`, `instructions`, partner mode, benchmark name, and format chips (`FOR_TIME` ladder & cap, `AMRAP` duration & rest, `EMOM` interval x count, `TABATA`/`INTERVALS` rounds & work/rest, `FIND_1RM`, `SETS_AND_REPS`, `CHIPPER`, `ROUNDS_AND_REPS`, `REST`, `NOTES`), using `variantFormats[level] ?? block.format`.
  - Support all 7 score types (`TIME`, `LOAD`, `REPS`, `ROUNDS_AND_REPS`, `DISTANCE`, `CALORIES`, `COMPLETION`) with whole-input validation, zero tolerance where valid, rejection of signs/exponents/overflow/`00:60`/blanks, clean clearing of unrelated score fields on type switches, pending-submit lock, and input retention on error.
  - Monotonic timer (`start`/`pause`/`stop`/`reset`): captures whole seconds on `stop`, fills a pristine `TIME` field or reveals an explicit `"Use timer time"` button when edited/cleared, leaves manual scores untouched on `reset`, clears intervals on unmount, and resets on date/publication/box/account switches.
  - Position the dock directly above `AppShell`'s `--athlete-tabbar-clearance` (`z-index: 15` under `.app-shell-tabbar`'s `z-index: 20`) with matching bottom content/scroll padding and a scrollable expanded panel for software-keyboard heights and `320 px` width without horizontal overflow and with `>= 44 px` touch targets.

## Non-goals
- New backend athlete roster/attendance endpoints, class booking/waitlists, or database migrations.
- Athlete horizontal week strip / weekly schedule calendar (tracked separately).
- Verified personal 1RM records (WOD-67).

## Risk & verification
- **Risk class**: **Medium** per `governance/approval-workflow.md` (frontend UI/UX redesign; zero backend, auth, tenant-resolution, or persistence changes).
- **Verification**:
  - `npm --prefix web test` (comprehensive Vitest unit tests + React SSR tests in `<AppShell role="athlete" view="today">`).
  - `npm --prefix web run build` (`tsc --noEmit && vite build`).
  - Headless Chrome CDP E2E across `390x844`, `320x700`, `1440x900`, and `390x420` (demo mode, authenticated BOX & PRIVATE workflows, catalog/save error isolation, timer/dock interactions, layout bounds, keyboard nav & focus restoration).
  - Real API-backed flow against local Spring Boot + ephemeral PostgreSQL (coach publishes prescription with `% 1RM` + fixed loads -> athlete views Today, standards, suggested load, logs result against exact publication version).
  - Full backend gate (`./gradlew clean test build` with Docker + `bash scripts/require-tenant-isolation-results.sh`), `git diff --check`, and independent read-only code review.
