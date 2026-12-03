# ADR 0007: Structured workout editor prescriptions

## Status
Proposed with WOD-20; requires review before merge.

## Decision
Programming owns additive structured movement variant details and ordered set groups. RX_PLUS is a new prescription value; BEGINNER remains a distinct legacy value. Percentage loads reference the prescribed exercise and express a percentage only. Personal 1RM resolution belongs to WOD-67. Optional women's fixed loads complement the existing fixed amount; these are prescription labels, not athlete profile fields.

Blocks carry explicit scoring policy and optional variant timing overrides. Timed rest sections and rest after set groups are structured, unscored prescriptions. Existing day layouts remain section outlines. A named saved draft can serve as a reusable benchmark definition: insertion deep-copies its blocks and retains the source identity/name. No universal Scaled weights or standard benchmark definitions are seeded by this change.

Draft listing, reopening and replacement use the existing authenticated coach tenant context. Published documents remain immutable snapshots. Dates are publication metadata and never authorize draft visibility.

## Compatibility and operations
New fields are optional for historical documents. Historical Beginner prescriptions are retained. Rollback must account for documents with newly introduced enum/format values: older application versions may not decode RX_PLUS or REST. Prefer rolling forward; do not rewrite publications to make an older binary load them. No production migration or deployment is part of this task.

## Deferred dependencies
WOD-67 supplies athlete history/results, latest matching-exercise 1RM calculations, athlete-chosen substitutions and personal preferences, Excel import and multiweek planning. Result history must bind to publication/version and chosen variant. Future capped scores count repetitions completed.
