package com.ctosfit.exercise.domain

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class StandardMovementCatalogTest {
    @Test
    fun `catalog covers the standard categories without duplicate keys`() {
        val movements = StandardMovementCatalog.movements
        assertTrue(movements.size >= 70)
        assertEquals(movements.size, movements.map { it.key }.toSet().size)
        assertEquals(
            setOf("Barbell", "Dumbbell", "Kettlebell", "Gymnastics", "Cardio", "Strength machine", "Bodyweight"),
            movements.map { it.category }.toSet(),
        )
        assertTrue(movements.any { it.name == "Thruster" && it.measure == DefaultMeasure.WEIGHT })
        assertTrue(movements.any { it.name == "Row" && it.measure == DefaultMeasure.CALORIES })
    }
}
