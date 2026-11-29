package com.ctosfit.identity.application.service

import com.ctosfit.identity.application.port.out.AuthenticationProvider
import com.ctosfit.identity.application.port.out.PasswordHasher
import com.ctosfit.identity.application.port.out.UserAccountRepository
import com.ctosfit.identity.domain.AuthenticatedUser
import com.ctosfit.identity.domain.InvalidCredentialsException
import com.ctosfit.identity.domain.LoginCredentials

class LocalDatabaseAuthProvider(
    private val users: UserAccountRepository,
    private val passwords: PasswordHasher,
) : AuthenticationProvider {
    override fun authenticate(credentials: LoginCredentials): AuthenticatedUser {
        val account = users.findByEmail(credentials.email.value)
        if (account == null || !passwords.matches(credentials.password, account.passwordHash)) {
            throw InvalidCredentialsException()
        }
        return account.toAuthenticatedUser()
    }
}
