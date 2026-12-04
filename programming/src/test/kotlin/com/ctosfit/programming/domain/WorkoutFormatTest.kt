package com.ctosfit.programming.domain

import java.math.BigDecimal
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class WorkoutFormatTest {
    @Test
    fun `format keeps its timing and round parameters as structured values`() {
        assertEquals(720, WorkoutFormat.Amrap(720).durationSeconds)
        assertEquals(60, WorkoutFormat.Amrap(720, 60).restBetweenRoundsSeconds)
        assertEquals(10, WorkoutFormat.Emom(60, 10).intervalCount)
        assertEquals(600, WorkoutFormat.ForTime(600).timeCapSeconds)
        assertEquals(listOf(21, 15, 9), WorkoutFormat.ForTime(repScheme = listOf(21, 15, 9)).repScheme)
        assertEquals(8, WorkoutFormat.Tabata(20, 10, 8).rounds)
        assertEquals(5, WorkoutFormat.Intervals(5, 180, 60).rounds)
        assertEquals(5, WorkoutFormat.RoundsAndReps(5).rounds)
        assertEquals(5, WorkoutFormat.SetsAndReps(5, 120).sets)
    }

    @Test
    fun `format parameters must be positive`() {
        assertFailsWith<IllegalArgumentException> { WorkoutFormat.Amrap(0) }
        assertFailsWith<IllegalArgumentException> { WorkoutFormat.Amrap(720, 0) }
        assertFailsWith<IllegalArgumentException> { WorkoutFormat.Emom(60, 0) }
        assertFailsWith<IllegalArgumentException> { WorkoutFormat.ForTime(0) }
        assertFailsWith<IllegalArgumentException> { WorkoutFormat.ForTime(repScheme = listOf(21, 0, 9)) }
        assertFailsWith<IllegalArgumentException> { WorkoutFormat.Tabata(20, 0, 8) }
        assertFailsWith<IllegalArgumentException> { WorkoutFormat.Intervals(0, 180, 60) }
        assertFailsWith<IllegalArgumentException> { WorkoutFormat.RoundsAndReps(0) }
        assertFailsWith<IllegalArgumentException> { WorkoutFormat.SetsAndReps(5, 0) }
    }

    @Test
    fun `rep scheme cannot be mutated after construction`() {
        val input = mutableListOf(21, 15, 9)
        val format = WorkoutFormat.ForTime(repScheme = input)
        input[0] = 100
        assertEquals(listOf(21, 15, 9), format.repScheme)
        assertFailsWith<UnsupportedOperationException> { (format.repScheme as MutableList<Int>)[0] = 100 }
    }

    @Test
    fun `section rejects a rep ladder that disagrees with RX set groups`() {
        val exercise = ExerciseId("00000000-0000-0000-0000-000000000001")
        fun movement(reps: List<Int>) = MovementPrescription(
            exercise, "Thruster",
            mapOf(PrescriptionVariant.RX to listOf(MovementTarget.Repetitions(reps.first()))),
            mapOf(PrescriptionVariant.RX to VariantPrescription(exercise, "Thruster", setGroups = reps.mapIndexed { index, count ->
                SetGroup("round-$index", 1, listOf(MovementTarget.Repetitions(count)))
            })),
        )
        fun block(reps: List<Int>) = WorkoutBlock(
            WorkoutBlockId("00000000-0000-0000-0000-000000000002"), "21-15-9", BlockIntent.CONDITIONING,
            WorkoutFormat.ForTime(repScheme = listOf(21, 15, 9)), listOf(movement(reps)),
        )
        block(listOf(21, 15, 9))
        assertFailsWith<IllegalArgumentException> { block(listOf(21, 12, 9)) }
        assertFailsWith<IllegalArgumentException> { block(listOf(21, 15)) }
    }

    @Test
    fun `Find 1RM format requires a load scored one rep strength block`() {
        val exercise = ExerciseId("00000000-0000-0000-0000-000000000001")
        val movement = MovementPrescription(exercise, "Back Squat", mapOf(PrescriptionVariant.RX to listOf(MovementTarget.Repetitions(1))))
        fun block(score: BlockScoreType) = WorkoutBlock(
            WorkoutBlockId("00000000-0000-0000-0000-000000000002"), "Find 1RM", BlockIntent.STRENGTH,
            WorkoutFormat.Find1Rm, listOf(movement), scoreType = score,
        )
        block(BlockScoreType.LOAD)
        assertFailsWith<IllegalArgumentException> { block(BlockScoreType.TIME) }
        val fixedLoad = MovementPrescription(exercise, "Back Squat", mapOf(PrescriptionVariant.RX to listOf(
            MovementTarget.Repetitions(1), MovementTarget.Load(BigDecimal(100), MovementUnit.KILOGRAMS),
        )))
        assertFailsWith<IllegalArgumentException> {
            WorkoutBlock(WorkoutBlockId("00000000-0000-0000-0000-000000000002"), "Find 1RM", BlockIntent.STRENGTH,
                WorkoutFormat.Find1Rm, listOf(fixedLoad), scoreType = BlockScoreType.LOAD)
        }
        val hiddenLoad = MovementPrescription(exercise, "Back Squat", mapOf(PrescriptionVariant.RX to listOf(MovementTarget.Repetitions(1))),
            mapOf(PrescriptionVariant.RX to VariantPrescription(exercise, "Back Squat", setGroups = listOf(
                SetGroup("one", 1, listOf(MovementTarget.Repetitions(1), MovementTarget.Load(BigDecimal(100), MovementUnit.KILOGRAMS))),
            ))))
        assertFailsWith<IllegalArgumentException> {
            WorkoutBlock(WorkoutBlockId("00000000-0000-0000-0000-000000000002"), "Find 1RM", BlockIntent.STRENGTH,
                WorkoutFormat.Find1Rm, listOf(hiddenLoad), scoreType = BlockScoreType.LOAD)
        }
    }
}
