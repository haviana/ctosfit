package com.ctosfit.programming.application.port.out

import com.ctosfit.programming.domain.WorkoutViewer

/** Authenticated caller, resolved by the application from the token. Programming does not read security types. */
fun interface CurrentWorkoutViewer {
    fun current(): WorkoutViewer
}
