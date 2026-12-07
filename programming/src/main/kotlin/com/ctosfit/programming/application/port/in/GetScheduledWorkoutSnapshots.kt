package com.ctosfit.programming.application.port.`in`

import com.ctosfit.programming.domain.BoxId
import com.ctosfit.programming.domain.WorkoutPublication
import java.time.LocalDate

/** Lists the exact published workout snapshots scheduled for one box-local date or inclusive date range. */
fun interface GetScheduledWorkoutSnapshots {
    fun get(boxId: BoxId, scheduledFor: LocalDate): List<WorkoutPublication>

    fun getRange(boxId: BoxId, from: LocalDate, to: LocalDate): List<WorkoutPublication> =
        throw UnsupportedOperationException()
}
