package com.ctosfit.security

import com.ctosfit.identity.application.port.`in`.AcceptAccountInvite
import com.ctosfit.identity.application.port.`in`.Login
import com.ctosfit.identity.application.port.`in`.ManageAccountInvites
import com.ctosfit.identity.application.port.out.CurrentUser
import com.ctosfit.identity.domain.AuthenticationUnavailableException
import com.ctosfit.identity.domain.InviteForbiddenException
import com.ctosfit.identity.domain.InviteNotValidException
import com.ctosfit.identity.domain.InvalidCredentialsException
import com.ctosfit.identity.domain.IssuedAccessToken
import com.ctosfit.identity.domain.RejectedInputException
import com.ctosfit.identity.domain.Role
import org.springframework.http.CacheControl
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.security.SecurityRequirements
import io.swagger.v3.oas.annotations.tags.Tag
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.server.ResponseStatusException
import java.time.Instant

data class LoginRequest(val email: String? = null, val password: String? = null)
data class AcceptInviteRequest(val token: String? = null, val name: String? = null, val password: String? = null)
data class CreateInviteRequest(val email: String? = null, val role: String? = null)

data class AccessTokenResponse(
    val accessToken: String,
    val tokenType: String,
    val expiresIn: Long,
    val expiresAt: Instant,
)

data class CurrentAccountResponse(val id: String, val email: String, val name: String, val roles: List<String>)
data class CreatedInviteResponse(val id: String, val email: String, val role: String, val expiresAt: Instant, val inviteLink: String)
data class PendingInviteResponse(val id: String, val email: String, val role: String, val expiresAt: Instant, val createdAt: Instant)
data class InvitePreviewResponse(val email: String, val role: String)

@RestController
@Tag(name = "Authentication", description = "Local sign-in, account-invite acceptance, and the current account.")
class AuthController(
    private val login: Login,
    private val acceptInvite: AcceptAccountInvite,
    private val currentUser: CurrentUser,
) {
    @Operation(summary = "Sign in with email and password")
    @SecurityRequirements
    @PostMapping("/api/auth/login")
    fun login(@RequestBody request: LoginRequest): ResponseEntity<AccessTokenResponse> {
        val token = login.login(request.email.orEmpty(), request.password.orEmpty())
        return noStore(token.toResponse())
    }

    @Operation(summary = "Accept an account invite and receive an access token")
    @SecurityRequirements
    @PostMapping("/api/auth/accept-invite")
    fun accept(@RequestBody request: AcceptInviteRequest): ResponseEntity<AccessTokenResponse> {
        val token = acceptInvite.accept(request.token.orEmpty(), request.name.orEmpty(), request.password.orEmpty())
        return noStore(token.toResponse())
    }

    @Operation(summary = "Read the authenticated account")
    @GetMapping("/api/auth/me")
    fun me(): ResponseEntity<CurrentAccountResponse> {
        val user = currentUser.require()
        return noStore(CurrentAccountResponse(user.id.value, user.email, user.displayName, user.roles.map { it.name }.sorted()))
    }
}

@RestController
@Tag(name = "Account invites", description = "Invite-only account creation. The preview is public; management requires a box owner or coach.")
class AccountInviteController(private val invites: ManageAccountInvites) {
    @Operation(summary = "Create an account invite")
    @PostMapping("/api/invites")
    fun create(@RequestBody request: CreateInviteRequest): ResponseEntity<CreatedInviteResponse> {
        val role = request.role?.let { value -> Role.entries.firstOrNull { it.name == value } }
            ?: throw RejectedInputException("Role must be BOX_OWNER, COACH, or ATHLETE.")
        val created = invites.create(request.email.orEmpty(), role)
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(
            CreatedInviteResponse(created.id, created.email, created.role.name, created.expiresAt, created.inviteLink),
        )
    }

    @Operation(summary = "List pending account invites")
    @GetMapping("/api/invites")
    fun list(): ResponseEntity<List<PendingInviteResponse>> = noStore(
        invites.listPending().map { PendingInviteResponse(it.id, it.email, it.role.name, it.expiresAt, it.createdAt) },
    )

    @Operation(summary = "Revoke a pending account invite")
    @DeleteMapping("/api/invites/{id}")
    fun revoke(@PathVariable id: String): ResponseEntity<Void> {
        invites.revoke(id)
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build()
    }

    @Operation(summary = "Preview an account invite")
    @SecurityRequirements
    @GetMapping("/api/invites/{token}")
    fun preview(@PathVariable token: String): ResponseEntity<InvitePreviewResponse> {
        val preview = invites.preview(token)
        return noStore(InvitePreviewResponse(preview.email, preview.role.name))
    }
}

private fun IssuedAccessToken.toResponse() = AccessTokenResponse(token, "Bearer", expiresInSeconds, expiresAt)

private fun <T : Any> noStore(body: T): ResponseEntity<T> =
    ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body)

@RestControllerAdvice
class AuthExceptionHandler {
    @ExceptionHandler(InvalidCredentialsException::class)
    fun invalidCredentials(ex: InvalidCredentialsException) = error(HttpStatus.UNAUTHORIZED, ex.message)

    @ExceptionHandler(AuthenticationCredentialsNotFoundException::class)
    fun missingAuthentication() = error(HttpStatus.UNAUTHORIZED, "Authentication is required")

    @ExceptionHandler(AuthenticationUnavailableException::class)
    fun unavailable(ex: AuthenticationUnavailableException) = error(HttpStatus.NOT_FOUND, ex.message)

    @ExceptionHandler(InviteForbiddenException::class)
    fun forbidden(ex: InviteForbiddenException) = error(HttpStatus.FORBIDDEN, ex.message)

    @ExceptionHandler(InviteNotValidException::class)
    fun notValid(ex: InviteNotValidException) = error(HttpStatus.BAD_REQUEST, ex.message)

    @ExceptionHandler(RejectedInputException::class)
    fun rejected(ex: RejectedInputException) = error(HttpStatus.BAD_REQUEST, ex.message)

    @ExceptionHandler(SelectedBoxRequiredException::class, InvalidSelectedBoxException::class)
    fun invalidSelectedBox(ex: RuntimeException) = error(HttpStatus.BAD_REQUEST, ex.message)

    @ExceptionHandler(ResponseStatusException::class)
    fun responseStatus(ex: ResponseStatusException) = error(HttpStatus.valueOf(ex.statusCode.value()), ex.reason)

    private fun error(status: HttpStatus, message: String?): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(mapOf("error" to (message ?: status.reasonPhrase)))
}
