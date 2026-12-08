# ADR 0007: Structured workout editor prescriptions

## Status
Proposed with WOD-20; requires review before merge.

## Decision
Programming owns additive structured movement variant details and ordered set groups. RX_PLUS is a new prescription value; BEGINNER remains a distinct legacy value. Percentage loads reference the prescribed exercise and express a percentage only. Personal 1RM resolution belongs to WOD-67. Optional women's fixed loads complement the existing fixed amount; these are prescription labels, not athlete profile fields.

Blocks carry explicit scoring policy and optional variant timing overrides. Timed rest sections and rest after set groups are structured, unscored prescriptions. Existing day layouts remain section outlines. A named saved draft can serve as a reusable benchmark definition: insertion deep-copies its blocks and retains the source identity/name. No universal Scaled weights or standard benchmark definitions are seeded by this change.

For Time sections may carry an ordered, shared rep ladder such as 21–15–9; each movement's RX set groups retain its per-round targets and optional fixed loads. AMRAP sections may specify rest after each completed round. EMOM uses interval length and count, with every listed movement performed each interval. A Find 1RM section has an explicit `FIND_1RM` format and is a load-scored strength block with one prescribed rep and no fixed load. These values live in the section format or score policy, while distances and men's/women's loads remain movement targets.

Draft listing, reopening and replacement use the existing authenticated coach tenant context. Published documents remain immutable snapshots. Drafts may carry an optional editable planning date (`WorkoutDraft.scheduledFor`, stored additively in draft JSONB), while immutable publications record the explicit publish request's `scheduledFor` snapshot date (`WorkoutPublication.scheduledFor`); replanning a draft never mutates an earlier publication, and neither date ever authorizes draft visibility.

## Compatibility and operations
New fields are optional for historical documents. The rep ladder, round rest and Find 1RM format are additive JSONB values and need no SQL migration. Historical Beginner prescriptions are retained. Rollback must account for documents with newly introduced enum/format values: older application versions may not decode RX_PLUS, REST or FIND_1RM. Prefer rolling forward; do not rewrite publications to make an older binary load them. No production migration or deployment is part of this task.

## Deferred dependencies
WOD-67 supplies athlete history/results, latest matching-exercise 1RM calculations, athlete-chosen substitutions and personal preferences, Excel import and multiweek planning. Result history must bind to publication/version and chosen variant. Future capped scores count repetitions completed.
