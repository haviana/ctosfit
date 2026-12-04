package com.ctosfit.openapi

import io.swagger.v3.oas.models.Components
import io.swagger.v3.oas.models.OpenAPI
import io.swagger.v3.oas.models.info.Info
import io.swagger.v3.oas.models.security.SecurityRequirement
import io.swagger.v3.oas.models.security.SecurityScheme
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

/**
 * Paths Spring Security may expose for the generated OpenAPI document and Swagger UI.
 * They are permitted only when `ctosfit.openapi.enabled` is true.
 */
object OpenApiPaths {
    val MATCHERS: Array<String> = arrayOf(
        "/v3/api-docs",
        "/v3/api-docs.yaml",
        "/v3/api-docs/**",
        "/swagger-ui.html",
        "/swagger-ui/**",
    )
}

@Configuration
@ConditionalOnProperty(name = ["ctosfit.openapi.enabled"], havingValue = "true")
class OpenApiConfiguration {
    @Bean
    fun ctosfitOpenApi(): OpenAPI =
        OpenAPI()
            .info(
                Info()
                    .title("Ctosfit API")
                    .version("0.1.0")
                    .description(
                        "REST API for box-scoped exercises, workout programming, publication, and athlete results. " +
                            "Send a bearer JWT. Local mode issues an HS256 token with audience ctosfit-api. " +
                            "OIDC mode expects a token from the configured issuer and audience. " +
                            "Role claims must be BOX_OWNER, COACH, or ATHLETE. " +
                            "Tenant scope comes from the authenticated membership.",
                    ),
            )
            .components(
                Components().addSecuritySchemes(
                    BEARER_SCHEME,
                    SecurityScheme()
                        .type(SecurityScheme.Type.HTTP)
                        .scheme("bearer")
                        .bearerFormat("JWT")
                        .description("Authorization: Bearer <access-token>"),
                ),
            )
            .addSecurityItem(SecurityRequirement().addList(BEARER_SCHEME))

    private companion object {
        const val BEARER_SCHEME = "bearerAuth"
    }
}
