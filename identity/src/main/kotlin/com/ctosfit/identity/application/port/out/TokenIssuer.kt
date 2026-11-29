package com.ctosfit.identity.application.port.out

import com.ctosfit.identity.domain.AuthenticatedUser
import com.ctosfit.identity.domain.IssuedAccessToken

fun interface TokenIssuer {
    fun issue(user: AuthenticatedUser): IssuedAccessToken
}
