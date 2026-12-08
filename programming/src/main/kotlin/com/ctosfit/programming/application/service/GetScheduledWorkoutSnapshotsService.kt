package com.ctosfit.programming.application.service

import com.ctosfit.programming.application.port.`in`.GetScheduledWorkoutSnapshots
import com.ctosfit.programming.application.port.out.CurrentWorkoutViewer
import com.ctosfit.programming.application.port.out.WorkoutPublicationRepository
import com.ctosfit.programming.domain.BoxId
import com.ctosfit.programming.domain.WorkoutPublication
import java.time.LocalDate
import java.time.temporal.ChronoUnit

class GetScheduledWorkoutSnapshotsService(
    private val workoutPublicationRepository: WorkoutPublicationRepository,
    private val currentWorkoutViewer: CurrentWorkoutViewer,
) : GetScheduledWorkoutSnapshots {
    override fun get(boxId: BoxId, scheduledFor: LocalDate): List<WorkoutPublication> =
        filterAndRedact(workoutPublicationRepository.findByBoxAndScheduledDate(boxId, scheduledFor))

    override fun getRange(boxId: BoxId, from: LocalDate, to: LocalDate): List<WorkoutPublication> {
        require(!to.isBefore(from)) { "Schedule end date must not be before start date" }
        require(ChronoUnit.DAYS.between(from, to) <= 30L) { "Schedule range must be 31 days or fewer" }
        return filterAndRedact(workoutPublicationRepository.findByBoxAndScheduledDateRange(boxId, from, to))
    }

    private fun filterAndRedact(publications: List<WorkoutPublication>): List<WorkoutPublication> {
        val viewer = currentWorkoutViewer.current()
        return publications
            .filter { it.isVisibleTo(viewer) }
            .map { it.redactFor(viewer) }
    }
}
