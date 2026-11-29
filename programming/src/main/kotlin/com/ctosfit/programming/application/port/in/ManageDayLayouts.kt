package com.ctosfit.programming.application.port.`in`

import com.ctosfit.programming.domain.DayLayoutId
import com.ctosfit.programming.domain.DayLayoutSection
import com.ctosfit.programming.domain.DayLayoutTemplate

interface ManageDayLayouts {
    fun list(): List<DayLayoutTemplate>

    fun get(id: DayLayoutId): DayLayoutTemplate

    fun create(name: String, sections: List<DayLayoutSection>): DayLayoutTemplate

    fun update(id: DayLayoutId, name: String, sections: List<DayLayoutSection>): DayLayoutTemplate

    fun delete(id: DayLayoutId)
}
