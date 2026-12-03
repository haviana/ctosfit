package com.ctosfit.programming.domain

import java.math.BigDecimal
import java.util.Collections

enum class MovementUnit {
    KILOGRAMS,
    POUNDS,
    METERS,
    KILOMETERS,
    CALORIES,
}

enum class PrescriptionVariant {
    RX,
    SCALED,
    BEGINNER,
    RX_PLUS,
}

sealed interface MovementTarget {
    data class Percentage1Rm(val percentage: BigDecimal, val exerciseId: ExerciseId) : MovementTarget {
        init { require(percentage > BigDecimal.ZERO && percentage <= BigDecimal(200)) { "Percentage must be between zero and 200" } }
    }

    data class Repetitions(val count: Int) : MovementTarget {
        init {
            require(count > 0) { "Repetitions must be greater than zero" }
        }
    }

    data class Load(val amount: BigDecimal, val unit: MovementUnit, val femaleValue: BigDecimal? = null) : MovementTarget {
        init {
            require(femaleValue == null || femaleValue > BigDecimal.ZERO)
            require(amount > BigDecimal.ZERO) { "Load must be greater than zero" }
            require(unit == MovementUnit.KILOGRAMS || unit == MovementUnit.POUNDS) {
                "Load unit must be kilograms or pounds"
            }
        }
    }

    data class Distance(val amount: BigDecimal, val unit: MovementUnit) : MovementTarget {
        init {
            require(amount > BigDecimal.ZERO) { "Distance must be greater than zero" }
            require(unit == MovementUnit.METERS || unit == MovementUnit.KILOMETERS) {
                "Distance unit must be meters or kilometers"
            }
        }
    }

    data class Duration(val seconds: Int) : MovementTarget {
        init {
            require(seconds > 0) { "Duration must be greater than zero" }
        }
    }

    data class Calories(val count: Int) : MovementTarget {
        init {
            require(count > 0) { "Calories must be greater than zero" }
        }
    }
}

class MovementPrescription(
    val exerciseId: ExerciseId,
    val movementName: String,
    variants: Map<PrescriptionVariant, List<MovementTarget>>,
    variantDetails: Map<PrescriptionVariant, VariantPrescription> = emptyMap(),
) {
    val variants: Map<PrescriptionVariant, List<MovementTarget>> =
        Collections.unmodifiableMap(
            variants.mapValues { (_, targets) -> Collections.unmodifiableList(targets.toList()) },
        )

    val variantDetails: Map<PrescriptionVariant, VariantPrescription> = Collections.unmodifiableMap(variantDetails.mapValues { it.value.snapshotCopy() })

    fun targetsFor(variant: PrescriptionVariant): List<MovementTarget> =
        variants[variant] ?: emptyList()

    init {
        require(variantDetails.keys.all { it in variants }) { "Variant details require a matching prescription" }
        variants.forEach { (variant, targets) ->
            val matching = variantDetails[variant]?.exerciseId ?: exerciseId
            require(targets.filterIsInstance<MovementTarget.Percentage1Rm>().all { it.exerciseId == matching }) { "Percentage reference must match prescribed exercise" }
        }
        require(movementName.isNotBlank()) { "Movement name must not be blank" }
        require(this.variants.isNotEmpty()) { "A movement must have at least one prescription variant" }
        require(this.variants.values.all { targets -> targets.isNotEmpty() }) {
            "Each prescription variant must have at least one target"
        }
    }

    internal fun snapshotCopy(): MovementPrescription =
        MovementPrescription(exerciseId, movementName, variants, variantDetails)
}

class SetGroup(val id: String, val sets: Int, targets: List<MovementTarget>, val restSeconds: Int? = null) {
    val targets: List<MovementTarget> = Collections.unmodifiableList(targets.toList())
    init {
        require(id.isNotBlank())
        require(sets > 0)
        require(targets.isNotEmpty())
        require(restSeconds == null || restSeconds in 1..86400)
    }
    internal fun snapshotCopy() = SetGroup(id, sets, targets, restSeconds)
}
class VariantPrescription(val exerciseId: ExerciseId, val movementName: String, val notes: String? = null, setGroups: List<SetGroup>) {
    val setGroups: List<SetGroup> = Collections.unmodifiableList(setGroups.map { it.snapshotCopy() })
    init {
        require(movementName.isNotBlank())
        require(setGroups.isNotEmpty())
        require(setGroups.map { it.id }.distinct().size == setGroups.size)
        require(setGroups.flatMap { it.targets }.filterIsInstance<MovementTarget.Percentage1Rm>().all { it.exerciseId == exerciseId }) { "Percentage reference must match prescribed exercise" }
    }
    internal fun snapshotCopy() = VariantPrescription(exerciseId, movementName, notes, setGroups)
}
