package com.ctosfit.identity.domain

/** Bad credentials, lockout, and unknown accounts share this failure. Do not add detail. */
class InvalidCredentialsException : RuntimeException("Invalid email or password.")

/** The selected provider does not support this operation. */
class AuthenticationUnavailableException(message: String) : RuntimeException(message)

class InviteForbiddenException(message: String) : RuntimeException(message)

class InviteNotValidException : RuntimeException("This invite is no longer valid.")

class RejectedInputException(message: String) : RuntimeException(message)

/** Another insert won the race for this email. */
class DuplicateAccountException : RuntimeException()
