package com.ctosfit.security

import com.ctosfit.identity.application.service.AcceptAccountInviteService
import com.jayway.jsonpath.JsonPath
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.test.web.servlet.setup.DefaultMockMvcBuilder
import org.springframework.test.web.servlet.setup.MockMvcBuilders
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity
import org.springframework.web.context.WebApplicationContext
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import kotlin.test.assertEquals
import kotlin.test.assertFalse

@Testcontainers(disabledWithoutDocker = false)
@SpringBootTest
class LocalAuthIntegrationTest @Autowired constructor(
    context: WebApplicationContext,
    private val jdbc: JdbcTemplate,
) {
    private val mockMvc: MockMvc =
        MockMvcBuilders.webAppContextSetup(context).apply<DefaultMockMvcBuilder>(springSecurity()).build()

    @Test
    fun `login me and protected routes`() {
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email = ?", Int::class.java, "admin@box.test"))
        val rejected = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("""{"email":"admin@box.test","password":"wrong-password"}"""))
            .andExpect(status().isUnauthorized)
            .andReturn().response.contentAsString
        assertFalse(rejected.contains("wrong-password"))
        assertFalse(rejected.contains("password_hash"))

        val token = login("admin@box.test", "bootstrap-password")
        mockMvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized)
        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer $token"))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.email").value("admin@box.test"))
            .andExpect(jsonPath("$.roles[0]").value("BOX_OWNER"))
        mockMvc.perform(get("/api/coaches/exercises")).andExpect(status().isUnauthorized)
        mockMvc.perform(get("/api/coaches/exercises").header("Authorization", "Bearer $token"))
            .andExpect(status().isBadRequest)
    }

    @Test
    fun `invites are permissioned single use and expiring`() {
        val owner = login("admin@box.test", "bootstrap-password")
        val created = json(mockMvc.perform(post("/api/invites").header("Authorization", "Bearer $owner").contentType(MediaType.APPLICATION_JSON).content("""{"email":"ada@box.test","role":"ATHLETE"}"""))
            .andExpect(status().isCreated).andReturn().response.contentAsString)
        val raw = created["inviteLink"].text().substringAfterLast('/')
        val inviteId = created["id"].text()
        mockMvc.perform(get("/api/invites/$raw"))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.email").value("ada@box.test"))
            .andExpect(jsonPath("$.role").value("ATHLETE"))

        val athlete = json(mockMvc.perform(post("/api/auth/accept-invite").contentType(MediaType.APPLICATION_JSON).content("""{"token":"$raw","name":"Ada Athlete","password":"athlete-password"}"""))
            .andExpect(status().isOk).andReturn().response.contentAsString)["accessToken"].text()
        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer $athlete"))
            .andExpect(jsonPath("$.roles[0]").value("ATHLETE"))
        mockMvc.perform(post("/api/auth/accept-invite").contentType(MediaType.APPLICATION_JSON).content("""{"token":"$raw","name":"Ada Athlete","password":"athlete-password"}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(get("/api/coaches/exercises").header("Authorization", "Bearer $athlete"))
            .andExpect(status().isForbidden)
        mockMvc.perform(post("/api/invites").header("Authorization", "Bearer $athlete").contentType(MediaType.APPLICATION_JSON).content("""{"email":"other@box.test","role":"ATHLETE"}"""))
            .andExpect(status().isForbidden)

        val coachInvite = json(mockMvc.perform(post("/api/invites").header("Authorization", "Bearer $owner").contentType(MediaType.APPLICATION_JSON).content("""{"email":"coach@box.test","role":"COACH"}"""))
            .andExpect(status().isCreated).andReturn().response.contentAsString)
        val coachToken = json(mockMvc.perform(post("/api/auth/accept-invite").contentType(MediaType.APPLICATION_JSON).content("""{"token":"${coachInvite["inviteLink"].text().substringAfterLast('/')}","name":"Coach Kim","password":"coach-password-1"}"""))
            .andExpect(status().isOk).andReturn().response.contentAsString)["accessToken"].text()
        mockMvc.perform(post("/api/invites").header("Authorization", "Bearer $coachToken").contentType(MediaType.APPLICATION_JSON).content("""{"email":"boss@box.test","role":"BOX_OWNER"}"""))
            .andExpect(status().isForbidden)
        val pending = json(mockMvc.perform(post("/api/invites").header("Authorization", "Bearer $coachToken").contentType(MediaType.APPLICATION_JSON).content("""{"email":"member@box.test","role":"ATHLETE"}"""))
            .andExpect(status().isCreated).andReturn().response.contentAsString)
        mockMvc.perform(delete("/api/invites/${pending["id"].text()}").header("Authorization", "Bearer $coachToken"))
            .andExpect(status().isNoContent)
        mockMvc.perform(get("/api/invites/${pending["inviteLink"].text().substringAfterLast('/')}"))
            .andExpect(status().isBadRequest)

        val expired = "expired-token-value"
        jdbc.update(
            "INSERT INTO invites (id, email, role, token_hash, invited_by, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            UUID.randomUUID(),
            "old@box.test",
            "ATHLETE",
            AcceptAccountInviteService.hash(expired),
            jdbc.queryForObject("SELECT id FROM users WHERE email = ?", String::class.java, "admin@box.test"),
            Timestamp.from(Instant.now().minusSeconds(60)),
            Timestamp.from(Instant.now().minusSeconds(120)),
        )
        mockMvc.perform(get("/api/invites/$expired")).andExpect(status().isBadRequest)
        mockMvc.perform(get("/api/invites").header("Authorization", "Bearer $owner"))
            .andExpect(status().isOk)
        val storedHash = jdbc.queryForObject("SELECT token_hash FROM invites WHERE id = ?", String::class.java, UUID.fromString(inviteId))
        assertFalse(storedHash == raw)
        assertEquals(64, storedHash?.length)
    }

    private fun login(email: String, password: String): String =
        json(mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("""{"email":"$email","password":"$password"}"""))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.tokenType").value("Bearer"))
            .andReturn().response.contentAsString)["accessToken"].text()

    private fun json(body: String): Map<String, Any?> = JsonPath.read(body, "$")

    private fun Any?.text() = this as String

    companion object {
        @Container
        @JvmStatic
        val postgres = PostgreSQLContainer<Nothing>("postgres:17")

        @DynamicPropertySource
        @JvmStatic
        fun databaseProperties(registry: DynamicPropertyRegistry) {
            registry.add("spring.datasource.url", postgres::getJdbcUrl)
            registry.add("spring.datasource.username", postgres::getUsername)
            registry.add("spring.datasource.password", postgres::getPassword)
            registry.add("ctosfit.bootstrap.admin.email") { "admin@box.test" }
            registry.add("ctosfit.bootstrap.admin.password") { "bootstrap-password" }
            registry.add("ctosfit.web.public-url") { "http://localhost:5173" }
        }
    }
}
