package com.ctosfit.box.application.port.`in`

import com.ctosfit.box.domain.UserBoxMembership

fun interface ListUserBoxes {
    fun listForCurrentUser(): List<UserBoxMembership>
}
