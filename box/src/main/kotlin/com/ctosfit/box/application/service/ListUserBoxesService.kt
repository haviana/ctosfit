package com.ctosfit.box.application.service

import com.ctosfit.box.application.port.`in`.ListUserBoxes
import com.ctosfit.box.application.port.out.AuthenticatedUserProvider
import com.ctosfit.box.application.port.out.UserBoxMembershipRepository
import com.ctosfit.box.domain.UserBoxMembership

class ListUserBoxesService(
    private val authenticatedUserProvider: AuthenticatedUserProvider,
    private val userBoxMembershipRepository: UserBoxMembershipRepository,
) : ListUserBoxes {
    override fun listForCurrentUser(): List<UserBoxMembership> =
        userBoxMembershipRepository.findActiveByUserId(authenticatedUserProvider.currentUserId())
}
