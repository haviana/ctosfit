package com.ctosfit.identity.application.port.out

import com.ctosfit.identity.domain.AuthenticatedUser

fun interface TokenVerifier {
    fun verify(token: String): AuthenticatedUser
}
