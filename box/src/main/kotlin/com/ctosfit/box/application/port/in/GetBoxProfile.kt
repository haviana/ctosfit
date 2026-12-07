package com.ctosfit.box.application.port.`in`

import com.ctosfit.box.domain.BoxId
import com.ctosfit.box.domain.BoxProfile

fun interface GetBoxProfile {
    fun get(boxId: BoxId): BoxProfile?
}
