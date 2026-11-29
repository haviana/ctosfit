package com.ctosfit.programming.application.port.out

import com.ctosfit.programming.domain.BoxId

data class BoxMemberView(
    val userId: String,
    val email: String?,
    val displayName: String?,
    val role: String,
)

/** Active members of one box. Implemented in the composition root so programming does not own identity tables. */
fun interface BoxRoster {
    fun members(boxId: BoxId): List<BoxMemberView>
}
