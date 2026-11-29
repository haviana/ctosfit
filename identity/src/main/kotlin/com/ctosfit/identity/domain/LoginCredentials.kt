package com.ctosfit.identity.domain

data class LoginCredentials(
    val email: EmailAddress,
    val password: String,
)
