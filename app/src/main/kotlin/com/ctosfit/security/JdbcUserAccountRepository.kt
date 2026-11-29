package com.ctosfit.security

import com.ctosfit.identity.application.port.out.UserAccountRepository
import com.ctosfit.identity.domain.Role
import com.ctosfit.identity.domain.UserAccount
import com.ctosfit.identity.domain.UserId
import com.ctosfit.identity.domain.DuplicateAccountException
import java.sql.ResultSet
import java.sql.SQLException
import java.sql.Timestamp
import javax.sql.DataSource

class JdbcUserAccountRepository(private val dataSource: DataSource) : UserAccountRepository {
    override fun count(): Long = dataSource.connection.use { connection ->
        connection.prepareStatement("SELECT COUNT(*) FROM users").use { statement ->
            statement.executeQuery().use { rows ->
                rows.next()
                rows.getLong(1)
            }
        }
    }

    override fun findByEmail(email: String): UserAccount? = find("SELECT id, email, display_name, password_hash, roles, created_at FROM users WHERE email = ?", email)

    override fun findById(id: UserId): UserAccount? = find("SELECT id, email, display_name, password_hash, roles, created_at FROM users WHERE id = ?", id.value)

    override fun insert(account: UserAccount) {
        dataSource.connection.use { connection ->
            connection.prepareStatement(
                "INSERT INTO users (id, email, display_name, password_hash, roles, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            ).use { statement ->
                bind(statement, account)
                try {
                    statement.executeUpdate()
                } catch (ex: SQLException) {
                    if (ex.sqlState == "23505") throw DuplicateAccountException()
                    throw ex
                }
            }
        }
    }

    private fun find(sql: String, key: String): UserAccount? = dataSource.connection.use { connection ->
        connection.prepareStatement(sql).use { statement ->
            statement.setString(1, key)
            statement.executeQuery().use { rows -> if (rows.next()) rows.toAccount() else null }
        }
    }

    private fun ResultSet.toAccount() = UserAccount(
        id = UserId(getString("id")),
        email = getString("email"),
        displayName = getString("display_name"),
        passwordHash = getString("password_hash"),
        roles = getString("roles").split(',').map { Role.valueOf(it) }.toSet(),
        createdAt = getTimestamp("created_at").toInstant(),
    )
}

internal fun bind(statement: java.sql.PreparedStatement, account: UserAccount) {
    statement.setString(1, account.id.value)
    statement.setString(2, account.email)
    statement.setString(3, account.displayName)
    statement.setString(4, account.passwordHash)
    statement.setString(5, account.roles.map { it.name }.sorted().joinToString(","))
    statement.setTimestamp(6, Timestamp.from(account.createdAt))
}
