package com.ctosfit.identity.application.service

import com.ctosfit.identity.application.port.`in`.ManageAccountInvites
import com.ctosfit.identity.application.port.out.AccountInviteRepository
import com.ctosfit.identity.application.port.out.CurrentUser
import com.ctosfit.identity.application.port.out.InviteLinkBuilder
import com.ctosfit.identity.application.port.out.InviteTokenGenerator
import com.ctosfit.identity.application.port.out.UserAccountRepository
import com.ctosfit.identity.domain.AccountInvite
import com.ctosfit.identity.domain.AccountInvitePreview
import com.ctosfit.identity.domain.AccountInviteSummary
import com.ctosfit.identity.domain.CreatedAccountInvite
import com.ctosfit.identity.domain.EmailAddress
import com.ctosfit.identity.domain.InviteForbiddenException
import com.ctosfit.identity.domain.InviteNotValidException
import com.ctosfit.identity.domain.RejectedInputException
import com.ctosfit.identity.domain.Role
import java.time.Clock
import java.time.Duration
import java.util.UUID

class ManageAccountInvitesService(
    private val invites: AccountInviteRepository,
    private val users: UserAccountRepository,
    private val currentUser: CurrentUser,
    private val tokens: InviteTokenGenerator,
    private val links: InviteLinkBuilder,
    private val clock: Clock,
    private val lifetime: Duration = Duration.ofDays(7),
) : ManageAccountInvites {
    override fun create(email: String, role: Role): CreatedAccountInvite {
        val caller = currentUser.require()
        if (!canInvite(caller.roles, role)) {
            throw InviteForbiddenException("You cannot invite this role.")
        }
        val address = try {
            EmailAddress.parse(email)
        } catch (ex: IllegalArgumentException) {
            throw RejectedInputException("Email address is invalid.")
        }
        if (users.findByEmail(address.value) != null) {
            throw InviteForbiddenException("That email already has an account.")
        }
        val now = clock.instant()
        if (invites.hasPendingEmail(address.value, now)) {
            throw InviteForbiddenException("That email already has a pending invite.")
        }
        val generated = tokens.generate()
        val invite = AccountInvite(
            id = UUID.randomUUID().toString(),
            email = address.value,
            role = role,
            tokenHash = generated.tokenHash,
            invitedBy = caller.id,
            expiresAt = now.plus(lifetime),
            acceptedAt = null,
            createdAt = now,
        )
        invites.insert(invite)
        return CreatedAccountInvite(
            id = invite.id,
            email = invite.email,
            role = invite.role,
            expiresAt = invite.expiresAt,
            inviteLink = links.link(generated.rawToken),
        )
    }

    override fun listPending(): List<AccountInviteSummary> {
        val caller = currentUser.require()
        if (caller.roles.none { it == Role.BOX_OWNER || it == Role.COACH }) {
            throw InviteForbiddenException("You cannot view invites.")
        }
        val now = clock.instant()
        return invites.findPending(now)
            .filter { caller.hasRole(Role.BOX_OWNER) || it.invitedBy == caller.id }
            .sortedByDescending { it.createdAt }
            .map { AccountInviteSummary(it.id, it.email, it.role, it.expiresAt, it.createdAt) }
    }

    override fun revoke(id: String) {
        val caller = currentUser.require()
        val pending = invites.findPending(clock.instant()).firstOrNull { it.id == id }
            ?: throw InviteNotValidException()
        val allowed = caller.hasRole(Role.BOX_OWNER) || pending.invitedBy == caller.id
        if (!allowed) throw InviteForbiddenException("You cannot revoke this invite.")
        if (!invites.deletePending(id)) throw InviteNotValidException()
    }

    override fun preview(token: String): AccountInvitePreview {
        val raw = token.trim()
        if (raw.isEmpty()) throw InviteNotValidException()
        val invite = invites.findByTokenHash(AcceptAccountInviteService.hash(raw))
            ?: throw InviteNotValidException()
        if (invite.acceptedAt != null || !invite.expiresAt.isAfter(clock.instant())) {
            throw InviteNotValidException()
        }
        return AccountInvitePreview(invite.email, invite.role)
    }

    companion object {
        fun canInvite(callerRoles: Set<Role>, invitedRole: Role): Boolean = when {
            Role.BOX_OWNER in callerRoles -> true
            Role.COACH in callerRoles -> invitedRole == Role.ATHLETE
            else -> false
        }
    }
}
