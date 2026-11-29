package com.ctosfit.identity.application.service

import com.ctosfit.identity.application.port.`in`.AcceptAccountInvite
import com.ctosfit.identity.application.port.`in`.ManageAccountInvites
import com.ctosfit.identity.domain.AccountInvitePreview
import com.ctosfit.identity.domain.AccountInviteSummary
import com.ctosfit.identity.domain.AuthenticationUnavailableException
import com.ctosfit.identity.domain.CreatedAccountInvite
import com.ctosfit.identity.domain.IssuedAccessToken
import com.ctosfit.identity.domain.Role

class UnavailableAccountInvites : ManageAccountInvites, AcceptAccountInvite {
    override fun create(email: String, role: Role): CreatedAccountInvite = unavailable()
    override fun listPending(): List<AccountInviteSummary> = unavailable()
    override fun revoke(id: String) = unavailable()
    override fun preview(token: String): AccountInvitePreview = unavailable()
    override fun accept(token: String, name: String, password: String): IssuedAccessToken = unavailable()

    private fun unavailable(): Nothing =
        throw AuthenticationUnavailableException(
            "Account invites are disabled. This deployment uses an external identity provider.",
        )
}
