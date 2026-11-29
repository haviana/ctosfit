package com.ctosfit.programming.application.service

import com.ctosfit.programming.application.port.`in`.ManageDayLayouts
import com.ctosfit.programming.application.port.out.CurrentCoachContextProvider
import com.ctosfit.programming.application.port.out.DayLayoutRepository
import com.ctosfit.programming.domain.DayLayoutId
import com.ctosfit.programming.domain.DayLayoutSection
import com.ctosfit.programming.domain.DayLayoutTemplate
import java.util.UUID

class DayLayoutNotFoundException : RuntimeException("Day layout was not found")

class ManageDayLayoutsService(
    private val repository: DayLayoutRepository,
    private val currentCoachContextProvider: CurrentCoachContextProvider,
) : ManageDayLayouts {
    override fun list(): List<DayLayoutTemplate> =
        repository.list(currentCoachContextProvider.currentCoachContext().boxId)

    override fun get(id: DayLayoutId): DayLayoutTemplate {
        val boxId = currentCoachContextProvider.currentCoachContext().boxId
        return repository.find(boxId, id) ?: throw DayLayoutNotFoundException()
    }

    override fun create(name: String, sections: List<DayLayoutSection>): DayLayoutTemplate {
        val boxId = currentCoachContextProvider.currentCoachContext().boxId
        return repository.save(
            DayLayoutTemplate(
                id = DayLayoutId(UUID.randomUUID().toString()),
                boxId = boxId,
                name = name.trim(),
                sections = sections,
            ),
        )
    }

    override fun update(id: DayLayoutId, name: String, sections: List<DayLayoutSection>): DayLayoutTemplate {
        val boxId = currentCoachContextProvider.currentCoachContext().boxId
        repository.find(boxId, id) ?: throw DayLayoutNotFoundException()
        return repository.save(
            DayLayoutTemplate(id = id, boxId = boxId, name = name.trim(), sections = sections),
        )
    }

    override fun delete(id: DayLayoutId) {
        val boxId = currentCoachContextProvider.currentCoachContext().boxId
        if (!repository.delete(boxId, id)) throw DayLayoutNotFoundException()
    }
}
