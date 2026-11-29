package com.ctosfit.identity.domain

import java.time.Instant

data class IssuedAccessToken(
    val token: String,
    val expiresAt: Instant,
    val expiresInSeconds: Long,
) {
    init {
        require(token.isNotBlank()) { "Access token must not be blank" }
        require(expiresInSeconds > 0) { "Access token expiry must be positive" }
    }
}
