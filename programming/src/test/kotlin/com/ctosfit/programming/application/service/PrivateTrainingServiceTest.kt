package com.ctosfit.programming.application.service

import com.ctosfit.programming.application.port.out.BoxMemberView
import com.ctosfit.programming.application.port.out.BoxRoster
import com.ctosfit.programming.application.port.out.CoachContext
import com.ctosfit.programming.application.port.out.CurrentCoachContextProvider
import com.ctosfit.programming.application.port.out.CurrentWorkoutViewer
import com.ctosfit.programming.application.port.out.WorkoutDraftRepository
import com.ctosfit.programming.application.port.out.WorkoutPublicationRepository
import com.ctosfit.programming.domain.BlockIntent
import com.ctosfit.programming.domain.BoxId
import com.ctosfit.programming.domain.CoachId
import com.ctosfit.programming.domain.WorkoutAudience
import com.ctosfit.programming.domain.WorkoutBlock
import com.ctosfit.programming.domain.WorkoutBlockId
import com.ctosfit.programming.domain.WorkoutDraft
import com.ctosfit.programming.domain.WorkoutFormat
import com.ctosfit.programming.domain.WorkoutId
import com.ctosfit.programming.domain.WorkoutPublication
import com.ctosfit.programming.domain.WorkoutViewer
import com.ctosfit.programming.domain.WorkoutVisibility
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull

class PrivateTrainingServiceTest {
    private val boxId = BoxId("box-1")
    private val coachId = CoachId("coach-1")

    @Test
    fun `assigned athlete can read a private publication and another athlete cannot`() {
        val publication = published(WorkoutVisibility.PRIVATE, setOf("athlete-1"))
        val repository = publicationRepository(publication)
        val hidden = GetPublishedWorkoutSnapshotService(
            repository,
            CurrentWorkoutViewer { WorkoutViewer("athlete-2", seesAllPrivate = false) },
        )
        val visible = GetScheduledWorkoutSnapshotsService(
            repository,
            CurrentWorkoutViewer { WorkoutViewer("athlete-1", seesAllPrivate = false) },
        )
        val coach = GetScheduledWorkoutSnapshotsService(
            repository,
            CurrentWorkoutViewer { WorkoutViewer("coach-1", seesAllPrivate = true) },
        )

        assertNull(hidden.get(boxId, publication.id))
        assertEquals(listOf(publication.id), visible.get(boxId, publication.scheduledFor).map { it.id })
        assertEquals(emptySet(), visible.get(boxId, publication.scheduledFor).single().assignedAthleteIds)
        assertEquals(setOf("athlete-1"), coach.get(boxId, publication.scheduledFor).single().assignedAthleteIds)
    }

    @Test
    fun `assignment rejects an athlete from outside the box`() {
        val drafts = MemoryDrafts(draft())
        val service = AssignWorkoutAudienceService(
            drafts,
            CurrentCoachContextProvider { CoachContext(boxId, coachId) },
            BoxRoster { listOf(BoxMemberView("athlete-1", "a@box.test", "Ada", "ATHLETE")) },
        )

        assertFailsWith<IllegalArgumentException> {
            service.assign(WorkoutId("workout-1"), WorkoutAudience(WorkoutVisibility.PRIVATE, setOf("stranger")))
        }
        val assigned = service.assign(WorkoutId("workout-1"), WorkoutAudience(WorkoutVisibility.PRIVATE, setOf("athlete-1")))
        assertEquals(setOf("athlete-1"), assigned.assignedAthleteIds)
    }

    @Test
    fun `publish copies the draft audience`() {
        val drafts = MemoryDrafts(draft().also { it.addBlock(notes()) })
        drafts.audience = WorkoutAudience(WorkoutVisibility.PRIVATE, setOf("athlete-1"))
        val publications = MemoryPublications()
        val service = PublishWorkoutService(
            drafts,
            publications,
            CurrentCoachContextProvider { CoachContext(boxId, coachId) },
            BoxRoster { listOf(BoxMemberView("athlete-1", null, null, "ATHLETE")) },
            Clock.fixed(Instant.parse("2026-11-24T09:00:00Z"), ZoneOffset.UTC),
        )

        val published = service.publish(WorkoutId("workout-1"), LocalDate.parse("2026-11-24"))
        assertEquals(WorkoutVisibility.PRIVATE, published.visibility)
        assertEquals(setOf("athlete-1"), published.assignedAthleteIds)
    }

    @Test
    fun `schedule range enforces private visibility filtering and redaction identically to day lookup`() {
        val privatePub = published(WorkoutVisibility.PRIVATE, setOf("athlete-1"))
        val publicPub = draft().apply { addBlock(notes()) }.publish(
            com.ctosfit.programming.domain.PublicationId("publication-2"),
            LocalDate.parse("2026-11-25"),
            Instant.parse("2026-11-24T09:00:00Z"),
            coachId,
            WorkoutVisibility.BOX,
            emptySet(),
        )
        val repository = MemoryPublications().apply {
            save(privatePub)
            save(publicPub)
        }
        val from = LocalDate.parse("2026-11-24")
        val to = LocalDate.parse("2026-11-30")
        val assignedViewer = GetScheduledWorkoutSnapshotsService(
            repository,
            CurrentWorkoutViewer { WorkoutViewer("athlete-1", seesAllPrivate = false) },
        )
        val unassignedViewer = GetScheduledWorkoutSnapshotsService(
            repository,
            CurrentWorkoutViewer { WorkoutViewer("athlete-2", seesAllPrivate = false) },
        )
        val coachViewer = GetScheduledWorkoutSnapshotsService(
            repository,
            CurrentWorkoutViewer { WorkoutViewer("coach-1", seesAllPrivate = true) },
        )

        val assignedRange = assignedViewer.getRange(boxId, from, to)
        assertEquals(listOf(privatePub.id, publicPub.id), assignedRange.map { it.id })
        assertEquals(emptySet(), assignedRange.first().assignedAthleteIds)

        val unassignedRange = unassignedViewer.getRange(boxId, from, to)
        assertEquals(listOf(publicPub.id), unassignedRange.map { it.id })

        val coachRange = coachViewer.getRange(boxId, from, to)
        assertEquals(setOf("athlete-1"), coachRange.first().assignedAthleteIds)
    }

    @Test
    fun `audience assignment preserves draft scheduledFor planning date`() {
        val plannedDate = LocalDate.parse("2026-12-09")
        val drafts = MemoryDrafts(WorkoutDraft(WorkoutId("workout-1"), boxId, "Private", initialScheduledFor = plannedDate))
        val service = AssignWorkoutAudienceService(
            drafts,
            CurrentCoachContextProvider { CoachContext(boxId, coachId) },
            BoxRoster { listOf(BoxMemberView("athlete-1", "a@box.test", "Ada", "ATHLETE")) },
        )

        val assigned = service.assign(WorkoutId("workout-1"), WorkoutAudience(WorkoutVisibility.PRIVATE, setOf("athlete-1")))
        assertEquals(plannedDate, assigned.scheduledFor)
        assertEquals(setOf("athlete-1"), assigned.assignedAthleteIds)
    }

    private fun draft() = WorkoutDraft(WorkoutId("workout-1"), boxId, "Private")

    private fun notes() = WorkoutBlock(
        WorkoutBlockId("notes"),
        "Notes",
        BlockIntent.ACCESSORY,
        WorkoutFormat.Notes,
        emptyList(),
    )

    private fun published(visibility: WorkoutVisibility, athletes: Set<String>): WorkoutPublication {
        val draft = draft()
        draft.addBlock(notes())
        return draft.publish(
            com.ctosfit.programming.domain.PublicationId("publication-1"),
            LocalDate.parse("2026-11-24"),
            Instant.parse("2026-11-24T08:00:00Z"),
            coachId,
            visibility,
            athletes,
        )
    }

    private fun publicationRepository(publication: WorkoutPublication) = object : WorkoutPublicationRepository {
        override fun save(publication: WorkoutPublication) = publication
        override fun findByBoxAndId(boxId: BoxId, publicationId: com.ctosfit.programming.domain.PublicationId) =
            if (boxId == publication.boxId && publicationId == publication.id) publication else null
        override fun findByBoxAndScheduledDate(boxId: BoxId, scheduledFor: LocalDate) =
            if (boxId == publication.boxId && scheduledFor == publication.scheduledFor) listOf(publication) else emptyList()
        override fun findByBoxAndScheduledDateRange(boxId: BoxId, from: LocalDate, to: LocalDate) =
            if (boxId == publication.boxId && !publication.scheduledFor.isBefore(from) && !publication.scheduledFor.isAfter(to)) {
                listOf(publication)
            } else {
                emptyList()
            }
    }

    private class MemoryDrafts(private var draft: WorkoutDraft) : WorkoutDraftRepository {
        var audience: WorkoutAudience = WorkoutAudience.box()
        override fun findByBoxAndId(boxId: BoxId, workoutId: WorkoutId) =
            if (boxId == draft.boxId && workoutId == draft.id) draft.withAudience(audience.athleteIds).let {
                if (audience.visibility == WorkoutVisibility.BOX) it else WorkoutDraft(
                    it.id, it.boxId, it.title, it.blocks, it.version, audience.visibility, audience.athleteIds, it.scheduledFor,
                )
            } else null
        override fun save(draft: WorkoutDraft): WorkoutDraft {
            this.draft = draft
            return draft
        }
        override fun findAudience(boxId: BoxId, workoutId: WorkoutId) = audience
        override fun saveAudience(boxId: BoxId, workoutId: WorkoutId, audience: WorkoutAudience) {
            this.audience = audience
        }
    }

    private class MemoryPublications : WorkoutPublicationRepository {
        val saved = mutableListOf<WorkoutPublication>()
        override fun save(publication: WorkoutPublication): WorkoutPublication {
            saved += publication
            return publication
        }
        override fun findByBoxAndId(boxId: BoxId, publicationId: com.ctosfit.programming.domain.PublicationId) = saved.find { it.id == publicationId }
        override fun findByBoxAndScheduledDate(boxId: BoxId, scheduledFor: LocalDate) = saved.filter { it.boxId == boxId && it.scheduledFor == scheduledFor }
        override fun findByBoxAndScheduledDateRange(boxId: BoxId, from: LocalDate, to: LocalDate) =
            saved.filter { it.boxId == boxId && !it.scheduledFor.isBefore(from) && !it.scheduledFor.isAfter(to) }
    }
}
