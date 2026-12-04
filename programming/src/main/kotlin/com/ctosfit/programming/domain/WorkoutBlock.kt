package com.ctosfit.programming.domain

import java.util.Collections

enum class BlockIntent {
    WARM_UP,
    COOLDOWN,
    STRENGTH,
    CONDITIONING,
    SKILL,
    ACCESSORY,
}

sealed interface WorkoutFormat {
    data class Rest(val durationSeconds: Int) : WorkoutFormat { init { require(durationSeconds in 1..86400) } }
    data class Amrap(val durationSeconds: Int, val restBetweenRoundsSeconds: Int? = null) : WorkoutFormat {
        init {
            require(durationSeconds > 0) { "AMRAP duration must be greater than zero" }
            require(restBetweenRoundsSeconds == null || restBetweenRoundsSeconds in 1..86400) { "Rest between rounds must be between 1 second and 24 hours" }
        }
    }

    data class Emom(val intervalSeconds: Int, val intervalCount: Int) : WorkoutFormat {
        init {
            require(intervalSeconds > 0) { "EMOM interval must be greater than zero" }
            require(intervalCount > 0) { "EMOM interval count must be greater than zero" }
        }
    }

    class ForTime(val timeCapSeconds: Int? = null, repScheme: List<Int> = emptyList()) : WorkoutFormat {
        val repScheme: List<Int> = Collections.unmodifiableList(repScheme.toList())
        init {
            require(timeCapSeconds == null || timeCapSeconds > 0) { "Time cap must be greater than zero" }
            require(repScheme.all { it > 0 }) { "Rep scheme values must be greater than zero" }
            require(repScheme.size <= 100) { "Rep scheme must have at most 100 rounds" }
        }
        override fun equals(other: Any?): Boolean = other is ForTime && timeCapSeconds == other.timeCapSeconds && repScheme == other.repScheme
        override fun hashCode(): Int = 31 * (timeCapSeconds ?: 0) + repScheme.hashCode()
        override fun toString(): String = "ForTime(timeCapSeconds=$timeCapSeconds, repScheme=$repScheme)"
    }

    data class Tabata(val workSeconds: Int, val restSeconds: Int, val rounds: Int) : WorkoutFormat {
        init {
            require(workSeconds > 0 && restSeconds > 0 && rounds > 0) { "Tabata intervals must be positive" }
        }
    }

    data class Intervals(val rounds: Int, val workSeconds: Int, val restSeconds: Int) : WorkoutFormat {
        init {
            require(rounds > 0 && workSeconds > 0 && restSeconds > 0) { "Interval values must be positive" }
        }
    }

    data class RoundsAndReps(val rounds: Int? = null) : WorkoutFormat {
        init {
            require(rounds == null || rounds > 0) { "Rounds must be greater than zero" }
        }
    }

    data class SetsAndReps(val sets: Int, val restSeconds: Int? = null) : WorkoutFormat {
        init {
            require(sets > 0) { "Set count must be greater than zero" }
            require(restSeconds == null || restSeconds > 0) { "Rest time must be greater than zero" }
        }
    }

    data class Chipper(val timeCapSeconds: Int? = null) : WorkoutFormat {
        init {
            require(timeCapSeconds == null || timeCapSeconds > 0) { "Time cap must be greater than zero" }
        }
    }

    /** Free-form coaching notes. A notes section can be published without movements. */
    data object Notes : WorkoutFormat

    /** A single movement with one prescribed rep, scored by the achieved load. */
    data object Find1Rm : WorkoutFormat
}

enum class PartnerMode {
    SHARED_WORK,
    SYNCHRONIZED,
}

enum class BlockScoreType { NONE, TIME, ROUNDS_AND_REPS, LOAD }

class WorkoutBlock(
    val id: WorkoutBlockId,
    val title: String,
    val intent: BlockIntent,
    val format: WorkoutFormat?,
    movements: List<MovementPrescription>,
    val instructions: String? = null,
    val partnerMode: PartnerMode? = null,
    val timeCapSeconds: Int? = null,
    val timeSlot: String? = null,
    val scoreType: BlockScoreType? = null,
    variantFormats: Map<PrescriptionVariant, WorkoutFormat> = emptyMap(),
    val benchmarkId: String? = null,
    val benchmarkName: String? = null,
) {
    val variantFormats = Collections.unmodifiableMap(variantFormats.toMap())
    val movements: List<MovementPrescription> =
        Collections.unmodifiableList(movements.map(MovementPrescription::snapshotCopy))

    val isUnscored: Boolean get() = scoreType == BlockScoreType.NONE || format is WorkoutFormat.Rest || format is WorkoutFormat.Notes || intent == BlockIntent.WARM_UP || intent == BlockIntent.COOLDOWN
    init {
        require(!isUnscored || scoreType == null || scoreType == BlockScoreType.NONE) { "This section is unscored" }
        require(format !is WorkoutFormat.Rest || variantFormats.values.all { it is WorkoutFormat.Rest }) { "Rest variants must remain rest" }
        require(format !is WorkoutFormat.Rest || scoreType == null || scoreType == BlockScoreType.NONE) { "Rest is unscored" }
        require(title.isNotBlank()) { "Workout block title must not be blank" }
        require(title.length <= 80) { "Workout section name must be 80 characters or fewer" }
        require(timeCapSeconds == null || timeCapSeconds in 1..86_400) { "Time cap must be between 1 second and 24 hours" }
        require(timeSlot == null || (timeSlot.isNotBlank() && timeSlot.length <= 40)) {
            "Time slot must be 40 characters or fewer"
        }
        if (format is WorkoutFormat.ForTime && format.repScheme.isNotEmpty()) {
            require(this.movements.isNotEmpty()) { "A rep ladder requires movements" }
            this.movements.forEach { movement ->
                val groups = movement.variantDetails[PrescriptionVariant.RX]?.setGroups
                require(groups?.size == format.repScheme.size && groups.zip(format.repScheme).all { (group, count) ->
                    group.sets == 1 && group.targets.filterIsInstance<MovementTarget.Repetitions>().singleOrNull()?.count == count
                }) { "RX set groups must match the section rep ladder" }
            }
        }
        if (format == WorkoutFormat.Find1Rm) {
            require(intent == BlockIntent.STRENGTH && scoreType == BlockScoreType.LOAD && this.movements.size == 1 &&
                this.movements.single().let { movement ->
                    movement.variants.values.all { targets ->
                        targets.filterIsInstance<MovementTarget.Repetitions>().singleOrNull()?.count == 1 && targets.none { it is MovementTarget.Load }
                    } && movement.variantDetails.values.all { detail ->
                        detail.setGroups.all { group -> group.targets.none { it is MovementTarget.Load } }
                    }
                }
            ) { "Find 1RM requires one strength movement, one RX rep, and load scoring" }
        }
    }

    internal fun snapshotCopy(): WorkoutBlock =
        WorkoutBlock(id, title, intent, format, movements, instructions, partnerMode, timeCapSeconds, timeSlot, scoreType, variantFormats, benchmarkId, benchmarkName)
}
