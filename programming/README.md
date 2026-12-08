# Programming module

**Owns:** workout and training-program design and delivery.

The initial domain model supports tenant-associated drafts, ordered structured blocks,
typed movement targets, RX/Scaled/Beginner prescriptions, and immutable versioned
publication snapshots. Format details (intervals, rounds, work/rest and time caps) are
stored as typed values. Draft creation, editing and publication resolve a unified trusted
coach context containing the active box and coach identity. Repository lookups require
both the resolved box and workout/publication ID; clients cannot select the tenant scope.

Hexagonal layout: `domain/`, `application/port/in/`, `application/port/out/`, `application/service/`, `adapter/in/`, `adapter/out/`.

Rules: own workout/programming rules. Reference exercise capabilities through an application contract, never its database entities or repositories. Keep workout structure and validation in domain/application layers.

The initial domain model includes editable, versioned `WorkoutDraft`s with ordered
structured blocks and immutable `WorkoutPublication` snapshots. Each draft is tied to
the box ID supplied from resolved trusted tenant context. Movement prescriptions can
provide RX, Scaled, and Beginner variants for athlete selection. Publications capture
the box, title, block content, scheduled date, publisher, and publish timestamp; later
draft edits advance the draft version and cannot change earlier snapshots.

The PostgreSQL adapter stores editable drafts separately from immutable publication
snapshots. Versioned content is encoded by adapter-owned JSON documents; publication
metadata and its movement metric/prescription indexes are stored in relational tables.
`GetPublishedWorkoutSnapshot` is the public application query for consumers such as
results. It requires box scope and returns the exact published snapshot with stable
exercise-based metric IDs and prescription variants available across all movements.

The HTTP adapter exposes the routes below and carries OpenAPI tags and summaries. The app module serves the generated document.

- `POST /api/coaches/workouts` to create a draft with optional structured blocks and optional planning `scheduledFor` date.
- `PUT /api/coaches/workouts/{id}`, `PUT /api/coaches/workouts/{id}/title`, `POST /api/coaches/workouts/{id}/blocks`,
  and block `PUT`, `PATCH .../position`, and `DELETE` routes to edit a draft. On `PUT /api/coaches/workouts/{id}`, omitting `scheduledFor` preserves the existing draft planning date while passing `"scheduledFor": null` clears it.
- `POST /api/coaches/workouts/{id}/publish` to publish the current immutable version
  for an explicit publish date without overwriting the draft's planning date.
- `GET /api/athletes/workouts?date=YYYY-MM-DD` to list that date's publications in
  the currently membership-verified box.
- `GET /api/athletes/publications/{id}` to read a publication in the currently
  membership-verified box context. A private publication is returned only to an
  assigned athlete. Box owners and coaches see all box publications (including private rosters) via
  `GET /api/coaches/schedule?date=YYYY-MM-DD` or `GET /api/coaches/schedule?from=YYYY-MM-DD&to=YYYY-MM-DD` (up to 31 inclusive days).
- `GET /api/coaches/workouts/{id}` reloads a draft. `PUT /api/coaches/workouts/{id}/audience`
  sets the draft to the whole box or to active athletes in that box. Publish copies
  that audience onto the immutable snapshot.
- `GET/POST/PUT/DELETE /api/coaches/day-layouts` stores named section outlines.
  `POST /api/coaches/workouts` accepts `templateId` and copies the outline into the draft.
- `GET /api/coaches/members` lists active athletes for the private-training picker.

Section names are free text. A draft section may be empty. Publishing requires every
section to have movements, instructions, or the notes format. See
[ADR 0006](../docs/decisions/0006-workout-board-library-and-private-training.md).

Requests describe workout content only; box, coach and athlete identifiers are
resolved by application context and never accepted from request bodies.

WOD-20 adds server draft listing and atomic whole-content replacement, optional rich
variant details with ordered set groups, RX_PLUS, percentage prescriptions, labeled
women's fixed loads, variant timing, explicit rest and scoring policy. Existing
BEGINNER documents remain distinct. Named drafts provide copyable benchmark definitions;
the copied block retains provenance while its prescriptions are independent.
See [ADR 0007](../docs/decisions/0007-structured-editor-prescriptions.md).
