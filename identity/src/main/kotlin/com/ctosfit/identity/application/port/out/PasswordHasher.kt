package com.ctosfit.identity.application.port.out

interface PasswordHasher {
    fun hash(password: String): String
    fun matches(password: String, passwordHash: String): Boolean
}
