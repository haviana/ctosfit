package com.ctosfit.security

import com.ctosfit.programming.application.port.out.BoxMemberView
import com.ctosfit.programming.application.port.out.BoxRoster
import com.ctosfit.programming.domain.BoxId
import java.util.UUID
import javax.sql.DataSource

/** Joins memberships to local accounts. Memberships created before an account exist still appear by user id. */
class JdbcBoxRoster(
    private val dataSource: DataSource,
) : BoxRoster {
    override fun members(boxId: BoxId): List<BoxMemberView> =
        dataSource.connection.use { connection ->
            connection.prepareStatement(
                """
                SELECT m.user_id, m.role, u.email, u.display_name
                FROM box_memberships m
                LEFT JOIN users u ON u.id = m.user_id
                WHERE m.box_id = ? AND m.status = 'ACTIVE'
                ORDER BY m.role, u.display_name NULLS LAST, m.user_id
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, UUID.fromString(boxId.value))
                statement.executeQuery().use { rows ->
                    buildList {
                        while (rows.next()) {
                            add(
                                BoxMemberView(
                                    userId = rows.getString("user_id"),
                                    email = rows.getString("email"),
                                    displayName = rows.getString("display_name"),
                                    role = rows.getString("role"),
                                ),
                            )
                        }
                    }
                }
            }
        }
}
