package com.ctosfit.box.application.service

import com.ctosfit.box.application.port.out.AuthenticatedUserProvider
import com.ctosfit.box.application.port.out.UserBoxMembershipRepository
import com.ctosfit.box.domain.AuthenticatedUserId
import com.ctosfit.box.domain.BoxId
import com.ctosfit.box.domain.BoxProfile
import com.ctosfit.box.domain.BoxRole
import com.ctosfit.box.domain.UserBoxMembership
import kotlin.test.Test
import kotlin.test.assertEquals

class ListUserBoxesServiceTest {
    @Test
    fun `lists active boxes for the authenticated user only`() {
        val caller = AuthenticatedUserId("coach-1")
        val memberships = listOf(
            UserBoxMembership(BoxProfile(BoxId("box-1"), "Northline", "Europe/Lisbon"), BoxRole.BOX_OWNER),
            UserBoxMembership(BoxProfile(BoxId("box-2"), "Harbor", "UTC"), BoxRole.ATHLETE),
        )
        val service = ListUserBoxesService(
            AuthenticatedUserProvider { caller },
            UserBoxMembershipRepository { requested ->
                if (requested == caller) memberships else emptyList()
            },
        )

        assertEquals(memberships, service.listForCurrentUser())
    }
}
