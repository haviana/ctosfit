package com.ctosfit.box.application.service

import com.ctosfit.box.application.port.`in`.GetBoxProfile
import com.ctosfit.box.application.port.out.BoxProfileRepository
import com.ctosfit.box.domain.BoxId
import com.ctosfit.box.domain.BoxProfile

class GetBoxProfileService(
    private val boxProfileRepository: BoxProfileRepository,
) : GetBoxProfile {
    override fun get(boxId: BoxId): BoxProfile? = boxProfileRepository.findById(boxId)
}
