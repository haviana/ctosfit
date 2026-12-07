package com.ctosfit.security

import com.ctosfit.box.application.port.`in`.CreateBox
import com.ctosfit.box.application.port.out.BoxProfileRepository
import com.ctosfit.box.domain.BoxProfile
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.server.ResponseStatusException

data class CreateBoxRequest(
    @field:NotBlank @field:Size(max = 120) val name: String,
    @field:NotBlank @field:Size(max = 100) val timeZone: String = "UTC",
)

data class BoxResponse(val id: String, val name: String, val timeZone: String) {
    companion object { fun from(box: BoxProfile) = BoxResponse(box.id.value, box.name, box.timeZone) }
}

@RestController
@RequestMapping("/api/boxes")
@Tag(name = "Boxes", description = "Create a box or read the selected box profile for the authenticated user.")
class BoxController(
    private val createBox: CreateBox,
    private val tenantContextResolver: RequestTenantContextResolver,
    private val boxProfileRepository: BoxProfileRepository,
) {
    @Operation(summary = "Create a box and its first owner membership")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    fun create(@Valid @RequestBody request: CreateBoxRequest): BoxResponse =
        BoxResponse.from(createBox.create(request.name, request.timeZone))

    @Operation(summary = "Read the selected box profile")
    @GetMapping("/current")
    fun current(): BoxResponse {
        val context = tenantContextResolver.current()
        val box = boxProfileRepository.findById(context.boxId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Box was not found")
        return BoxResponse.from(box)
    }

    @ExceptionHandler(IllegalArgumentException::class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    fun invalidBox(error: IllegalArgumentException): Map<String, String> =
        mapOf("error" to (error.message ?: "Invalid box details"))
}
