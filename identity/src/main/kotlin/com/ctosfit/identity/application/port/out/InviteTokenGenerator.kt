package com.ctosfit.identity.application.port.out

fun interface InviteTokenGenerator {
    fun generate(): GeneratedInviteToken
}

data class GeneratedInviteToken(
    val rawToken: String,
    val tokenHash: String,
)
