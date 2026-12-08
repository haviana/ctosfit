package com.ctosfit.box.application.service

import com.ctosfit.box.application.port.out.BoxProfileRepository
import com.ctosfit.box.domain.BoxId
import com.ctosfit.box.domain.BoxProfile
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class GetBoxProfileServiceTest {
    @Test
    fun `returns matching box profile and null when missing`() {
        val boxId = BoxId("box-1")
        val profile = BoxProfile(boxId, "Northline", "Europe/Lisbon")
        val service = GetBoxProfileService(BoxProfileRepository { requested ->
            if (requested == boxId) profile else null
        })

        assertEquals(profile, service.get(boxId))
        assertNull(service.get(BoxId("box-missing")))
    }
}
