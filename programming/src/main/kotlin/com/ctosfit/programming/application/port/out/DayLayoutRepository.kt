package com.ctosfit.programming.application.port.out

import com.ctosfit.programming.domain.BoxId
import com.ctosfit.programming.domain.DayLayoutId
import com.ctosfit.programming.domain.DayLayoutTemplate

interface DayLayoutRepository {
    fun list(boxId: BoxId): List<DayLayoutTemplate>

    fun find(boxId: BoxId, id: DayLayoutId): DayLayoutTemplate?

    fun save(template: DayLayoutTemplate): DayLayoutTemplate

    fun delete(boxId: BoxId, id: DayLayoutId): Boolean
}
