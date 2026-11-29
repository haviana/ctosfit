package com.ctosfit.programming.domain

@JvmInline
value class DayLayoutId(val value: String) {
    init {
        require(value.isNotBlank()) { "Day layout id must not be blank" }
    }
}

/** A saved section outline. Movements are added on the workout, not stored in the layout. */
data class DayLayoutSection(
    val name: String,
    val format: WorkoutFormat?,
    val timeCapSeconds: Int?,
    val timeSlot: String?,
) {
    init {
        require(name.isNotBlank()) { "Section name must not be blank" }
        require(name.length <= 80) { "Section name must be 80 characters or fewer" }
        require(timeCapSeconds == null || timeCapSeconds in 1..86_400) { "Time cap must be between 1 second and 24 hours" }
        require(timeSlot == null || (timeSlot.isNotBlank() && timeSlot.length <= 40)) {
            "Time slot must be 40 characters or fewer"
        }
    }
}

class DayLayoutTemplate(
    val id: DayLayoutId,
    val boxId: BoxId,
    val name: String,
    val sections: List<DayLayoutSection>,
) {
    init {
        require(name.isNotBlank()) { "Day layout name must not be blank" }
        require(name.length <= 80) { "Day layout name must be 80 characters or fewer" }
        require(sections.isNotEmpty()) { "A day layout needs at least one section" }
        require(sections.size <= 24) { "A day layout can have at most 24 sections" }
    }
}
