package com.ctosfit.programming.application.service

import com.ctosfit.programming.application.port.out.CoachContext
import com.ctosfit.programming.application.port.out.CurrentCoachContextProvider
import com.ctosfit.programming.application.port.out.CurrentWorkoutViewer
import com.ctosfit.programming.application.port.out.WorkoutDraftRepository
import com.ctosfit.programming.application.port.out.WorkoutPublicationRepository
import com.ctosfit.programming.domain.BlockIntent
import com.ctosfit.programming.domain.BoxId
import com.ctosfit.programming.domain.CoachId
import com.ctosfit.programming.domain.ExerciseId
import com.ctosfit.programming.domain.MovementPrescription
import com.ctosfit.programming.domain.MovementTarget
import com.ctosfit.programming.domain.PrescriptionVariant
import com.ctosfit.programming.domain.WorkoutBlock
import com.ctosfit.programming.domain.WorkoutBlockId
import com.ctosfit.programming.domain.WorkoutDraft
import com.ctosfit.programming.domain.WorkoutId
import com.ctosfit.programming.domain.WorkoutPublication
import com.ctosfit.programming.domain.WorkoutViewer
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull

class WorkoutApplicationServiceTest {
    private val boxId = BoxId("box-1")
    private val coachId = CoachId("coach-1")

    @Test
    fun `draft edits resolve box and coach before tenant scoped lookup`() {
        val draft = draft()
        val drafts = InMemoryDraftRepository(draft)
        val service = EditWorkoutDraftService(
            drafts,
            CurrentCoachContextProvider { CoachContext(boxId, coachId) },
        )

        service.rename(draft.id, "Updated WOD")

        assertEquals(boxId, drafts.lastBoxLookup)
        assertEquals("Updated WOD", draft.title)
        assertEquals(2, draft.version)
    }

    @Test
    fun `unknown draft outside current box is indistinguishable from missing`() {
        val draft = draft()
        val drafts = InMemoryDraftRepository(draft)
        val service = EditWorkoutDraftService(
            drafts,
            CurrentCoachContextProvider { CoachContext(BoxId("another-box"), coachId) },
        )

        assertFailsWith<WorkoutDraftNotFoundException> { service.rename(draft.id, "Stolen") }
        assertEquals("Monday WOD", draft.title)
    }

    @Test
    fun `publishing stores immutable snapshot attributed to trusted coach`() {
        val draft = draft()
        draft.addBlock(block("block-1"))
        val drafts = InMemoryDraftRepository(draft)
        val publications = InMemoryPublicationRepository()
        val instant = Instant.parse("2026-11-24T09:00:00Z")
        val service = PublishWorkoutService(
            draftRepository = drafts,
            publicationRepository = publications,
            currentCoachContextProvider = CurrentCoachContextProvider { CoachContext(boxId, coachId) },
            boxRoster = com.ctosfit.programming.application.port.out.BoxRoster { emptyList() },
            clock = Clock.fixed(instant, ZoneOffset.UTC),
        )

        val published = service.publish(draft.id, LocalDate.parse("2026-11-24"))
        draft.rename("Edited after publication")

        assertEquals(boxId, drafts.lastBoxLookup)
        assertEquals(coachId, published.publishedBy)
        assertEquals(instant, published.publishedAt)
        assertEquals("Monday WOD", published.title)
        assertEquals("Monday WOD", publications.saved.single().title)
        assertEquals("Edited after publication", draft.title)
    }

    @Test
    fun `draft creation and replacement support omitted preserve explicit null clear and version check`() {
        val drafts = InMemoryDraftRepository(draft())
        val coachContext = CurrentCoachContextProvider { CoachContext(boxId, coachId) }
        val creator = CreateWorkoutDraftService(coachContext, drafts)
        val editor = EditWorkoutDraftService(drafts, coachContext)
        val monday = LocalDate.parse("2026-12-07")
        val tuesday = LocalDate.parse("2026-12-08")

        val createdDefault = creator.create("Unscheduled", emptyList())
        assertNull(createdDefault.scheduledFor)

        val createdPlanned = creator.create("Monday Strength", listOf(block("b1")), monday)
        assertEquals(monday, createdPlanned.scheduledFor)
        assertEquals(1, createdPlanned.version)

        val preserved = editor.replace(
            createdPlanned.id,
            "Monday Strength Edited",
            listOf(block("b1")),
            expectedVersion = 1,
            scheduledFor = null,
            updateScheduledFor = false,
        )
        assertEquals(monday, preserved.scheduledFor)
        assertEquals(2, preserved.version)

        assertFailsWith<IllegalStateException> {
            editor.replace(
                createdPlanned.id,
                "Stale edit",
                listOf(block("b1")),
                expectedVersion = 1,
                scheduledFor = tuesday,
                updateScheduledFor = true,
            )
        }
        assertEquals(monday, drafts.draft.scheduledFor)

        val moved = editor.replace(
            createdPlanned.id,
            "Moved",
            listOf(block("b1")),
            expectedVersion = 2,
            scheduledFor = tuesday,
            updateScheduledFor = true,
        )
        assertEquals(tuesday, moved.scheduledFor)
        assertEquals(3, moved.version)

        val cleared = editor.replace(
            createdPlanned.id,
            "Cleared",
            listOf(block("b1")),
            expectedVersion = 3,
            scheduledFor = null,
            updateScheduledFor = true,
        )
        assertNull(cleared.scheduledFor)
        assertEquals(4, cleared.version)
    }

    @Test
    fun `schedule range query validates inclusive 31 day bounds before accessing repository`() {
        val publications = InMemoryPublicationRepository()
        val service = GetScheduledWorkoutSnapshotsService(
            publications,
            CurrentWorkoutViewer { WorkoutViewer("coach-1", seesAllPrivate = true) },
        )
        val start = LocalDate.parse("2026-12-01")

        assertFailsWith<IllegalArgumentException> { service.getRange(boxId, start, start.minusDays(1)) }
        assertFailsWith<IllegalArgumentException> { service.getRange(boxId, start, start.plusDays(31)) }
        assertFalse(publications.rangeQueried)

        val result = service.getRange(boxId, start, start.plusDays(30))
        assertEquals(emptyList(), result)
        assertEquals(start to start.plusDays(30), publications.lastRangeQuery)
    }

    private fun draft() = WorkoutDraft(WorkoutId("workout-1"), boxId, "Monday WOD")

    private fun block(id: String) = WorkoutBlock(
        id = WorkoutBlockId(id),
        title = "Strength",
        intent = BlockIntent.STRENGTH,
        format = null,
        movements = listOf(
            MovementPrescription(
                exerciseId = ExerciseId("back-squat"),
                movementName = "Back squat",
                variants = mapOf(PrescriptionVariant.RX to listOf(MovementTarget.Repetitions(5))),
            ),
        ),
    )

    private class InMemoryDraftRepository(var draft: WorkoutDraft) : WorkoutDraftRepository {
        var lastBoxLookup: BoxId? = null

        override fun findByBoxAndId(boxId: BoxId, workoutId: WorkoutId): WorkoutDraft? {
            lastBoxLookup = boxId
            return draft.takeIf { it.boxId == boxId && it.id == workoutId }
        }

        override fun save(draft: WorkoutDraft): WorkoutDraft = draft.also { this.draft = it }
    }

    private class InMemoryPublicationRepository : WorkoutPublicationRepository {
        val saved = mutableListOf<WorkoutPublication>()
        var rangeQueried = false
        var lastRangeQuery: Pair<LocalDate, LocalDate>? = null

        override fun save(publication: WorkoutPublication): WorkoutPublication = publication.also(saved::add)

        override fun findByBoxAndId(
            boxId: BoxId,
            publicationId: com.ctosfit.programming.domain.PublicationId,
        ): WorkoutPublication? = saved.firstOrNull { it.boxId == boxId && it.id == publicationId }

        override fun findByBoxAndScheduledDate(
            boxId: BoxId,
            scheduledFor: LocalDate,
        ): List<WorkoutPublication> = saved.filter { it.boxId == boxId && it.scheduledFor == scheduledFor }

        override fun findByBoxAndScheduledDateRange(
            boxId: BoxId,
            from: LocalDate,
            to: LocalDate,
        ): List<WorkoutPublication> {
            rangeQueried = true
            lastRangeQuery = from to to
            return saved.filter { it.boxId == boxId && !it.scheduledFor.isBefore(from) && !it.scheduledFor.isAfter(to) }
        }
    }
}
