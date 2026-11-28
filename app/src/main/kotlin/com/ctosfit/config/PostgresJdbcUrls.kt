package com.ctosfit.config

import java.net.URLDecoder
import java.nio.charset.StandardCharsets

/**
 * Render connection strings look like `postgresql://user:password@host:port/database`.
 * Prefixing `jdbc:` leaves the user and password in the URL, which the PostgreSQL JDBC
 * driver rejects. This splits that string into a host URL and separate credentials.
 */
internal object PostgresJdbcUrls {
    fun normalize(raw: String): NormalizedPostgresUrl? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            return null
        }
        val withoutJdbc = if (trimmed.startsWith("jdbc:")) trimmed.removePrefix("jdbc:") else trimmed
        val remainder = when {
            withoutJdbc.startsWith("postgresql://") -> withoutJdbc.removePrefix("postgresql://")
            withoutJdbc.startsWith("postgres://") -> withoutJdbc.removePrefix("postgres://")
            else -> return null
        }
        val at = remainder.lastIndexOf('@')
        val userInfo = if (at >= 0) remainder.substring(0, at) else null
        val hostAndPath = if (at >= 0) remainder.substring(at + 1) else remainder
        val slash = hostAndPath.indexOf('/')
        if (hostAndPath.isEmpty() || slash <= 0) {
            invalid()
        }
        val hostPort = hostAndPath.substring(0, slash)
        val pathAndQuery = hostAndPath.substring(slash + 1)
        val queryStart = pathAndQuery.indexOf('?')
        val database = if (queryStart >= 0) pathAndQuery.substring(0, queryStart) else pathAndQuery
        val query = if (queryStart >= 0) pathAndQuery.substring(queryStart) else ""
        if (database.isEmpty() || database.contains('/')) {
            invalid()
        }
        val (host, port) = splitHostPort(hostPort)
        val (username, password) = splitUserInfo(userInfo)
        return NormalizedPostgresUrl(
            jdbcUrl = "jdbc:postgresql://$host:$port/$database$query",
            username = username,
            password = password,
        )
    }

    private fun splitHostPort(hostPort: String): Pair<String, Int> {
        if (hostPort.startsWith("[")) {
            val end = hostPort.indexOf(']')
            if (end <= 1) {
                invalid()
            }
            val host = hostPort.substring(0, end + 1)
            val portPart = hostPort.substring(end + 1)
            val port = when {
                portPart.isEmpty() -> DEFAULT_PORT
                portPart.startsWith(":") -> parsePort(portPart.substring(1))
                else -> invalid()
            }
            return host to port
        }
        val colon = hostPort.lastIndexOf(':')
        if (colon > 0 && hostPort.substring(colon + 1).all { it.isDigit() }) {
            return hostPort.substring(0, colon) to parsePort(hostPort.substring(colon + 1))
        }
        if (hostPort.isEmpty() || hostPort.contains(':')) {
            invalid()
        }
        return hostPort to DEFAULT_PORT
    }

    private fun parsePort(value: String): Int {
        val port = value.toIntOrNull()
        if (port == null || port !in 1..65535) {
            invalid()
        }
        return port
    }

    private fun splitUserInfo(userInfo: String?): Pair<String?, String?> {
        if (userInfo == null) {
            return null to null
        }
        val colon = userInfo.indexOf(':')
        if (colon < 0) {
            return decode(userInfo) to null
        }
        return decode(userInfo.substring(0, colon)) to decode(userInfo.substring(colon + 1))
    }

    private fun decode(value: String): String {
        return try {
            URLDecoder.decode(value.replace("+", "%2B"), StandardCharsets.UTF_8)
        } catch (ex: IllegalArgumentException) {
            invalid()
        }
    }

    private fun invalid(): Nothing {
        throw IllegalArgumentException(
            "PostgreSQL connection string must include a host and database name.",
        )
    }

    private const val DEFAULT_PORT = 5432
}

internal data class NormalizedPostgresUrl(
    val jdbcUrl: String,
    val username: String?,
    val password: String?,
)
