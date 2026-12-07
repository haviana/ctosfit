package com.ctosfit.box.application.port.out

import com.ctosfit.box.domain.BoxId
import com.ctosfit.box.domain.BoxProfile

fun interface BoxProfileRepository {
    fun findById(boxId: BoxId): BoxProfile?
}
