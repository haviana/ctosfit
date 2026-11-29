package com.ctosfit.programming.domain

enum class WorkoutVisibility {
    BOX,
    PRIVATE,
}

/** Who may read a private publication. Box owners and coaches see every private session in the box. */
data class WorkoutViewer(val userId: String, val seesAllPrivate: Boolean) {
    init {
        require(userId.isNotBlank()) { "Viewer id must not be blank" }
    }
}

/** Audience copied from a draft onto its immutable publication. */
data class WorkoutAudience(val visibility: WorkoutVisibility, val athleteIds: Set<String>) {
    init {
        require(athleteIds.size <= 30) { "A private session can be assigned to at most 30 athletes" }
        require(athleteIds.all { it.isNotBlank() && it.length <= 255 }) { "Athlete id must not be blank" }
        if (visibility == WorkoutVisibility.PRIVATE) {
            require(athleteIds.isNotEmpty()) { "Private training needs at least one athlete" }
        } else {
            require(athleteIds.isEmpty()) { "A box workout has no private assignment" }
        }
    }

    companion object {
        fun box() = WorkoutAudience(WorkoutVisibility.BOX, emptySet())
    }
}
