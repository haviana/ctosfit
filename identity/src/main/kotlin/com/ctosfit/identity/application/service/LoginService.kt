package com.ctosfit.identity.application.service

import com.ctosfit.identity.application.port.`in`.Login
import com.ctosfit.identity.application.port.out.AuthenticationProvider
import com.ctosfit.identity.application.port.out.TokenIssuer
import com.ctosfit.identity.domain.EmailAddress
import com.ctosfit.identity.domain.InvalidCredentialsException
import com.ctosfit.identity.domain.IssuedAccessToken
import com.ctosfit.identity.domain.LoginCredentials

class LoginService(
    private val authentication: AuthenticationProvider,
    private val tokens: TokenIssuer,
) : Login {
    override fun login(email: String, password: String): IssuedAccessToken {
        if (password.isEmpty()) throw InvalidCredentialsException()
        val credentials = try {
            LoginCredentials(EmailAddress.parse(email), password)
        } catch (ex: IllegalArgumentException) {
            throw InvalidCredentialsException()
        }
        return tokens.issue(authentication.authenticate(credentials))
    }
}
