package com.ctosfit.programming.adapter.`in`.http

import com.ctosfit.programming.domain.WorkoutFormat
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class WorkoutFormatRequestTest {
    @Test
    fun `For Time rep ladder and AMRAP round rest survive HTTP mapping`() {
        val ladder = WorkoutFormatRequest(kind = "FOR_TIME", repScheme = listOf(21, 15, 9))
        val amrap = WorkoutFormatRequest(kind = "AMRAP", durationSeconds = 720, restBetweenRoundsSeconds = 60)

        assertEquals(WorkoutFormat.ForTime(repScheme = listOf(21, 15, 9)), ladder.toDomain())
        assertEquals(ladder, ladder.toDomain().toRequest())
        assertEquals(WorkoutFormat.Amrap(720, 60), amrap.toDomain())
        assertEquals(amrap, amrap.toDomain().toRequest())
        assertEquals(WorkoutFormat.Find1Rm, WorkoutFormatRequest("FIND_1RM").toDomain())
        assertEquals(WorkoutFormatRequest("FIND_1RM"), WorkoutFormat.Find1Rm.toRequest())
    }

    @Test
    fun `invalid round data is rejected before storing a draft`() {
        assertFailsWith<IllegalArgumentException> { WorkoutFormatRequest("FOR_TIME", repScheme = listOf(21, 0, 9)).toDomain() }
        assertFailsWith<IllegalArgumentException> { WorkoutFormatRequest("AMRAP", durationSeconds = 720, restBetweenRoundsSeconds = 0).toDomain() }
    }
}
