package com.ctosfit.programming.adapter.`in`.http

import com.ctosfit.programming.application.port.`in`.CreateWorkoutDraft
import com.ctosfit.programming.application.port.`in`.EditWorkoutDraft
import com.ctosfit.programming.application.port.`in`.GetPublishedWorkoutSnapshot
import com.ctosfit.programming.application.port.`in`.GetScheduledWorkoutSnapshots
import com.ctosfit.programming.application.port.`in`.PublishedWorkoutSnapshot
import com.ctosfit.programming.application.port.`in`.PublishWorkout
import com.ctosfit.programming.application.port.out.CurrentBoxContextProvider
import com.ctosfit.programming.domain.BlockIntent
import com.ctosfit.programming.domain.BoxId
import com.ctosfit.programming.domain.CoachId
import com.ctosfit.programming.domain.DayLayoutSection
import com.ctosfit.programming.domain.DayLayoutTemplate
import com.ctosfit.programming.domain.DayLayoutId
import com.ctosfit.programming.domain.ExerciseId
import com.ctosfit.programming.domain.MovementPrescription
import com.ctosfit.programming.domain.MovementTarget
import com.ctosfit.programming.domain.PrescriptionVariant
import com.ctosfit.programming.domain.PublicationId
import com.ctosfit.programming.domain.WorkoutBlock
import com.ctosfit.programming.domain.WorkoutBlockId
import com.ctosfit.programming.domain.WorkoutDraft
import com.ctosfit.programming.domain.WorkoutFormat
import com.ctosfit.programming.domain.WorkoutId
import com.ctosfit.programming.domain.WorkoutPublication
import java.time.Instant
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import tools.jackson.module.kotlin.jacksonObjectMapper
import tools.jackson.module.kotlin.readValue

class WorkoutControllerTest {
    private val boxId = BoxId("trusted-box")
    private val publication = WorkoutPublication(
        id = PublicationId("publication-1"),
        workoutId = WorkoutId("workout-1"),
        boxId = boxId,
        version = 2,
        title = "Friday WOD",
        scheduledFor = LocalDate.parse("2026-11-27"),
        publishedAt = Instant.parse("2026-11-24T09:00:00Z"),
        publishedBy = CoachId("coach-1"),
        blocks = listOf(block("block-1")),
    )
    private var lastReadBoxId: BoxId? = null
    private var lastScheduleQuery: Pair<BoxId, LocalDate>? = null
    private var lastScheduleRangeQuery: Triple<BoxId, LocalDate, LocalDate>? = null
    private var lastReplaceUpdateScheduledFor: Boolean? = null
    private var lastReplacedScheduledFor: LocalDate? = null

    @Test
    fun `create maps structured formats movements and variants into the use case`() {
        val controller = controller()
        val response = controller.create(
            CreateWorkoutRequest(
                title = "Friday WOD",
                blocks = listOf(
                    WorkoutBlockRequest(
                        title = "Conditioning",
                        intent = "CONDITIONING",
                        format = WorkoutFormatRequest("AMRAP", durationSeconds = 720),
                        movements = listOf(
                            MovementRequest(
                                exerciseId = "row",
                                movementName = "Row",
                                variants = mapOf(
                                    "RX" to listOf(MovementTargetRequest("CALORIES", "10")),
                                ),
                            ),
                        ),
                    ),
                ),
            ),
        )

        assertEquals(201, response.statusCode.value())
        assertEquals("Friday WOD", response.body?.title)
        assertEquals("AMRAP", response.body?.blocks?.single()?.format?.kind)
        assertEquals("10", response.body?.blocks?.single()?.movements?.single()?.variants?.get("RX")?.single()?.value)
    }

    @Test
    fun `member publication read uses current box context instead of a request box`() {
        val response = controller().getPublication("publication-1")

        assertEquals(boxId, lastReadBoxId)
        assertEquals(publication.id.value, response.body?.id)
        assertEquals(publication.title, response.body?.title)
    }

    @Test
    fun `scheduled workout list uses verified current box and requested date`() {
        val date = LocalDate.parse("2026-11-27")

        val response = controller().getScheduledWorkouts(date)

        assertEquals(boxId to date, lastScheduleQuery)
        assertEquals(publication.id.value, response.single().id)
    }

    @Test
    fun `coach schedule accepts date or range and rejects ambiguous blank or invalid params`() {
        val controller = controller()
        val monday = LocalDate.parse("2026-11-23")
        val sunday = LocalDate.parse("2026-11-29")

        val single = controller.getCoachSchedule(date = "2026-11-27")
        assertEquals(boxId to LocalDate.parse("2026-11-27"), lastScheduleQuery)
        assertEquals(publication.id.value, single.single().id)

        val sameDayRange = controller.getCoachSchedule(from = "2026-11-27", to = "2026-11-27")
        assertEquals(Triple(boxId, LocalDate.parse("2026-11-27"), LocalDate.parse("2026-11-27")), lastScheduleRangeQuery)
        assertEquals(publication.id.value, sameDayRange.single().id)

        val week = controller.getCoachSchedule(from = monday.toString(), to = sunday.toString())
        assertEquals(Triple(boxId, monday, sunday), lastScheduleRangeQuery)
        assertEquals(publication.id.value, week.single().id)

        assertEquals(emptyList(), controller.getCoachSchedule(from = "2026-12-01", to = "2026-12-07"))

        assertFailsWith<IllegalArgumentException> { controller.getCoachSchedule() }
        assertFailsWith<IllegalArgumentException> { controller.getCoachSchedule(from = "2026-11-23") }
        assertFailsWith<IllegalArgumentException> { controller.getCoachSchedule(to = "2026-11-29") }
        assertFailsWith<IllegalArgumentException> {
            controller.getCoachSchedule(date = "2026-11-27", from = "2026-11-23", to = "2026-11-29")
        }
        assertFailsWith<IllegalArgumentException> { controller.getCoachSchedule(date = " ") }
        assertFailsWith<IllegalArgumentException> { controller.getCoachSchedule(from = "", to = "2026-11-29") }
        assertFailsWith<IllegalArgumentException> { controller.getCoachSchedule(from = "2026-11-23", to = " ") }
        assertFailsWith<IllegalArgumentException> { controller.getCoachSchedule(date = "2026-02-30") }
        assertFailsWith<IllegalArgumentException> { controller.getCoachSchedule(from = "bad", to = "2026-11-29") }
    }

    @Test
    fun `draft request distinguishes omitted scheduledFor from explicit null and template creation preserves date`() {
        val mapper = jacksonObjectMapper()
        val omitted = mapper.readValue<CreateWorkoutRequest>("""{"title":"Monday"}""")
        assertFalse(omitted.hasScheduledFor)
        assertNull(omitted.scheduledFor)

        val explicitNull = mapper.readValue<CreateWorkoutRequest>("""{"title":"Monday","scheduledFor":null}""")
        assertTrue(explicitNull.hasScheduledFor)
        assertNull(explicitNull.scheduledFor)

        val plannedDate = mapper.readValue<CreateWorkoutRequest>(
            """{"title":"Template Day","templateId":"template-1","scheduledFor":"2026-12-07"}""",
        )
        assertTrue(plannedDate.hasScheduledFor)
        assertEquals(LocalDate.parse("2026-12-07"), plannedDate.scheduledFor)

        val controller = controller()
        val created = controller.create(plannedDate)
        assertEquals(LocalDate.parse("2026-12-07"), created.body?.scheduledFor)

        val listed = controller.listDrafts()
        assertEquals(LocalDate.parse("2026-12-07"), listed.single().scheduledFor)
        assertEquals(LocalDate.parse("2026-12-07"), controller.getDraft("workout-1").scheduledFor)

        val preserved = controller.replaceDraft("workout-1", omitted)
        assertEquals(false, lastReplaceUpdateScheduledFor)
        assertEquals(LocalDate.parse("2026-12-07"), preserved.scheduledFor)

        val cleared = controller.replaceDraft("workout-1", explicitNull)
        assertEquals(true, lastReplaceUpdateScheduledFor)
        assertNull(lastReplacedScheduledFor)
        assertNull(cleared.scheduledFor)
    }

    private fun controller(): WorkoutController {
        val draftStore = mutableMapOf<String, WorkoutDraft>()
        return WorkoutController(
            createWorkoutDraft = object : CreateWorkoutDraft {
                override fun create(title: String, initialBlocks: List<WorkoutBlock>): WorkoutDraft =
                    create(title, initialBlocks, null)

                override fun create(
                    title: String,
                    initialBlocks: List<WorkoutBlock>,
                    scheduledFor: LocalDate?,
                ): WorkoutDraft = WorkoutDraft(
                    WorkoutId("workout-1"),
                    boxId,
                    title,
                    initialBlocks,
                    initialScheduledFor = scheduledFor,
                ).also { draftStore[it.id.value] = it }
            },
            editWorkoutDraft = object : EditWorkoutDraft {
                private val defaultDraft = WorkoutDraft(WorkoutId("workout-1"), boxId, "Friday WOD", listOf(block("block-1")))

                override fun replace(
                    workoutId: WorkoutId,
                    title: String,
                    blocks: List<WorkoutBlock>,
                    expectedVersion: Int?,
                    scheduledFor: LocalDate?,
                    updateScheduledFor: Boolean,
                ): WorkoutDraft {
                    lastReplaceUpdateScheduledFor = updateScheduledFor
                    lastReplacedScheduledFor = scheduledFor
                    val current = draftStore[workoutId.value] ?: defaultDraft
                    current.replaceContent(
                        title,
                        blocks,
                        if (updateScheduledFor) scheduledFor else current.scheduledFor,
                    )
                    draftStore[workoutId.value] = current
                    return current
                }

                override fun rename(workoutId: WorkoutId, title: String): WorkoutDraft = draftStore[workoutId.value] ?: defaultDraft
                override fun addBlock(workoutId: WorkoutId, block: WorkoutBlock, position: Int?): WorkoutDraft = draftStore[workoutId.value] ?: defaultDraft
                override fun replaceBlock(workoutId: WorkoutId, blockId: WorkoutBlockId, replacement: WorkoutBlock): WorkoutDraft = draftStore[workoutId.value] ?: defaultDraft
                override fun moveBlock(workoutId: WorkoutId, blockId: WorkoutBlockId, position: Int): WorkoutDraft = draftStore[workoutId.value] ?: defaultDraft
                override fun removeBlock(workoutId: WorkoutId, blockId: WorkoutBlockId): WorkoutDraft = draftStore[workoutId.value] ?: defaultDraft
            },
            getWorkoutDraft = object : com.ctosfit.programming.application.port.`in`.GetWorkoutDraft {
                override fun get(workoutId: WorkoutId): WorkoutDraft =
                    draftStore[workoutId.value] ?: WorkoutDraft(workoutId, boxId, "Friday WOD", listOf(block("block-1")))

                override fun list(): List<WorkoutDraft> = draftStore.values.toList()
            },
            assignWorkoutAudience = com.ctosfit.programming.application.port.`in`.AssignWorkoutAudience { workoutId, _ ->
                draftStore[workoutId.value] ?: WorkoutDraft(WorkoutId("workout-1"), boxId, "Friday WOD", listOf(block("block-1")))
            },
            manageDayLayouts = object : com.ctosfit.programming.application.port.`in`.ManageDayLayouts {
                override fun list() = emptyList<DayLayoutTemplate>()
                override fun get(id: DayLayoutId) = DayLayoutTemplate(
                    id,
                    boxId,
                    "Classic",
                    listOf(DayLayoutSection("Part A", WorkoutFormat.ForTime(), timeCapSeconds = null, timeSlot = "09:00")),
                )
                override fun create(name: String, sections: List<DayLayoutSection>) = error("unused")
                override fun update(id: DayLayoutId, name: String, sections: List<DayLayoutSection>) = error("unused")
                override fun delete(id: DayLayoutId) = error("unused")
            },
            publishWorkout = PublishWorkout { _, _ -> publication },
            getPublishedWorkoutSnapshot = GetPublishedWorkoutSnapshot { requestedBoxId, requestedPublicationId ->
                lastReadBoxId = requestedBoxId
                if (requestedBoxId == boxId && requestedPublicationId == publication.id) {
                    PublishedWorkoutSnapshot(boxId, publication.id, setOf("row"), setOf("RX"), publication)
                } else {
                    null
                }
            },
            getScheduledWorkoutSnapshots = object : GetScheduledWorkoutSnapshots {
                override fun get(boxId: BoxId, scheduledFor: LocalDate): List<WorkoutPublication> {
                    lastScheduleQuery = boxId to scheduledFor
                    return if (boxId == this@WorkoutControllerTest.boxId && scheduledFor == publication.scheduledFor) listOf(publication) else emptyList()
                }

                override fun getRange(
                    boxId: BoxId,
                    from: LocalDate,
                    to: LocalDate,
                ): List<WorkoutPublication> {
                    lastScheduleRangeQuery = Triple(boxId, from, to)
                    return if (
                        boxId == this@WorkoutControllerTest.boxId &&
                        !publication.scheduledFor.isBefore(from) &&
                        !publication.scheduledFor.isAfter(to)
                    ) {
                        listOf(publication)
                    } else {
                        emptyList()
                    }
                }
            },
            currentBoxContextProvider = CurrentBoxContextProvider { boxId },
            currentCoachContextProvider = com.ctosfit.programming.application.port.out.CurrentCoachContextProvider {
                com.ctosfit.programming.application.port.out.CoachContext(boxId, CoachId("coach-1"))
            },
        )
    }

    private fun block(id: String) = WorkoutBlock(
        id = WorkoutBlockId(id),
        title = "Conditioning",
        intent = BlockIntent.CONDITIONING,
        format = null,
        movements = listOf(
            MovementPrescription(
                exerciseId = ExerciseId("row"),
                movementName = "Row",
                variants = mapOf(PrescriptionVariant.RX to listOf(MovementTarget.Calories(10))),
            ),
        ),
    )
}
