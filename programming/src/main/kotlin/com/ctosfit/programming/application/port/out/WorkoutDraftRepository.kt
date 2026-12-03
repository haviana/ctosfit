package com.ctosfit.programming.application.port.out

import com.ctosfit.programming.domain.BoxId
import com.ctosfit.programming.domain.WorkoutAudience
import com.ctosfit.programming.domain.WorkoutDraft
import com.ctosfit.programming.domain.WorkoutId

/** Every draft operation is scoped by box before the identifier is resolved. */
interface WorkoutDraftRepository {
    fun findByBox(boxId: BoxId): List<WorkoutDraft> = emptyList()
    fun findByBoxAndId(boxId: BoxId, workoutId: WorkoutId): WorkoutDraft?

    fun save(draft: WorkoutDraft): WorkoutDraft

    fun findAudience(boxId: BoxId, workoutId: WorkoutId): WorkoutAudience = WorkoutAudience.box()

    fun saveAudience(boxId: BoxId, workoutId: WorkoutId, audience: WorkoutAudience) {}
}
