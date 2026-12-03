package com.ctosfit.programming.application.service

import com.ctosfit.programming.application.port.`in`.PublishWorkout
import com.ctosfit.programming.application.port.out.BoxRoster
import com.ctosfit.programming.application.port.out.WorkoutExerciseCatalog
import com.ctosfit.programming.application.port.out.CurrentCoachContextProvider
import com.ctosfit.programming.application.port.out.WorkoutDraftRepository
import com.ctosfit.programming.application.port.out.WorkoutPublicationRepository
import com.ctosfit.programming.domain.PublicationId
import com.ctosfit.programming.domain.WorkoutId
import com.ctosfit.programming.domain.WorkoutPublication
import com.ctosfit.programming.domain.WorkoutVisibility
import java.time.Clock
import java.time.LocalDate
import java.util.UUID

class PublishWorkoutService(
    private val draftRepository: WorkoutDraftRepository,
    private val publicationRepository: WorkoutPublicationRepository,
    private val currentCoachContextProvider: CurrentCoachContextProvider,
    private val boxRoster: BoxRoster,
    private val clock: Clock = Clock.systemUTC(),
    private val exerciseCatalog: WorkoutExerciseCatalog = WorkoutExerciseCatalog {},
) : PublishWorkout {
    override fun publish(workoutId: WorkoutId, scheduledFor: LocalDate): WorkoutPublication {
        val context = currentCoachContextProvider.currentCoachContext()
        val draft = draftRepository.findByBoxAndId(context.boxId, workoutId) ?: throw WorkoutDraftNotFoundException()
        val audience = draftRepository.findAudience(context.boxId, workoutId)
        if (audience.visibility == WorkoutVisibility.PRIVATE) {
            val athletes = boxRoster.members(context.boxId).filter { it.role == "ATHLETE" }.map { it.userId }.toSet()
            require(audience.athleteIds.all { it in athletes }) {
                "Every assigned athlete must be an active athlete in this box"
            }
        }
        exerciseCatalog.validate(draft.blocks)
        val publication = draft.publish(
            publicationId = PublicationId(UUID.randomUUID().toString()),
            scheduledFor = scheduledFor,
            publishedAt = clock.instant(),
            publishedBy = context.coachId,
            visibility = audience.visibility,
            assignedAthleteIds = audience.athleteIds,
        )
        return publicationRepository.save(publication)
    }
}
