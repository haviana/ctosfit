package com.ctosfit.security

import com.ctosfit.identity.application.port.out.GeneratedInviteToken
import com.ctosfit.identity.application.port.out.InviteLinkBuilder
import com.ctosfit.identity.application.port.out.InviteTokenGenerator
import com.ctosfit.identity.application.port.out.PasswordHasher
import com.ctosfit.identity.application.service.AcceptAccountInviteService
import org.springframework.security.crypto.factory.PasswordEncoderFactories
import java.security.SecureRandom
import java.util.Base64

class DelegatingPasswordHasher : PasswordHasher {
    private val encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder()

    override fun hash(password: String): String = encoder.encode(password) ?: error("Password encoder returned no hash")

    override fun matches(password: String, passwordHash: String): Boolean = encoder.matches(password, passwordHash)
}

class SecureInviteTokenGenerator : InviteTokenGenerator {
    private val random = SecureRandom()

    override fun generate(): GeneratedInviteToken {
        val bytes = ByteArray(32)
        random.nextBytes(bytes)
        val rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
        return GeneratedInviteToken(rawToken, AcceptAccountInviteService.hash(rawToken))
    }
}

class ConfiguredInviteLinkBuilder(
    private val publicUrl: String,
    private val allowedOrigins: String,
) : InviteLinkBuilder {
    override fun link(rawToken: String): String {
        val configured = publicUrl.trim().trimEnd('/')
        val origin = configured.ifBlank { allowedOrigins.split(',').firstOrNull { it.isNotBlank() }?.trim()?.trimEnd('/') ?: "" }
        return "$origin/invite/$rawToken"
    }
}
