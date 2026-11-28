package com.ctosfit.config

import java.sql.Driver
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.boot.SpringApplication
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor
import org.springframework.core.env.MapPropertySource
import org.springframework.core.env.StandardEnvironment

class PostgresJdbcUrlsTest {
    private val password = "secret%40word"

    @Test
    fun renderConnectionStringBecomesHostUrlAndSeparateCredentials() {
        val normalized = PostgresJdbcUrls.normalize(
            "postgresql://ctosfit_db_dev_jwm1_user:$password@dpg-example-a.frankfurt-postgres.render.com/ctosfit_db_dev_jwm1",
        )

        assertThat(normalized).isNotNull
        assertThat(normalized!!.jdbcUrl)
            .isEqualTo("jdbc:postgresql://dpg-example-a.frankfurt-postgres.render.com:5432/ctosfit_db_dev_jwm1")
        assertThat(normalized.username).isEqualTo("ctosfit_db_dev_jwm1_user")
        assertThat(normalized.password).isEqualTo("secret@word")
        assertThat(normalized.jdbcUrl).doesNotContain("secret").doesNotContain("ctosfit_db_dev_jwm1_user")
        assertThat(postgresDriver().acceptsURL(normalized.jdbcUrl)).isTrue()
    }

    @Test
    fun jdbcPrefixedConnectionStringDropsEmbeddedCredentials() {
        val normalized = PostgresJdbcUrls.normalize(
            "jdbc:postgresql://app-user:p%3Aass@db.internal:5433/ctosfit?sslmode=require",
        )

        assertThat(normalized!!.jdbcUrl).isEqualTo("jdbc:postgresql://db.internal:5433/ctosfit?sslmode=require")
        assertThat(normalized.username).isEqualTo("app-user")
        assertThat(normalized.password).isEqualTo("p:ass")
        assertThat(postgresDriver().acceptsURL(normalized.jdbcUrl)).isTrue()
        assertThat(
            postgresDriver().acceptsURL(
                "jdbc:postgresql://ctosfit_db_dev_jwm1_user:secret@dpg-example-a/ctosfit_db_dev_jwm1",
            ),
        ).isFalse()
    }

    @Test
    fun postgresSchemeAndIpv6HostAreAccepted() {
        val normalized = PostgresJdbcUrls.normalize("postgres://user:pass@[::1]/ctosfit")

        assertThat(normalized!!.jdbcUrl).isEqualTo("jdbc:postgresql://[::1]:5432/ctosfit")
        assertThat(normalized.username).isEqualTo("user")
        assertThat(normalized.password).isEqualTo("pass")
    }

    @Test
    fun hostUrlWithoutCredentialsKeepsUsernameUnset() {
        val normalized = PostgresJdbcUrls.normalize("jdbc:postgresql://localhost:5432/ctosfit")

        assertThat(normalized!!.jdbcUrl).isEqualTo("jdbc:postgresql://localhost:5432/ctosfit")
        assertThat(normalized.username).isNull()
        assertThat(normalized.password).isNull()
    }

    @Test
    fun nonPostgresUrlIsLeftAlone() {
        assertThat(PostgresJdbcUrls.normalize("jdbc:h2:mem:ctosfit;DB_CLOSE_DELAY=-1")).isNull()
    }

    @Test
    fun malformedPostgresUrlFailsWithoutEchoingTheValue() {
        assertThatThrownBy { PostgresJdbcUrls.normalize("postgresql://user:$password@") }
            .isInstanceOf(IllegalArgumentException::class.java)
            .hasMessageNotContaining(password)
            .hasMessageNotContaining("user")
    }

    @Test
    fun postProcessorSetsDatasourcePropertiesFromTheConnectionString() {
        val environment = StandardEnvironment()
        environment.propertySources.addFirst(
            MapPropertySource(
                "test",
                mapOf(
                    "spring.datasource.url" to
                        "postgresql://db-user:$password@localhost/ctosfit",
                ),
            ),
        )

        PostgresDataSourceEnvironmentPostProcessor().postProcessEnvironment(environment, SpringApplication())

        assertThat(environment.getProperty("spring.datasource.url"))
            .isEqualTo("jdbc:postgresql://localhost:5432/ctosfit")
        assertThat(environment.getProperty("spring.datasource.username")).isEqualTo("db-user")
        assertThat(environment.getProperty("spring.datasource.password")).isEqualTo("secret@word")
    }

    @Test
    fun explicitUsernameAndPasswordOverrideTheConnectionString() {
        val environment = StandardEnvironment()
        environment.propertySources.addFirst(
            MapPropertySource(
                "test",
                mapOf(
                    "spring.datasource.url" to "postgresql://url-user:url-secret@localhost:5432/ctosfit",
                    "CTOSFIT_DATABASE_USERNAME" to "env-user",
                    "CTOSFIT_DATABASE_PASSWORD" to "env-secret",
                    "spring.datasource.username" to "env-user",
                    "spring.datasource.password" to "env-secret",
                ),
            ),
        )

        PostgresDataSourceEnvironmentPostProcessor().postProcessEnvironment(environment, SpringApplication())

        assertThat(environment.getProperty("spring.datasource.url"))
            .isEqualTo("jdbc:postgresql://localhost:5432/ctosfit")
        assertThat(environment.getProperty("spring.datasource.username")).isEqualTo("env-user")
        assertThat(environment.getProperty("spring.datasource.password")).isEqualTo("env-secret")
    }

    @Test
    fun localJdbcUrlDoesNotReplaceConfiguredCredentials() {
        val environment = StandardEnvironment()
        environment.propertySources.addFirst(
            MapPropertySource(
                "test",
                mapOf(
                    "spring.datasource.url" to "jdbc:postgresql://localhost:5432/ctosfit",
                    "spring.datasource.username" to "ctosfit",
                    "spring.datasource.password" to "ctosfit",
                ),
            ),
        )

        PostgresDataSourceEnvironmentPostProcessor().postProcessEnvironment(environment, SpringApplication())

        assertThat(environment.getProperty("spring.datasource.url"))
            .isEqualTo("jdbc:postgresql://localhost:5432/ctosfit")
        assertThat(environment.getProperty("spring.datasource.username")).isEqualTo("ctosfit")
        assertThat(environment.getProperty("spring.datasource.password")).isEqualTo("ctosfit")
    }

    @Test
    fun applicationYamlConnectionStringIsRewrittenAfterConfigDataLoads() {
        val environment = StandardEnvironment()
        environment.propertySources.addFirst(
            MapPropertySource(
                "test",
                mapOf(
                    "CTOSFIT_DATABASE_URL" to "postgresql://app-user:p%40ss%2Fw%3Ard@dpg.example/ctosfitdb",
                ),
            ),
        )

        ConfigDataEnvironmentPostProcessor.applyTo(environment)
        PostgresDataSourceEnvironmentPostProcessor().postProcessEnvironment(environment, SpringApplication())

        assertThat(environment.getProperty("spring.datasource.url"))
            .isEqualTo("jdbc:postgresql://dpg.example:5432/ctosfitdb")
        assertThat(environment.getProperty("spring.datasource.username")).isEqualTo("app-user")
        assertThat(environment.getProperty("spring.datasource.password")).isEqualTo("p@ss/w:rd")
        assertThat(environment.getProperty("spring.datasource.url")).doesNotContain("p%40ss")
    }

    @Test
    fun explicitJdbcUrlWinsOverAConnectionStringLeftInTheEnvironment() {
        val environment = StandardEnvironment()
        environment.propertySources.addFirst(
            MapPropertySource(
                "test",
                mapOf(
                    "CTOSFIT_DATABASE_URL" to "postgresql://url-user:url-secret@example:5432/other",
                    "spring.datasource.url" to "jdbc:postgresql://localhost:5432/ctosfit",
                    "spring.datasource.username" to "ctosfit",
                    "spring.datasource.password" to "ctosfit",
                ),
            ),
        )

        PostgresDataSourceEnvironmentPostProcessor().postProcessEnvironment(environment, SpringApplication())

        assertThat(environment.getProperty("spring.datasource.url"))
            .isEqualTo("jdbc:postgresql://localhost:5432/ctosfit")
        assertThat(environment.getProperty("spring.datasource.username")).isEqualTo("ctosfit")
        assertThat(environment.getProperty("spring.datasource.password")).isEqualTo("ctosfit")
    }

    @Test
    fun processorIsRegisteredForStartup() {
        val factories = javaClass.classLoader
            .getResources("META-INF/spring.factories")
            .asSequence()
            .flatMap { it.readText().lineSequence() }
            .joinToString("\n")

        assertThat(factories).contains(PostgresDataSourceEnvironmentPostProcessor::class.java.name)
    }

    private fun postgresDriver(): Driver =
        Class.forName("org.postgresql.Driver").getDeclaredConstructor().newInstance() as Driver
}
