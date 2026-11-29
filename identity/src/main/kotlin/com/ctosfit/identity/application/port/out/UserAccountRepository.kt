package com.ctosfit.identity.application.port.out

import com.ctosfit.identity.domain.UserAccount
import com.ctosfit.identity.domain.UserId

interface UserAccountRepository {
    fun count(): Long
    fun findByEmail(email: String): UserAccount?
    fun findById(id: UserId): UserAccount?
    fun insert(account: UserAccount)
}
