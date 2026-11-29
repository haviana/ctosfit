package com.ctosfit.identity.application.port.out

import com.ctosfit.identity.domain.AccountInvite
import java.time.Instant

interface AccountInviteRepository {
    fun insert(invite: AccountInvite)
    fun findByTokenHash(tokenHash: String): AccountInvite?
    fun findPending(now: Instant): List<AccountInvite>
    fun hasPendingEmail(email: String, now: Instant): Boolean
    fun deletePending(id: String): Boolean
    /**
     * Inserts the user and marks the invite accepted in one transaction.
     * Returns false when the invite was already accepted, revoked, or expired.
     */
    fun accept(inviteId: String, account: com.ctosfit.identity.domain.UserAccount, acceptedAt: Instant): Boolean
}
