package com.ctosfit.programming.application.port.`in`

import com.ctosfit.programming.domain.WorkoutAudience
import com.ctosfit.programming.domain.WorkoutDraft
import com.ctosfit.programming.domain.WorkoutId

fun interface AssignWorkoutAudience {
    fun assign(workoutId: WorkoutId, audience: WorkoutAudience): WorkoutDraft
}
