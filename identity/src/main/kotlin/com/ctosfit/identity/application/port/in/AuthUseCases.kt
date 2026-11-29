package com.ctosfit.identity.application.port.`in`

import com.ctosfit.identity.domain.AccountInvitePreview
import com.ctosfit.identity.domain.AccountInviteSummary
import com.ctosfit.identity.domain.CreatedAccountInvite
import com.ctosfit.identity.domain.IssuedAccessToken
import com.ctosfit.identity.domain.Role

interface Login {
    fun login(email: String, password: String): IssuedAccessToken
}

interface AcceptAccountInvite {
    fun accept(token: String, name: String, password: String): IssuedAccessToken
}

interface ManageAccountInvites {
    fun create(email: String, role: Role): CreatedAccountInvite
    fun listPending(): List<AccountInviteSummary>
    fun revoke(id: String)
    fun preview(token: String): AccountInvitePreview
}
