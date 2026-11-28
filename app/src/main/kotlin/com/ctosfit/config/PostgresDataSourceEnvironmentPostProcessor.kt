package com.ctosfit.config

import org.springframework.boot.EnvironmentPostProcessor
import org.springframework.boot.SpringApplication
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor
import org.springframework.core.Ordered
import org.springframework.core.env.ConfigurableEnvironment
import org.springframework.core.env.MapPropertySource

/**
 * Rewrites a Render Postgres connection string before the datasource and Flyway
 * are created. Username and password already set in the environment are kept.
 */
class PostgresDataSourceEnvironmentPostProcessor : EnvironmentPostProcessor, Ordered {
    override fun getOrder(): Int = ConfigDataEnvironmentPostProcessor.ORDER + 1

    override fun postProcessEnvironment(environment: ConfigurableEnvironment, application: SpringApplication) {
        val rawUrl = environment.getProperty("spring.datasource.url")?.takeIf { it.isNotBlank() } ?: return
        val normalized = try {
            PostgresJdbcUrls.normalize(rawUrl) ?: return
        } catch (_: IllegalArgumentException) {
            throw IllegalStateException(INVALID_URL)
        }
        val properties = linkedMapOf<String, Any>(
            "spring.datasource.url" to normalized.jdbcUrl,
        )
        if (normalized.username != null && environment.getProperty(DATABASE_USERNAME).isNullOrBlank()) {
            properties["spring.datasource.username"] = normalized.username
        }
        if (normalized.password != null && environment.getProperty(DATABASE_PASSWORD).isNullOrBlank()) {
            properties["spring.datasource.password"] = normalized.password
        }
        environment.propertySources.addFirst(MapPropertySource(PROPERTY_SOURCE, properties))
    }

    private companion object {
        const val DATABASE_USERNAME = "CTOSFIT_DATABASE_USERNAME"
        const val DATABASE_PASSWORD = "CTOSFIT_DATABASE_PASSWORD"
        const val PROPERTY_SOURCE = "ctosfitPostgresDataSource"
        const val INVALID_URL =
            "CTOSFIT_DATABASE_URL is not a usable PostgreSQL connection string. " +
                "Use postgresql://host:port/database, with the user and password either in that string " +
                "or in CTOSFIT_DATABASE_USERNAME and CTOSFIT_DATABASE_PASSWORD."
    }
}
