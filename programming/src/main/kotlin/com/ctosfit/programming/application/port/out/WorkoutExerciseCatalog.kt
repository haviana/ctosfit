package com.ctosfit.programming.application.port.out

import com.ctosfit.programming.domain.*

fun interface WorkoutExerciseCatalog {
    fun validate(blocks: List<WorkoutBlock>)
}
