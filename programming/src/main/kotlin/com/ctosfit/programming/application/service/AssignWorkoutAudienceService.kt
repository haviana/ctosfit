package com.ctosfit.programming.application.service

import com.ctosfit.programming.application.port.`in`.AssignWorkoutAudience
import com.ctosfit.programming.application.port.out.BoxRoster
import com.ctosfit.programming.application.port.out.CurrentCoachContextProvider
import com.ctosfit.programming.application.port.out.WorkoutDraftRepository
import com.ctosfit.programming.domain.WorkoutAudience
import com.ctosfit.programming.domain.WorkoutDraft
import com.ctosfit.programming.domain.WorkoutId
import com.ctosfit.programming.domain.WorkoutVisibility

class AssignWorkoutAudienceService(
    private val draftRepository: WorkoutDraftRepository,
    private val currentCoachContextProvider: CurrentCoachContextProvider,
    private val boxRoster: BoxRoster,
) : AssignWorkoutAudience {
    override fun assign(workoutId: WorkoutId, audience: WorkoutAudience): WorkoutDraft {
        val context = currentCoachContextProvider.currentCoachContext()
        draftRepository.findByBoxAndId(context.boxId, workoutId) ?: throw WorkoutDraftNotFoundException()
        if (audience.visibility == WorkoutVisibility.PRIVATE) {
            val athletes = boxRoster.members(context.boxId)
                .filter { it.role == "ATHLETE" }
                .map { it.userId }
                .toSet()
            val unknown = audience.athleteIds - athletes
            require(unknown.isEmpty()) { "Every assigned athlete must be an active athlete in this box" }
        }
        draftRepository.saveAudience(context.boxId, workoutId, audience)
        return draftRepository.findByBoxAndId(context.boxId, workoutId) ?: throw WorkoutDraftNotFoundException()
    }
}
