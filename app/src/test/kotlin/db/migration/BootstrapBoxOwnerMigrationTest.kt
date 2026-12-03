package db.migration

import com.ctosfit.security.DelegatingPasswordHasher
import org.flywaydb.core.Flyway
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.TestInstance
import org.junit.jupiter.api.io.TempDir
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.sql.DriverManager
import java.nio.file.Files
import java.nio.file.Path
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

@Testcontainers(disabledWithoutDocker = false)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class BootstrapBoxOwnerMigrationTest {
    @BeforeAll
    fun migrate() {
        val flyway = Flyway.configure()
            .dataSource(postgres.jdbcUrl, postgres.username, postgres.password)
            .locations("classpath:db/migration")
            .load()
        flyway.migrate()
        assertEquals("7", flyway.info().current()?.version?.version)
    }

    @BeforeEach
    fun resetAccounts() {
        connection().use { connection ->
            connection.createStatement().use { it.executeUpdate("DELETE FROM users") }
        }
    }

    @Test
    fun `Flyway seeds from runtime credentials only in local mode`(@TempDir migrations: Path) {
        listOf(
            "V1__box_memberships_and_exercises.sql",
            "V2__workouts_and_publications.sql",
            "V3__workout_results.sql",
            "V4__membership_invitations.sql",
            "V5__users_and_account_invites.sql",
            "V6__movement_library_layouts_and_private_training.sql",
        ).forEach { name ->
            requireNotNull(javaClass.classLoader.getResourceAsStream("db/migration/$name")).use { source ->
                Files.copy(source, migrations.resolve(name))
            }
        }

        val credentials = mapOf(
            "CTOSFIT_BOOTSTRAP_ADMIN_EMAIL" to "flyway@box.test",
            "CTOSFIT_BOOTSTRAP_ADMIN_PASSWORD" to "fixture-password-123",
        )
        fun runMigration(schema: String, authMode: String) = Flyway.configure()
            .dataSource(postgres.jdbcUrl, postgres.username, postgres.password)
            .defaultSchema(schema)
            .locations("filesystem:$migrations")
            .javaMigrations(V7__bootstrap_box_owner(credentials::get))
            .placeholders(mapOf("ctosfit_auth_mode" to authMode))
            .load()
            .migrate()

        runMigration("owner_seed_local", "local")
        runMigration("owner_seed_oidc", "oidc")

        connection().use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery("SELECT email, roles, password_hash FROM owner_seed_local.users").use { rows ->
                    assertTrue(rows.next())
                    assertEquals("flyway@box.test", rows.getString("email"))
                    assertEquals("BOX_OWNER", rows.getString("roles"))
                    assertTrue(DelegatingPasswordHasher().matches("fixture-password-123", rows.getString("password_hash")))
                    assertTrue(!rows.next())
                }
                statement.executeQuery("SELECT count(*) FROM owner_seed_oidc.users").use { rows ->
                    rows.next()
                    assertEquals(0, rows.getInt(1))
                }
                statement.executeQuery("SELECT count(*) FROM owner_seed_local.box_memberships").use { rows ->
                    rows.next()
                    assertEquals(0, rows.getInt(1))
                }
            }
        }
    }

    @Test
    fun `seeds one usable owner without box access and preserves it on retry`() {
        connection().use { connection ->
            connection.autoCommit = false
            val migration = V7__bootstrap_box_owner()
            migration.seed(connection, " Owner@Box.Test ", "fixture-password-123")
            migration.seed(connection, "other@box.test", "another-password-123")
            connection.commit()
        }

        connection().use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery("SELECT email, roles, password_hash FROM users").use { rows ->
                    assertTrue(rows.next())
                    assertEquals("owner@box.test", rows.getString("email"))
                    assertEquals("BOX_OWNER", rows.getString("roles"))
                    assertTrue(DelegatingPasswordHasher().matches("fixture-password-123", rows.getString("password_hash")))
                    assertTrue(!rows.next())
                }
                statement.executeQuery("SELECT count(*) FROM box_memberships").use { rows ->
                    rows.next()
                    assertEquals(0, rows.getInt(1))
                }
            }
        }
    }

    @Test
    fun `missing and short credentials cannot create an account`() {
        connection().use { connection ->
            connection.autoCommit = false
            val migration = V7__bootstrap_box_owner()
            migration.seed(connection, "", "")
            assertFailsWith<IllegalArgumentException> { migration.seed(connection, "owner@box.test", "") }
            assertFailsWith<IllegalArgumentException> { migration.seed(connection, "owner@box.test", "short") }
            connection.rollback()
        }
        connection().use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery("SELECT count(*) FROM users").use { rows ->
                    rows.next()
                    assertEquals(0, rows.getInt(1))
                }
            }
        }
    }

    private fun connection() = DriverManager.getConnection(postgres.jdbcUrl, postgres.username, postgres.password)

    companion object {
        @Container
        @JvmStatic
        val postgres = PostgreSQLContainer<Nothing>("postgres:17")
    }
}
