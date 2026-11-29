# WOD-21 workout format support

## Objective and acceptance

A coach can select AMRAP, EMOM, For Time, Tabata, intervals, rounds and reps,
sets and reps, or chipper and enter the relevant format fields. Any of these
formats can prescribe partner work.
The existing API stores those fields with the block's ordered movement
prescriptions. Drafts and immutable publications must round-trip the values
and athletes must see the format and fields on the published workout.

Partner means two athletes with an explicit block rule (shared work or
synchronized). Coaches can add ordered movements to prescribe a chipper.
For a multi-movement publication, the athlete selects the movement attributed
to an individual result. Team enrollment, partner identity, and team score
submission are outside scope.

Existing JSON records and published versions must still read with the same
semantics. The feature extends the JSON payload without a database migration.
Keep new partner metadata out of historical records. Retain decoding when
rolling back UI behavior after any partner blocks have been saved.

## Plan and verification

1. Extend the programming domain and existing HTTP and PostgreSQL mappings.
   Keep status, tenant checks, movements, snapshots and scoring unchanged.
2. Add typed format inputs to the current coach form and render format details
   in coach drafts and athlete publications.
3. Verify all nine payloads and render paths, partner domain validation,
   PostgreSQL draft/publication round-tripping and existing regression checks.
4. Open a focused PR after independent review.

This is an additive format contract. Pre-implementation approval is not
required by repository policy. Human review and merge apply as usual.
