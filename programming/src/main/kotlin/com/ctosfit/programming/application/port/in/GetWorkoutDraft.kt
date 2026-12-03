package com.ctosfit.programming.application.port.`in`

import com.ctosfit.programming.domain.WorkoutDraft
import com.ctosfit.programming.domain.WorkoutId

fun interface GetWorkoutDraft {
    fun list(): List<WorkoutDraft> = emptyList()
    fun get(workoutId: WorkoutId): WorkoutDraft
}
