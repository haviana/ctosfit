package com.ctosfit.programming.application.service

import com.ctosfit.programming.application.port.`in`.GetPublishedWorkoutSnapshot
import com.ctosfit.programming.application.port.`in`.PublishedWorkoutSnapshot
import com.ctosfit.programming.application.port.out.CurrentWorkoutViewer
import com.ctosfit.programming.application.port.out.WorkoutPublicationRepository
import com.ctosfit.programming.domain.BoxId
import com.ctosfit.programming.domain.PublicationId
import com.ctosfit.programming.domain.PrescriptionVariant

class GetPublishedWorkoutSnapshotService(
    private val publicationRepository: WorkoutPublicationRepository,
    private val currentWorkoutViewer: CurrentWorkoutViewer,
) : GetPublishedWorkoutSnapshot {
    override fun get(boxId: BoxId, publicationId: PublicationId): PublishedWorkoutSnapshot? {
        val loaded = publicationRepository.findByBoxAndId(boxId, publicationId) ?: return null
        val viewer = currentWorkoutViewer.current()
        if (!loaded.isVisibleTo(viewer)) return null
        val publication = loaded.redactFor(viewer)
        val movements = publication.blocks.filterNot { it.isUnscored }.flatMap { it.movements }
        val availablePrescriptions = PrescriptionVariant.entries.toSet()
            .filterTo(linkedSetOf()) { variant -> movements.isNotEmpty() && movements.all { variant in it.variants } }

        return PublishedWorkoutSnapshot(
            boxId = publication.boxId,
            publicationId = publication.id,
            metricIds = movements.flatMap { listOf(it.exerciseId.value) + it.variantDetails.values.map { detail -> detail.exerciseId.value } }.toSet(),
            prescriptionIds = availablePrescriptions.mapTo(linkedSetOf()) { it.name },
            snapshot = publication,
        )
    }
}
