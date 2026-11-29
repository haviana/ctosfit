package com.ctosfit.security

import com.ctosfit.identity.application.port.`in`.AcceptAccountInvite
import com.ctosfit.identity.application.port.`in`.Login
import com.ctosfit.identity.application.port.`in`.ManageAccountInvites
import com.ctosfit.identity.application.port.out.AccountInviteRepository
import com.ctosfit.identity.application.port.out.AuthenticationProvider
import com.ctosfit.identity.application.port.out.CurrentUser
import com.ctosfit.identity.application.port.out.PasswordHasher
import com.ctosfit.identity.application.port.out.TokenIssuer
import com.ctosfit.identity.application.port.out.TokenVerifier
import com.ctosfit.identity.application.port.out.UserAccountRepository
import com.ctosfit.identity.application.service.AcceptAccountInviteService
import com.ctosfit.identity.application.service.BootstrapAdminService
import com.ctosfit.identity.application.service.LocalDatabaseAuthProvider
import com.ctosfit.identity.application.service.LoginService
import com.ctosfit.identity.application.service.ManageAccountInvitesService
import com.ctosfit.identity.application.service.OidcAuthenticationProvider
import com.ctosfit.identity.application.service.ThrottledAuthenticationProvider
import com.ctosfit.identity.application.service.UnavailableAccountInvites
import com.ctosfit.identity.domain.AuthenticationUnavailableException
import org.springframework.beans.factory.annotation.Value
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.security.oauth2.jwt.JwtDecoder
import org.springframework.security.oauth2.jwt.JwtEncoder
import java.time.Clock
import java.time.Duration
import javax.crypto.SecretKey
import javax.crypto.spec.SecretKeySpec
import javax.sql.DataSource

@Configuration
class AuthConfiguration {
    @Bean
    fun clock(): Clock = Clock.systemUTC()

    @Bean
    fun currentUser(): CurrentUser = CurrentUser {
        val jwt = SecurityContextHolder.getContext().authentication?.principal as? Jwt
            ?: throw AuthenticationCredentialsNotFoundException("Authentication is required")
        try {
            jwt.toAuthenticatedUser()
        } catch (_: IllegalArgumentException) {
            throw AuthenticationCredentialsNotFoundException("Authentication is required")
        }
    }

    @Bean
    fun login(authentication: AuthenticationProvider, tokens: TokenIssuer): Login = LoginService(authentication, tokens)

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "local", matchIfMissing = true)
    fun localJwtSecret(@Value("\${ctosfit.auth.jwt-secret:}") secret: String): SecretKey {
        val bytes = secret.toByteArray(Charsets.UTF_8)
        if (bytes.size < 32) {
            throw IllegalStateException("CTOSFIT_AUTH_JWT_SECRET must be at least 32 bytes when local authentication is enabled")
        }
        return SecretKeySpec(bytes, "HmacSHA256")
    }

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "local", matchIfMissing = true)
    fun jwtEncoder(secret: SecretKey): JwtEncoder = LocalTokens.encoder(secret)

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "local", matchIfMissing = true)
    fun localTokenIssuer(encoder: JwtEncoder, clock: Clock, @Value("\${ctosfit.auth.token-ttl-seconds:900}") ttlSeconds: Long): TokenIssuer =
        LocalTokenIssuer(encoder, clock, Duration.ofSeconds(ttlSeconds))

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "oidc")
    fun oidcTokenIssuer(): TokenIssuer = TokenIssuer {
        throw AuthenticationUnavailableException(
            "This deployment does not issue password-login tokens.",
        )
    }

    @Bean
    fun tokenVerifier(decoder: JwtDecoder): TokenVerifier = JwtTokenVerifier(decoder)

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "local", matchIfMissing = true)
    fun passwordHasher(): PasswordHasher = DelegatingPasswordHasher()

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "local", matchIfMissing = true)
    fun userAccountRepository(dataSource: DataSource): UserAccountRepository = JdbcUserAccountRepository(dataSource)

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "local", matchIfMissing = true)
    fun accountInviteRepository(dataSource: DataSource): AccountInviteRepository = JdbcAccountInviteRepository(dataSource)

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "local", matchIfMissing = true)
    fun localAuthenticationProvider(
        users: UserAccountRepository,
        passwords: PasswordHasher,
        clock: Clock,
    ): AuthenticationProvider = ThrottledAuthenticationProvider(LocalDatabaseAuthProvider(users, passwords), clock)

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "oidc")
    fun oidcAuthenticationProvider(): AuthenticationProvider = OidcAuthenticationProvider()

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "local", matchIfMissing = true)
    fun manageAccountInvites(
        invites: AccountInviteRepository,
        users: UserAccountRepository,
        currentUser: CurrentUser,
        @Value("\${ctosfit.web.public-url:}") publicUrl: String,
        @Value("\${ctosfit.web.allowed-origins:http://localhost:5173}") allowedOrigins: String,
        clock: Clock,
    ): ManageAccountInvites = ManageAccountInvitesService(
        invites = invites,
        users = users,
        currentUser = currentUser,
        tokens = SecureInviteTokenGenerator(),
        links = ConfiguredInviteLinkBuilder(publicUrl, allowedOrigins),
        clock = clock,
    )

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "local", matchIfMissing = true)
    fun acceptAccountInvite(
        invites: AccountInviteRepository,
        users: UserAccountRepository,
        passwords: PasswordHasher,
        tokens: TokenIssuer,
        clock: Clock,
    ): AcceptAccountInvite = AcceptAccountInviteService(invites, users, passwords, tokens, clock)

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "oidc")
    fun unavailableAccountInvites(): ManageAccountInvites = UnavailableAccountInvites()

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "oidc")
    fun unavailableAcceptInvite(): AcceptAccountInvite = UnavailableAccountInvites()

    @Bean
    @ConditionalOnProperty(name = [MODE], havingValue = "local", matchIfMissing = true)
    fun bootstrapAdmin(
        users: UserAccountRepository,
        passwords: PasswordHasher,
        clock: Clock,
        @Value("\${ctosfit.bootstrap.admin.email:}") email: String,
        @Value("\${ctosfit.bootstrap.admin.password:}") password: String,
    ): ApplicationRunner {
        val service = BootstrapAdminService(users, passwords, clock)
        return ApplicationRunner { _: ApplicationArguments -> service.ensure(email, password) }
    }

    private companion object {
        const val MODE = "ctosfit.auth.mode"
    }
}
