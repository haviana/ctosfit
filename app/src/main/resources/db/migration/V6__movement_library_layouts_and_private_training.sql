ALTER TABLE exercises
    ADD COLUMN default_measure VARCHAR(16),
    ADD COLUMN seed_key VARCHAR(80);

ALTER TABLE exercises
    ADD CONSTRAINT exercises_default_measure_check
        CHECK (default_measure IS NULL OR default_measure IN ('REPS', 'WEIGHT', 'DISTANCE', 'CALORIES', 'TIME'));

CREATE UNIQUE INDEX exercises_box_seed_key_unique
    ON exercises (box_id, seed_key)
    WHERE seed_key IS NOT NULL;

ALTER TABLE workout_drafts
    ADD COLUMN visibility VARCHAR(16) NOT NULL DEFAULT 'BOX';

ALTER TABLE workout_drafts
    ADD CONSTRAINT workout_drafts_visibility_check CHECK (visibility IN ('BOX', 'PRIVATE'));

ALTER TABLE workout_publications
    ADD COLUMN visibility VARCHAR(16) NOT NULL DEFAULT 'BOX';

ALTER TABLE workout_publications
    ADD CONSTRAINT workout_publications_visibility_check CHECK (visibility IN ('BOX', 'PRIVATE'));

CREATE TABLE workout_draft_assignments (
    box_id UUID NOT NULL,
    workout_id UUID NOT NULL,
    athlete_id VARCHAR(255) NOT NULL,
    PRIMARY KEY (box_id, workout_id, athlete_id),
    CONSTRAINT workout_draft_assignments_draft_fk
        FOREIGN KEY (workout_id, box_id) REFERENCES workout_drafts (id, box_id) ON DELETE CASCADE
);

CREATE TABLE workout_assignments (
    box_id UUID NOT NULL,
    publication_id UUID NOT NULL,
    athlete_id VARCHAR(255) NOT NULL,
    PRIMARY KEY (box_id, publication_id, athlete_id),
    CONSTRAINT workout_assignments_publication_fk
        FOREIGN KEY (publication_id, box_id) REFERENCES workout_publications (id, box_id) ON DELETE CASCADE
);

CREATE TABLE day_layout_templates (
    id UUID PRIMARY KEY,
    box_id UUID NOT NULL REFERENCES boxes (id),
    name VARCHAR(80) NOT NULL,
    sections_json JSONB NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT day_layout_templates_name_not_blank CHECK (length(trim(name)) > 0),
    CONSTRAINT day_layout_templates_box_name_unique UNIQUE (box_id, name)
);
