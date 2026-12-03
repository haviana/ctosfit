package db.migration

import com.ctosfit.identity.application.service.AcceptAccountInviteService
import com.ctosfit.identity.domain.EmailAddress
import com.ctosfit.security.DelegatingPasswordHasher
import org.flywaydb.core.api.migration.BaseJavaMigration
import org.flywaydb.core.api.migration.Context
import java.sql.Connection
import java.util.UUID

/** Seeds the first local account when bootstrap credentials are present during Flyway migration. */
class V7__bootstrap_box_owner internal constructor(
    private val environment: (String) -> String?,
) : BaseJavaMigration() {
    constructor() : this(System::getenv)

    override fun getChecksum(): Int = 1

    override fun migrate(context: Context) {
        val authMode = context.configuration.placeholders["ctosfit_auth_mode"].orEmpty().trim().lowercase()
        if (authMode.isNotEmpty() && authMode != "local") return

        seed(
            context.connection,
            environment("CTOSFIT_BOOTSTRAP_ADMIN_EMAIL").orEmpty(),
            environment("CTOSFIT_BOOTSTRAP_ADMIN_PASSWORD").orEmpty(),
        )
    }

    internal fun seed(connection: Connection, email: String, password: String) {
        val trimmedEmail = email.trim()
        if (trimmedEmail.isEmpty() && password.isEmpty()) return
        require(trimmedEmail.isNotEmpty() && password.isNotEmpty()) {
            "Set both CTOSFIT_BOOTSTRAP_ADMIN_EMAIL and CTOSFIT_BOOTSTRAP_ADMIN_PASSWORD, or neither."
        }

        connection.createStatement().use { it.execute("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE") }
        connection.createStatement().use { statement ->
            statement.executeQuery("SELECT EXISTS (SELECT 1 FROM users)").use { rows ->
                rows.next()
                if (rows.getBoolean(1)) return
            }
        }

        require(password.length >= AcceptAccountInviteService.MIN_PASSWORD_LENGTH) {
            "CTOSFIT_BOOTSTRAP_ADMIN_PASSWORD must be at least ${AcceptAccountInviteService.MIN_PASSWORD_LENGTH} characters."
        }
        val address = EmailAddress.parse(trimmedEmail)
        val passwordHash = DelegatingPasswordHasher().hash(password)
        connection.prepareStatement(
            "INSERT INTO users (id, email, display_name, password_hash, roles) VALUES (?, ?, ?, ?, ?)",
        ).use { statement ->
            statement.setString(1, UUID.randomUUID().toString())
            statement.setString(2, address.value)
            statement.setString(3, "Administrator")
            statement.setString(4, passwordHash)
            statement.setString(5, "BOX_OWNER")
            statement.executeUpdate()
        }
    }
}
