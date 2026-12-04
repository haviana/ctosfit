package com.ctosfit.programming.adapter.`in`.http

import com.ctosfit.programming.application.port.`in`.ManageDayLayouts
import com.ctosfit.programming.application.port.out.BoxRoster
import com.ctosfit.programming.application.port.out.CurrentCoachContextProvider
import com.ctosfit.programming.application.service.DayLayoutNotFoundException
import com.ctosfit.programming.domain.DayLayoutId
import com.ctosfit.programming.domain.DayLayoutSection
import com.ctosfit.programming.domain.DayLayoutTemplate
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.bind.annotation.RestControllerAdvice

data class DayLayoutSectionRequest(
    val name: String,
    val format: WorkoutFormatRequest? = null,
    val timeCapSeconds: Int? = null,
    val timeSlot: String? = null,
) {
    fun toDomain() = DayLayoutSection(name.trim(), format?.toDomain(), timeCapSeconds, timeSlot?.trim()?.ifBlank { null })
}

data class SaveDayLayoutRequest(
    val name: String,
    val sections: List<DayLayoutSectionRequest>,
)

data class DayLayoutResponse(
    val id: String,
    val name: String,
    val sections: List<DayLayoutSectionRequest>,
) {
    companion object {
        fun from(template: DayLayoutTemplate) = DayLayoutResponse(
            id = template.id.value,
            name = template.name,
            sections = template.sections.map { section ->
                DayLayoutSectionRequest(
                    name = section.name,
                    format = section.format?.toRequest(),
                    timeCapSeconds = section.timeCapSeconds,
                    timeSlot = section.timeSlot,
                )
            },
        )
    }
}

data class BoxMemberResponse(
    val userId: String,
    val email: String?,
    val displayName: String?,
    val role: String,
)

@RestController
@RequestMapping("/api/coaches/day-layouts")
@Tag(name = "Day layouts", description = "Reusable day templates for the selected box.")
class DayLayoutController(
    private val manageDayLayouts: ManageDayLayouts,
) {
    @Operation(summary = "List day layouts")
    @GetMapping
    fun list(): List<DayLayoutResponse> = manageDayLayouts.list().map(DayLayoutResponse::from)

    @Operation(summary = "Create a day layout")
    @PostMapping
    fun create(@RequestBody request: SaveDayLayoutRequest): ResponseEntity<DayLayoutResponse> =
        ResponseEntity.status(HttpStatus.CREATED).body(
            DayLayoutResponse.from(manageDayLayouts.create(request.name, request.sections.map { it.toDomain() })),
        )

    @Operation(summary = "Update a day layout")
    @PutMapping("/{layoutId}")
    fun update(
        @PathVariable layoutId: String,
        @RequestBody request: SaveDayLayoutRequest,
    ): DayLayoutResponse = DayLayoutResponse.from(
        manageDayLayouts.update(DayLayoutId(layoutId), request.name, request.sections.map { it.toDomain() }),
    )

    @Operation(summary = "Delete a day layout")
    @DeleteMapping("/{layoutId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(@PathVariable layoutId: String) {
        manageDayLayouts.delete(DayLayoutId(layoutId))
    }
}

@RestController
@RequestMapping("/api/coaches/members")
@Tag(name = "Box members", description = "Athletes in the selected box.")
class BoxMemberController(
    private val boxRoster: BoxRoster,
    private val currentCoachContextProvider: CurrentCoachContextProvider,
) {
    @Operation(summary = "List athletes in the selected box")
    @GetMapping
    fun members(): List<BoxMemberResponse> =
        boxRoster.members(currentCoachContextProvider.currentCoachContext().boxId)
            .filter { it.role == "ATHLETE" }
            .map { BoxMemberResponse(it.userId, it.email, it.displayName, it.role) }
}

@RestControllerAdvice(assignableTypes = [DayLayoutController::class])
class DayLayoutHttpExceptionHandler {
    @ExceptionHandler(IllegalArgumentException::class)
    fun badRequest(exception: IllegalArgumentException): ResponseEntity<Map<String, String>> =
        ResponseEntity.badRequest().body(mapOf("error" to (exception.message ?: "Invalid day layout")))

    @ExceptionHandler(DayLayoutNotFoundException::class)
    fun notFound(exception: DayLayoutNotFoundException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to exception.message.orEmpty()))
}
