package com.ctosfit.identity.application.service

import com.ctosfit.identity.application.port.`in`.AcceptAccountInvite
import com.ctosfit.identity.application.port.out.AccountInviteRepository
import com.ctosfit.identity.application.port.out.PasswordHasher
import com.ctosfit.identity.application.port.out.TokenIssuer
import com.ctosfit.identity.application.port.out.UserAccountRepository
import com.ctosfit.identity.domain.EmailAddress
import com.ctosfit.identity.domain.InviteNotValidException
import com.ctosfit.identity.domain.IssuedAccessToken
import com.ctosfit.identity.domain.RejectedInputException
import com.ctosfit.identity.domain.UserAccount
import com.ctosfit.identity.domain.UserId
import java.security.MessageDigest
import java.time.Clock
import java.util.HexFormat
import java.util.UUID

class AcceptAccountInviteService(
    private val invites: AccountInviteRepository,
    private val users: UserAccountRepository,
    private val passwords: PasswordHasher,
    private val tokens: TokenIssuer,
    private val clock: Clock,
) : AcceptAccountInvite {
    override fun accept(token: String, name: String, password: String): IssuedAccessToken {
        val rawToken = token.trim()
        if (rawToken.isEmpty()) throw InviteNotValidException()
        val invite = invites.findByTokenHash(hash(rawToken)) ?: throw InviteNotValidException()
        val now = clock.instant()
        if (invite.acceptedAt != null || !invite.expiresAt.isAfter(now)) throw InviteNotValidException()
        val displayName = name.trim()
        if (displayName.isEmpty() || displayName.length > 120) {
            throw RejectedInputException("Name must be between 1 and 120 characters.")
        }
        if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
            throw RejectedInputException("Password must be between $MIN_PASSWORD_LENGTH and $MAX_PASSWORD_LENGTH characters.")
        }
        val email = EmailAddress.parse(invite.email)
        if (users.findByEmail(email.value) != null) {
            throw RejectedInputException("An account already exists for this email.")
        }
        val account = UserAccount(
            id = UserId(UUID.randomUUID().toString()),
            email = email.value,
            displayName = displayName,
            passwordHash = passwords.hash(password),
            roles = setOf(invite.role),
            createdAt = now,
        )
        if (!invites.accept(invite.id, account, now)) throw InviteNotValidException()
        return tokens.issue(account.toAuthenticatedUser())
    }

    companion object {
        const val MIN_PASSWORD_LENGTH = 12
        const val MAX_PASSWORD_LENGTH = 200

        fun hash(rawToken: String): String {
            val digest = MessageDigest.getInstance("SHA-256").digest(rawToken.toByteArray(Charsets.UTF_8))
            return HexFormat.of().formatHex(digest)
        }
    }
}
