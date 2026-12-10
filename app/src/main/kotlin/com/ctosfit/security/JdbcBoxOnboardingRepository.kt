package com.ctosfit.security

import com.ctosfit.box.application.port.out.BoxOnboardingRepository
import com.ctosfit.box.application.port.out.BoxProfileRepository
import com.ctosfit.box.application.port.out.UserBoxMembershipRepository
import com.ctosfit.box.domain.AuthenticatedUserId
import com.ctosfit.box.domain.BoxId
import com.ctosfit.box.domain.BoxProfile
import com.ctosfit.box.domain.BoxRole
import com.ctosfit.box.domain.UserBoxMembership
import java.sql.Connection
import java.util.UUID
import javax.sql.DataSource

class JdbcBoxOnboardingRepository(private val dataSource: DataSource) :
    BoxOnboardingRepository, BoxProfileRepository, UserBoxMembershipRepository {
    override fun findActiveByUserId(userId: AuthenticatedUserId): List<UserBoxMembership> =
        dataSource.connection.use { connection ->
            connection.prepareStatement(
                """
                SELECT b.id, b.name, b.time_zone, m.role
                FROM box_memberships m
                JOIN boxes b ON b.id = m.box_id
                WHERE m.user_id = ? AND m.status = 'ACTIVE'
                ORDER BY b.created_at ASC, b.id ASC
                """.trimIndent(),
            ).use { statement ->
                statement.setString(1, userId.value)
                statement.executeQuery().use { rows ->
                    buildList {
                        while (rows.next()) {
                            add(
                                UserBoxMembership(
                                    BoxProfile(
                                        BoxId(rows.getObject("id", UUID::class.java).toString()),
                                        rows.getString("name"),
                                        rows.getString("time_zone"),
                                    ),
                                    BoxRole.valueOf(rows.getString("role")),
                                ),
                            )
                        }
                    }
                }
            }
        }
    override fun findById(boxId: BoxId): BoxProfile? =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT id, name, time_zone FROM boxes WHERE id = ?").use { statement ->
                statement.setObject(1, UUID.fromString(boxId.value))
                statement.executeQuery().use { rows ->
                    if (!rows.next()) {
                        null
                    } else {
                        BoxProfile(
                            BoxId(rows.getObject("id", UUID::class.java).toString()),
                            rows.getString("name"),
                            rows.getString("time_zone"),
                        )
                    }
                }
            }
        }

    override fun createWithOwner(box: BoxProfile, ownerId: AuthenticatedUserId): BoxProfile =
        dataSource.connection.use { connection ->
            val oldAutoCommit = connection.autoCommit
            connection.autoCommit = false
            try {
                connection.prepareStatement("INSERT INTO boxes (id, name, time_zone) VALUES (?, ?, ?)").use { statement ->
                    statement.setObject(1, UUID.fromString(box.id.value))
                    statement.setString(2, box.name)
                    statement.setString(3, box.timeZone)
                    statement.executeUpdate()
                }
                connection.prepareStatement(
                    "INSERT INTO box_memberships (id, user_id, box_id, role, status) VALUES (?, ?, ?, 'BOX_OWNER', 'ACTIVE')",
                ).use { statement ->
                    statement.setObject(1, UUID.randomUUID())
                    statement.setString(2, ownerId.value)
                    statement.setObject(3, UUID.fromString(box.id.value))
                    statement.executeUpdate()
                }
                connection.commit()
                box
            } catch (error: Throwable) {
                connection.rollback()
                throw error
            } finally {
                connection.autoCommit = oldAutoCommit
            }
        }
}
