package com.ctosfit.security

import com.ctosfit.identity.application.port.out.TokenIssuer
import com.ctosfit.identity.application.port.out.TokenVerifier
import com.ctosfit.identity.domain.AuthenticatedUser
import com.ctosfit.identity.domain.IssuedAccessToken
import com.ctosfit.identity.domain.Role
import com.ctosfit.identity.domain.UserId
import com.nimbusds.jose.jwk.source.ImmutableSecret
import org.springframework.security.oauth2.jose.jws.MacAlgorithm
import org.springframework.security.oauth2.jwt.JwsHeader
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.security.oauth2.jwt.JwtClaimsSet
import org.springframework.security.oauth2.jwt.JwtDecoder
import org.springframework.security.oauth2.jwt.JwtEncoder
import org.springframework.security.oauth2.jwt.JwtEncoderParameters
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder
import java.time.Clock
import java.time.Duration
import javax.crypto.SecretKey

object LocalTokens {
    const val ISSUER = "ctosfit-local"
    const val AUDIENCE = "ctosfit-api"

    fun encoder(secret: SecretKey): JwtEncoder = NimbusJwtEncoder(ImmutableSecret(secret))

    fun decoder(secret: SecretKey): JwtDecoder {
        val decoder = NimbusJwtDecoder.withSecretKey(secret).macAlgorithm(MacAlgorithm.HS256).build()
        val audience = org.springframework.security.oauth2.core.OAuth2TokenValidator<Jwt> { token ->
            if (token.audience?.contains(AUDIENCE) == true) {
                org.springframework.security.oauth2.core.OAuth2TokenValidatorResult.success()
            } else {
                org.springframework.security.oauth2.core.OAuth2TokenValidatorResult.failure(
                    org.springframework.security.oauth2.core.OAuth2Error("invalid_token", "JWT audience does not match this application", null),
                )
            }
        }
        decoder.setJwtValidator(
            org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator(
                org.springframework.security.oauth2.jwt.JwtValidators.createDefaultWithIssuer(ISSUER),
                audience,
            ),
        )
        return decoder
    }
}

class LocalTokenIssuer(
    private val encoder: JwtEncoder,
    private val clock: Clock,
    private val ttl: Duration,
) : TokenIssuer {
    override fun issue(user: AuthenticatedUser): IssuedAccessToken {
        val issuedAt = clock.instant()
        val expiresAt = issuedAt.plus(ttl)
        val claims = JwtClaimsSet.builder()
            .issuer(LocalTokens.ISSUER)
            .audience(listOf(LocalTokens.AUDIENCE))
            .subject(user.id.value)
            .issuedAt(issuedAt)
            .expiresAt(expiresAt)
            .claim("email", user.email)
            .claim("name", user.displayName)
            .claim("roles", user.roles.map { it.name }.sorted())
            .build()
        val token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).tokenValue
        return IssuedAccessToken(token, expiresAt, Duration.between(issuedAt, expiresAt).seconds)
    }
}

class JwtTokenVerifier(private val decoder: JwtDecoder) : TokenVerifier {
    override fun verify(token: String): AuthenticatedUser = decoder.decode(token).toAuthenticatedUser()
}

internal fun Jwt.toAuthenticatedUser(): AuthenticatedUser {
    val roles = getClaimAsStringList("roles").orEmpty().mapNotNull { claim ->
        Role.entries.firstOrNull { it.name == claim }
    }.toSet()
    require(roles.isNotEmpty()) { "Token does not include an application role" }
    val id = subject ?: throw IllegalArgumentException("Token subject is missing")
    return AuthenticatedUser(
        id = UserId(id),
        email = getClaimAsString("email") ?: id,
        displayName = getClaimAsString("name") ?: id,
        roles = roles,
    )
}
