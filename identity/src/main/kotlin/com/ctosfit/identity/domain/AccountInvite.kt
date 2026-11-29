package com.ctosfit.identity.domain

import java.time.Instant

data class AccountInvite(
    val id: String,
    val email: String,
    val role: Role,
    val tokenHash: String,
    val invitedBy: UserId,
    val expiresAt: Instant,
    val acceptedAt: Instant?,
    val createdAt: Instant,
)

data class CreatedAccountInvite(
    val id: String,
    val email: String,
    val role: Role,
    val expiresAt: Instant,
    val inviteLink: String,
)

data class AccountInviteSummary(
    val id: String,
    val email: String,
    val role: Role,
    val expiresAt: Instant,
    val createdAt: Instant,
)

data class AccountInvitePreview(
    val email: String,
    val role: Role,
)
