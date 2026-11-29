package com.ctosfit.security

import com.ctosfit.identity.application.port.out.AccountInviteRepository
import com.ctosfit.identity.domain.AccountInvite
import com.ctosfit.identity.domain.Role
import com.ctosfit.identity.domain.UserAccount
import com.ctosfit.identity.domain.UserId
import java.sql.ResultSet
import java.sql.SQLException
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

class JdbcAccountInviteRepository(
    private val dataSource: DataSource,
) : AccountInviteRepository {
    override fun insert(invite: AccountInvite) {
        dataSource.connection.use { connection ->
            connection.prepareStatement(
                """
                INSERT INTO invites (id, email, role, token_hash, invited_by, expires_at, accepted_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, UUID.fromString(invite.id))
                statement.setString(2, invite.email)
                statement.setString(3, invite.role.name)
                statement.setString(4, invite.tokenHash)
                statement.setString(5, invite.invitedBy.value)
                statement.setTimestamp(6, Timestamp.from(invite.expiresAt))
                statement.setTimestamp(7, invite.acceptedAt?.let(Timestamp::from))
                statement.setTimestamp(8, Timestamp.from(invite.createdAt))
                statement.executeUpdate()
            }
        }
    }

    override fun findByTokenHash(tokenHash: String): AccountInvite? = dataSource.connection.use { connection ->
        connection.prepareStatement("$SELECT WHERE token_hash = ?").use { statement ->
            statement.setString(1, tokenHash)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toInvite() else null }
        }
    }

    override fun hasPendingEmail(email: String, now: Instant): Boolean = dataSource.connection.use { connection ->
        connection.prepareStatement("SELECT 1 FROM invites WHERE email = ? AND accepted_at IS NULL AND expires_at > ?").use { statement ->
            statement.setString(1, email)
            statement.setTimestamp(2, Timestamp.from(now))
            statement.executeQuery().use { rows -> rows.next() }
        }
    }

    override fun findPending(now: Instant): List<AccountInvite> = dataSource.connection.use { connection ->
        connection.prepareStatement("$SELECT WHERE accepted_at IS NULL AND expires_at > ? ORDER BY created_at DESC").use { statement ->
            statement.setTimestamp(1, Timestamp.from(now))
            statement.executeQuery().use { rows ->
                val found = mutableListOf<AccountInvite>()
                while (rows.next()) found += rows.toInvite()
                found
            }
        }
    }

    override fun deletePending(id: String): Boolean = dataSource.connection.use { connection ->
        val inviteId = id.toUuidOrNull() ?: return false
        connection.prepareStatement("DELETE FROM invites WHERE id = ? AND accepted_at IS NULL").use { statement ->
            statement.setObject(1, inviteId)
            statement.executeUpdate() == 1
        }
    }

    override fun accept(inviteId: String, account: UserAccount, acceptedAt: Instant): Boolean = dataSource.connection.use { connection ->
        val id = inviteId.toUuidOrNull() ?: return false
        val previous = connection.autoCommit
        connection.autoCommit = false
        try {
            connection.prepareStatement(
                "INSERT INTO users (id, email, display_name, password_hash, roles, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            ).use { statement ->
                bind(statement, account)
                statement.executeUpdate()
            }
            val accepted = connection.prepareStatement(
                "UPDATE invites SET accepted_at = ? WHERE id = ? AND accepted_at IS NULL AND expires_at > ?",
            ).use { statement ->
                statement.setTimestamp(1, Timestamp.from(acceptedAt))
                statement.setObject(2, id)
                statement.setTimestamp(3, Timestamp.from(acceptedAt))
                statement.executeUpdate() == 1
            }
            if (!accepted) {
                connection.rollback()
                false
            } else {
                connection.commit()
                true
            }
        } catch (ex: SQLException) {
            connection.rollback()
            if (ex.sqlState == UNIQUE_VIOLATION) false else throw ex
        } finally {
            connection.autoCommit = previous
        }
    }

    private fun ResultSet.toInvite() = AccountInvite(
        id = getObject("id", UUID::class.java).toString(),
        email = getString("email"),
        role = Role.valueOf(getString("role")),
        tokenHash = getString("token_hash"),
        invitedBy = UserId(getString("invited_by")),
        expiresAt = getTimestamp("expires_at").toInstant(),
        acceptedAt = getTimestamp("accepted_at")?.toInstant(),
        createdAt = getTimestamp("created_at").toInstant(),
    )

    private companion object {
        const val SELECT = "SELECT id, email, role, token_hash, invited_by, expires_at, accepted_at, created_at FROM invites"
        const val UNIQUE_VIOLATION = "23505"
    }
}

private fun String.toUuidOrNull(): UUID? = try {
    UUID.fromString(this)
} catch (_: IllegalArgumentException) {
    null
}
