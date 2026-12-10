package com.ctosfit.security

import com.ctosfit.box.application.port.`in`.CreateBox
import com.ctosfit.box.application.port.`in`.GetBoxProfile
import com.ctosfit.box.application.port.`in`.ListUserBoxes
import com.ctosfit.box.domain.BoxProfile
import com.ctosfit.box.domain.UserBoxMembership
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import org.springframework.http.CacheControl
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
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

data class MemberBoxResponse(val id: String, val name: String, val timeZone: String, val role: String) {
    companion object {
        fun from(membership: UserBoxMembership) =
            MemberBoxResponse(membership.box.id.value, membership.box.name, membership.box.timeZone, membership.role.name)
    }
}

@RestController
@RequestMapping("/api/boxes")
@Tag(name = "Boxes", description = "Create a box or read the authenticated user's boxes.")
class BoxController(
    private val createBox: CreateBox,
    private val tenantContextResolver: RequestTenantContextResolver,
    private val getBoxProfile: GetBoxProfile,
    private val listUserBoxes: ListUserBoxes,
) {
    @Operation(summary = "List boxes where the authenticated user holds an active membership")
    @GetMapping("/mine")
    fun list(): ResponseEntity<List<MemberBoxResponse>> = ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(listUserBoxes.listForCurrentUser().map(MemberBoxResponse::from))

    @Operation(summary = "Create a box and its first owner membership")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    fun create(@Valid @RequestBody request: CreateBoxRequest): BoxResponse =
        BoxResponse.from(createBox.create(request.name, request.timeZone))

    @Operation(summary = "Read the selected box profile")
    @GetMapping("/current")
    fun current(): BoxResponse {
        val context = tenantContextResolver.current()
        val box = getBoxProfile.get(context.boxId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Box was not found")
        return BoxResponse.from(box)
    }

    @ExceptionHandler(IllegalArgumentException::class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    fun invalidBox(error: IllegalArgumentException): Map<String, String> =
        mapOf("error" to (error.message ?: "Invalid box details"))
}
