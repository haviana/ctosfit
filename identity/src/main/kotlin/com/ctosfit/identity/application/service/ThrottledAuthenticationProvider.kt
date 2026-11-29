package com.ctosfit.identity.application.service

import com.ctosfit.identity.application.port.out.AuthenticationProvider
import com.ctosfit.identity.domain.InvalidCredentialsException
import com.ctosfit.identity.domain.LoginCredentials
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap

/**
 * Stops a single process from checking the password after repeated failures.
 * The lock is in memory, so it does not follow a user across API instances.
 */
class ThrottledAuthenticationProvider(
    private val delegate: AuthenticationProvider,
    private val clock: Clock,
    private val maxFailures: Int = 5,
    private val lockout: Duration = Duration.ofSeconds(30),
) : AuthenticationProvider {
    private val failures = ConcurrentHashMap<String, Failure>()

    override fun authenticate(credentials: LoginCredentials) = try {
        val key = credentials.email.value
        val now = clock.instant()
        val current = failures[key]
        if (current != null && current.lockedUntil.isAfter(now)) {
            throw InvalidCredentialsException()
        }
        val user = delegate.authenticate(credentials)
        failures.remove(key)
        user
    } catch (ex: InvalidCredentialsException) {
        record(credentials.email.value, clock.instant())
        throw ex
    }

    private fun record(email: String, now: Instant) {
        failures.compute(email) { _, current ->
            val count = (current?.count ?: 0) + 1
            val lockedUntil = if (count >= maxFailures) now.plus(lockout) else Instant.EPOCH
            Failure(count, lockedUntil)
        }
    }

    private data class Failure(val count: Int, val lockedUntil: Instant)
}
