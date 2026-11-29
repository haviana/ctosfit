package com.ctosfit.identity.application.port.out

import com.ctosfit.identity.domain.AuthenticatedUser
import com.ctosfit.identity.domain.LoginCredentials

/**
 * Checks presented credentials and returns the account. Implementations must not
 * reveal whether the email exists, and must not log the password or password hash.
 */
fun interface AuthenticationProvider {
    fun authenticate(credentials: LoginCredentials): AuthenticatedUser
}
