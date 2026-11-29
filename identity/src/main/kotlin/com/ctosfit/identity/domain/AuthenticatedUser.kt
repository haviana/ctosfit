package com.ctosfit.identity.domain

/**
 * A signed-in account. Providers may store this person differently, but use cases
 * only see the id, display name, email, and application roles.
 */
data class AuthenticatedUser(
    val id: UserId,
    val email: String,
    val displayName: String,
    val roles: Set<Role>,
) {
    init {
        require(email.isNotBlank()) { "Email must not be blank" }
        require(displayName.isNotBlank()) { "Display name must not be blank" }
        require(roles.isNotEmpty()) { "A user must have at least one role" }
    }

    fun hasRole(role: Role): Boolean = role in roles
}
