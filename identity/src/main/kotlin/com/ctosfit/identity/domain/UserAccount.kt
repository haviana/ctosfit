package com.ctosfit.identity.domain

import java.time.Instant

data class UserAccount(
    val id: UserId,
    val email: String,
    val displayName: String,
    val passwordHash: String,
    val roles: Set<Role>,
    val createdAt: Instant,
) {
    fun toAuthenticatedUser(): AuthenticatedUser = AuthenticatedUser(id, email, displayName, roles)
}
