package com.ctosfit.identity.domain

@JvmInline
value class EmailAddress(val value: String) {
    init {
        require(value.length in 3..320 && value.contains('@') && !value.any { it.isWhitespace() }) {
            "Email address is invalid"
        }
    }

    companion object {
        fun parse(raw: String): EmailAddress = EmailAddress(raw.trim().lowercase())
    }
}
