package com.ctosfit.identity.application.service

import com.ctosfit.identity.application.port.out.PasswordHasher
import com.ctosfit.identity.application.port.out.UserAccountRepository
import com.ctosfit.identity.domain.DuplicateAccountException
import com.ctosfit.identity.domain.EmailAddress
import com.ctosfit.identity.domain.RejectedInputException
import com.ctosfit.identity.domain.Role
import com.ctosfit.identity.domain.UserAccount
import com.ctosfit.identity.domain.UserId
import java.time.Clock
import java.util.UUID

class BootstrapAdminService(
    private val users: UserAccountRepository,
    private val passwords: PasswordHasher,
    private val clock: Clock,
) {
    fun ensure(email: String, password: String) {
        val trimmedEmail = email.trim()
        val passwordPresent = password.isNotEmpty()
        if (trimmedEmail.isEmpty() && !passwordPresent) return
        if (trimmedEmail.isEmpty() || !passwordPresent) {
            throw RejectedInputException(
                "Set both CTOSFIT_BOOTSTRAP_ADMIN_EMAIL and CTOSFIT_BOOTSTRAP_ADMIN_PASSWORD, or neither.",
            )
        }
        if (users.count() > 0) return
        if (password.length < AcceptAccountInviteService.MIN_PASSWORD_LENGTH) {
            throw RejectedInputException(
                "CTOSFIT_BOOTSTRAP_ADMIN_PASSWORD must be at least ${AcceptAccountInviteService.MIN_PASSWORD_LENGTH} characters.",
            )
        }
        val address = EmailAddress.parse(trimmedEmail)
        try {
            users.insert(
                UserAccount(
                    id = UserId(UUID.randomUUID().toString()),
                    email = address.value,
                    displayName = "Administrator",
                    passwordHash = passwords.hash(password),
                    roles = setOf(Role.BOX_OWNER),
                    createdAt = clock.instant(),
                ),
            )
        } catch (_: DuplicateAccountException) {
            return
        }
    }
}
