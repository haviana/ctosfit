package com.ctosfit.identity.application.port.out

import com.ctosfit.identity.domain.AuthenticatedUser

fun interface CurrentUser {
    fun require(): AuthenticatedUser
}
