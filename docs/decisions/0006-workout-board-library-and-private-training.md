# ADR 0006: Workout board, movement library, and private training

## Status

Accepted

## Context

Coaches need a workout day made of any number of named sections, reusable day layouts, a movement library they can edit, and a way to give a workout to one athlete or a small group. The previous editor treated section kinds as a fixed list and had no private audience.

Published snapshots are immutable. Historical publications already reference exercise ids. Roles remain `BOX_OWNER`, `COACH`, and `ATHLETE`.

## Decision

Each box keeps its own exercise rows. The first time that box's library is opened, the application copies a standard catalog into the box (`seed_key` identifies the copy). Coaches and box owners can edit or archive those copies, including the seeded ones. Archiving keeps the exercise id and the seed key, so a later catalog check does not recreate a movement the box removed. Athletes can search the library and cannot change it.

A workout section is still a `WorkoutBlock`. Its title is the coach-defined name. `BlockIntent` stays in stored documents so older snapshots load; new sections use it only as stored compatibility data. Draft sections may have no movements. A section publishes when it has movements, instructions, or the notes format. Each section can carry an optional time cap and an optional time slot. Day layout templates store the section outline only (name, format, time cap, time slot), not movements. Applying a template copies that outline into a new draft, which stays editable.

Private training is a visibility of `BOX` or `PRIVATE` on the draft and on the publication, plus assignment rows. Assignments are written in the same transaction as the immutable publication insert. Athletes see a private publication only when they are assigned. Box owners and coaches see every private publication in the box. Other athletes cannot read it or log a result against it, because result submission uses the same publication query. There is no class schedule or booking.

The programming module does not depend on the identity module. The composition root supplies the viewer (user id and whether the role may see every private workout) and the box roster.

## Consequences

- A box that archives a seeded movement keeps the gap. Adding a movement to the standard catalog later still inserts that new key.
- Old workout documents stay on schema version 1. New fields are optional.
- A private publication cannot be reassigned after publish, because publications cannot be updated.
