package com.ctosfit.identity.application.port.out

fun interface InviteLinkBuilder {
    fun link(rawToken: String): String
}
