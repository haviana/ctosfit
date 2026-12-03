package com.ctosfit.programming.application.service

import com.ctosfit.programming.application.port.`in`.GetWorkoutDraft
import com.ctosfit.programming.application.port.out.CurrentCoachContextProvider
import com.ctosfit.programming.application.port.out.WorkoutDraftRepository
import com.ctosfit.programming.domain.WorkoutDraft
import com.ctosfit.programming.domain.WorkoutId

class GetWorkoutDraftService(
    private val draftRepository: WorkoutDraftRepository,
    private val currentCoachContextProvider: CurrentCoachContextProvider,
) : GetWorkoutDraft {
    override fun list(): List<WorkoutDraft> = draftRepository.findByBox(currentCoachContextProvider.currentCoachContext().boxId)

    override fun get(workoutId: WorkoutId): WorkoutDraft {
        val context = currentCoachContextProvider.currentCoachContext()
        return draftRepository.findByBoxAndId(context.boxId, workoutId) ?: throw WorkoutDraftNotFoundException()
    }
}
