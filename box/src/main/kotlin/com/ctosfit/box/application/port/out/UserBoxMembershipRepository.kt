package com.ctosfit.box.application.port.out

import com.ctosfit.box.domain.AuthenticatedUserId
import com.ctosfit.box.domain.UserBoxMembership

fun interface UserBoxMembershipRepository {
    fun findActiveByUserId(userId: AuthenticatedUserId): List<UserBoxMembership>
}
