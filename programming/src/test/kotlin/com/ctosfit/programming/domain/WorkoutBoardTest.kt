package com.ctosfit.programming.domain

import java.time.Instant
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class WorkoutBoardTest {
    @Test
    fun `a draft section can be empty and a notes section can be published`() {
        val draft = WorkoutDraft(WorkoutId("workout-1"), BoxId("box-1"), "Monday")
        draft.addBlock(
            WorkoutBlock(
                id = WorkoutBlockId("notes"),
                title = "Coach notes",
                intent = BlockIntent.ACCESSORY,
                format = WorkoutFormat.Notes,
                movements = emptyList(),
                timeSlot = "06:00-06:10",
            ),
        )

        val publication = draft.publish(
            PublicationId("publication-1"),
            LocalDate.parse("2026-11-24"),
            Instant.parse("2026-11-24T08:00:00Z"),
            CoachId("coach-1"),
            WorkoutVisibility.PRIVATE,
            setOf("athlete-1"),
        )

        assertEquals("06:00-06:10", publication.blocks.single().timeSlot)
        assertEquals(WorkoutFormat.Notes, publication.blocks.single().format)
        assertTrue(publication.isVisibleTo(WorkoutViewer("athlete-1", seesAllPrivate = false)))
        assertFalse(publication.isVisibleTo(WorkoutViewer("athlete-2", seesAllPrivate = false)))
        assertTrue(publication.isVisibleTo(WorkoutViewer("coach-1", seesAllPrivate = true)))
        assertEquals(emptySet(), publication.redactFor(WorkoutViewer("athlete-1", false)).assignedAthleteIds)
        assertEquals(setOf("athlete-1"), publication.redactFor(WorkoutViewer("coach-1", true)).assignedAthleteIds)
    }

    @Test
    fun `an empty section without notes cannot be published`() {
        val draft = WorkoutDraft(WorkoutId("workout-1"), BoxId("box-1"), "Monday")
        draft.addBlock(
            WorkoutBlock(
                id = WorkoutBlockId("metcon"),
                title = "Metcon",
                intent = BlockIntent.ACCESSORY,
                format = WorkoutFormat.Amrap(600),
                movements = emptyList(),
            ),
        )

        assertFailsWith<IllegalStateException> {
            draft.publish(
                PublicationId("publication-1"),
                LocalDate.parse("2026-11-24"),
                Instant.parse("2026-11-24T08:00:00Z"),
                CoachId("coach-1"),
            )
        }
    }

    @Test
    fun `private training requires an athlete and a box workout does not`() {
        assertFailsWith<IllegalArgumentException> { WorkoutAudience(WorkoutVisibility.PRIVATE, emptySet()) }
        assertFailsWith<IllegalArgumentException> { WorkoutAudience(WorkoutVisibility.BOX, setOf("athlete-1")) }
        assertEquals(1, DayLayoutTemplate(
            DayLayoutId("layout-1"),
            BoxId("box-1"),
            "Standard",
            listOf(DayLayoutSection("Warm-up", WorkoutFormat.Notes, null, null)),
        ).sections.size)
    }
}
