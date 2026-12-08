package com.ctosfit.programming.application.port.`in`

import com.ctosfit.programming.domain.WorkoutBlock
import com.ctosfit.programming.domain.WorkoutDraft
import java.time.LocalDate

fun interface CreateWorkoutDraft {
    fun create(title: String, initialBlocks: List<WorkoutBlock>): WorkoutDraft

    fun create(title: String, initialBlocks: List<WorkoutBlock>, scheduledFor: LocalDate?): WorkoutDraft =
        create(title, initialBlocks)
}
