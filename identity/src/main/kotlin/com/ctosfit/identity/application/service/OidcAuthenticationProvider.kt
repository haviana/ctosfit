package com.ctosfit.identity.application.service

import com.ctosfit.identity.application.port.out.AuthenticationProvider
import com.ctosfit.identity.domain.AuthenticationUnavailableException
import com.ctosfit.identity.domain.LoginCredentials

/**
 * Password login is not part of the OIDC provider. The browser completes that
 * sign-in with the configured issuer and then sends the resulting access token.
 */
class OidcAuthenticationProvider : AuthenticationProvider {
    override fun authenticate(credentials: LoginCredentials): Nothing =
        throw AuthenticationUnavailableException(
            "Password sign-in is disabled. This deployment uses an external identity provider.",
        )
}
