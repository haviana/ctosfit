package com.ctosfit.programming.domain

import java.time.Instant
import java.time.LocalDate
import java.util.Collections

/** Immutable workout snapshot. It contains no reference to a mutable draft. */
class WorkoutPublication internal constructor(
    val id: PublicationId,
    val workoutId: WorkoutId,
    val boxId: BoxId,
    val version: Int,
    val title: String,
    val scheduledFor: LocalDate,
    val publishedAt: Instant,
    val publishedBy: CoachId,
    blocks: List<WorkoutBlock>,
    val visibility: WorkoutVisibility = WorkoutVisibility.BOX,
    assignedAthleteIds: Set<String> = emptySet(),
) {
    val blocks: List<WorkoutBlock> = Collections.unmodifiableList(blocks.map(WorkoutBlock::snapshotCopy))
    val assignedAthleteIds: Set<String> = assignedAthleteIds.toSet()

    internal fun withAssignees(athleteIds: Set<String>): WorkoutPublication =
        if (athleteIds.isEmpty() || athleteIds == assignedAthleteIds) {
            this
        } else {
            WorkoutPublication(
                id, workoutId, boxId, version, title, scheduledFor, publishedAt, publishedBy,
                blocks, visibility, athleteIds,
            )
        }

    fun isVisibleTo(viewer: WorkoutViewer): Boolean =
        visibility == WorkoutVisibility.BOX || viewer.seesAllPrivate || viewer.userId in assignedAthleteIds

    /** Athletes see that a session is private without the rest of the group. */
    fun redactFor(viewer: WorkoutViewer): WorkoutPublication =
        if (viewer.seesAllPrivate || visibility == WorkoutVisibility.BOX) {
            this
        } else {
            WorkoutPublication(
                id, workoutId, boxId, version, title, scheduledFor, publishedAt, publishedBy,
                blocks, visibility, emptySet(),
            )
        }
}
