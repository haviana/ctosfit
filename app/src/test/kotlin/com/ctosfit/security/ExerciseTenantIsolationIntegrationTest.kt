package com.ctosfit.security

import com.ctosfit.identity.adapter.out.JdbcMembershipRepository
import com.ctosfit.identity.domain.BoxId
import com.ctosfit.identity.domain.MembershipStatus
import com.ctosfit.identity.domain.Role
import com.ctosfit.identity.domain.UserId
import java.util.UUID
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.test.web.servlet.setup.MockMvcBuilders
import org.springframework.test.web.servlet.setup.DefaultMockMvcBuilder
import org.springframework.web.context.WebApplicationContext
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers

@Tag("tenant-isolation")
@Testcontainers
@SpringBootTest
class ExerciseTenantIsolationIntegrationTest @Autowired constructor(
    context: WebApplicationContext,
    private val jdbcTemplate: JdbcTemplate,
    private val membershipRepository: JdbcMembershipRepository,
) {
    private val mockMvc: MockMvc = MockMvcBuilders.webAppContextSetup(context).apply<DefaultMockMvcBuilder>(springSecurity()).build()
    @BeforeEach
    fun setUp() {
        jdbcTemplate.update("TRUNCATE TABLE exercise_equipment, exercises, box_memberships, boxes CASCADE")
        jdbcTemplate.update("INSERT INTO boxes (id, name) VALUES (?, ?), (?, ?)", BOX_A, "North", BOX_B, "South")
        insertMembership(USER_A, BOX_A)
        insertMembership(USER_A, BOX_B)
        insertMembership(USER_ATHLETE, BOX_A, "ATHLETE")
        insertMembership(USER_ATHLETE, BOX_B, "ATHLETE")
    }

    @Test
    fun `authenticated user can create a box and becomes its active owner`() {
        val body = """{"name":"New box","timeZone":"Europe/Lisbon"}"""
        mockMvc.perform(
            post("/api/boxes").contentType(MediaType.APPLICATION_JSON).content(body),
        ).andExpect(status().isUnauthorized)

        val box = mockMvc.perform(
            post("/api/boxes")
                .with(jwt().jwt { it.subject("new-owner") })
                .contentType(MediaType.APPLICATION_JSON)
                .content(body),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        val boxId = extractId(box)
        assertContains(box, "\"timeZone\":\"Europe/Lisbon\"")

        val role = jdbcTemplate.queryForObject(
            "SELECT role FROM box_memberships WHERE user_id = ? AND box_id = ? AND status = 'ACTIVE'",
            String::class.java,
            "new-owner",
            UUID.fromString(boxId),
        )
        assertEquals("BOX_OWNER", role)
        fun addMember(selectedBox: String) = post("/api/box-owner/memberships")
            .with(jwt().jwt { it.subject("new-owner") })
            .header(BOX_HEADER, selectedBox)
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"userId":"invited-coach","role":"COACH"}""")

        mockMvc.perform(addMember(boxId)).andExpect(status().isCreated)
        mockMvc.perform(addMember(BOX_B.toString())).andExpect(status().isForbidden)
        mockMvc.perform(
            post("/api/box-owner/memberships")
                .with(coach(USER_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"userId":"invited-coach","role":"COACH"}"""),
        ).andExpect(status().isForbidden)
        mockMvc.perform(
            get("/api/boxes").with(jwt().jwt { it.subject("new-owner") }),
        ).andExpect(status().isForbidden)
    }

    @Test
    fun `membership add retains the active owner and allows ordinary additions`() {
        val owner = "selected-box-owner"
        insertMembership(owner, BOX_A, "BOX_OWNER")
        fun add(boxId: UUID, userId: String) = post("/api/box-owner/memberships")
            .with(jwt().jwt { it.subject(owner) }.authorities(SimpleGrantedAuthority("BOX_OWNER")))
            .header(BOX_HEADER, boxId.toString())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"userId":"$userId","role":"COACH"}""")

        mockMvc.perform(add(BOX_A, owner)).andExpect(status().isForbidden)
        mockMvc.perform(add(BOX_B, "new-coach")).andExpect(status().isForbidden)
        mockMvc.perform(add(BOX_A, "new-coach")).andExpect(status().isCreated)

        val ownerRole = jdbcTemplate.queryForObject(
            "SELECT role FROM box_memberships WHERE user_id = ? AND box_id = ? AND status = 'ACTIVE'",
            String::class.java,
            owner,
            BOX_A,
        )
        assertEquals("BOX_OWNER", ownerRole)
    }

    @Test
    fun `membership repository preserves the last owner and reactivates ordinary members`() {
        val boxId = BoxId(BOX_A.toString())
        val owner = UserId("sole-owner")
        insertMembership(owner.value, BOX_A, "BOX_OWNER")
        assertFailsWith<IllegalStateException> {
            membershipRepository.addOrReactivate(owner, boxId, Role.COACH)
        }
        val storedOwner = membershipRepository.findByUserAndBox(owner, boxId)
        assertEquals(Role.BOX_OWNER, storedOwner?.role)
        assertEquals(MembershipStatus.ACTIVE, storedOwner?.status)

        val coach = UserId(USER_A)
        membershipRepository.deactivate(coach, boxId)
        assertEquals(MembershipStatus.INACTIVE, membershipRepository.findByUserAndBox(coach, boxId)?.status)
        membershipRepository.addOrReactivate(coach, boxId, Role.COACH)
        assertEquals(MembershipStatus.ACTIVE, membershipRepository.findByUserAndBox(coach, boxId)?.status)
    }

    @Test
    fun `exercise lists and mutations remain within selected membership box`() {
        val createResponse = mockMvc.perform(
            post("/api/coaches/exercises")
                .with(coach(USER_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"name":"Back squat","category":"Strength","equipment":["Barbell"]}"""),
        )
            .andExpect(status().isCreated)
            .andReturn()
            .response
            .contentAsString
        val exerciseId = Regex(""""id":"([^"]+)"""").find(createResponse)!!.groupValues[1]

        val otherBox = mockMvc.perform(
            get("/api/coaches/exercises")
                .with(coach(USER_A))
                .header(BOX_HEADER, BOX_B.toString()),
        )
            .andExpect(status().isOk)
            .andReturn()
            .response
            .contentAsString
        assertFalse(otherBox.contains(exerciseId))

        mockMvc.perform(
            put("/api/coaches/exercises/{id}", exerciseId)
                .with(coach(USER_A))
                .header(BOX_HEADER, BOX_B.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"name":"Changed","category":"Strength"}"""),
        ).andExpect(status().isNotFound)

        mockMvc.perform(
            get("/api/coaches/exercises")
                .with(coach("user-without-membership"))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isForbidden)

        val storedName = jdbcTemplate.queryForObject(
            "SELECT name FROM exercises WHERE id = ? AND box_id = ?",
            String::class.java,
            UUID.fromString(exerciseId),
            BOX_A,
        )
        assertEquals("Back squat", storedName)
    }

    @Test
    fun `coach publication is visible to box athletes and results remain linked to that version`() {
        val exerciseResponse = mockMvc.perform(
            post("/api/coaches/exercises")
                .with(coach(USER_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"name":"Thruster","category":"Weightlifting","equipment":["Barbell"]}"""),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        val exerciseId = extractId(exerciseResponse)

        val draftResponse = mockMvc.perform(
            post("/api/coaches/workouts")
                .with(coach(USER_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """{"title":"Fran","blocks":[{"title":"Metcon","intent":"CONDITIONING","format":{"kind":"FOR_TIME","timeCapSeconds":600},"movements":[{"exerciseId":"$exerciseId","movementName":"Thruster","variants":{"RX":[{"kind":"REPETITIONS","value":"21"}],"SCALED":[{"kind":"REPETITIONS","value":"15"}],"BEGINNER":[{"kind":"REPETITIONS","value":"9"}]}}]}]}""",
                ),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        val workoutId = extractId(draftResponse)

        val publicationResponse = mockMvc.perform(
            post("/api/coaches/workouts/{id}/publish", workoutId)
                .with(coach(USER_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"scheduledFor":"2026-11-24"}"""),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        val publicationId = extractId(publicationResponse)
        assertContains(publicationResponse, "\"publishedBy\":\"$USER_A\"")

        mockMvc.perform(
            get("/api/athletes/workouts")
                .param("date", "2026-11-24")
                .with(athlete(USER_ATHLETE))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andExpect(content().json("""[{"id":"$publicationId"}]"""))

        mockMvc.perform(
            put("/api/coaches/workouts/{id}/title", workoutId)
                .with(coach(USER_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Fran revised"}"""),
        ).andExpect(status().isOk)

        val publishedAfterEdit = mockMvc.perform(
            get("/api/athletes/publications/{id}", publicationId)
                .with(athlete(USER_ATHLETE))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        assertContains(publishedAfterEdit, "\"title\":\"Fran\"")
        assertEquals(false, publishedAfterEdit.contains("Fran revised"))

        mockMvc.perform(
            get("/api/athletes/publications/{id}", publicationId)
                .with(athlete(USER_ATHLETE))
                .header(BOX_HEADER, BOX_B.toString()),
        ).andExpect(status().isNotFound)

        val resultResponse = mockMvc.perform(
            post("/api/athletes/results")
                .with(athlete(USER_ATHLETE))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """{"publicationId":"$publicationId","metricId":"$exerciseId","prescriptionId":"RX","score":{"type":"TIME","elapsedSeconds":180,"timeOutcome":"COMPLETED"}}""",
                ),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        val resultId = extractId(resultResponse)

        val athleteHistory = mockMvc.perform(
            get("/api/athletes/results")
                .with(athlete(USER_ATHLETE))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        assertContains(athleteHistory, publicationId)
        assertContains(athleteHistory, "\"athleteId\":\"$USER_ATHLETE\"")

        val personalBests = mockMvc.perform(
            get("/api/athletes/personal-bests")
                .with(athlete(USER_ATHLETE))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        assertContains(personalBests, resultId)

        val coachResults = mockMvc.perform(
            get("/api/coaches/results")
                .with(coach(USER_A))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        assertContains(coachResults, "\"athleteId\":\"$USER_ATHLETE\"")

        val otherBoxResults = mockMvc.perform(
            get("/api/coaches/results")
                .with(coach(USER_A))
                .header(BOX_HEADER, BOX_B.toString()),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        assertEquals("[]", otherBoxResults)
    }

    @Test
    fun `library copies are per box and athletes cannot change them`() {
        val library = mockMvc.perform(
            get("/api/athletes/exercises").param("category", "Barbell")
                .with(athlete(USER_ATHLETE)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        assertContains(library, "\"name\":\"Thruster\"")
        assertContains(library, "\"defaultMeasure\":\"WEIGHT\"")
        val thrusterId = Regex(""""id":"([^"]+)","name":"Thruster"""").find(library)!!.groupValues[1]
        val seededInA = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM exercises WHERE box_id = ? AND seed_key IS NOT NULL",
            Int::class.java,
            BOX_A,
        )
        val seededInB = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM exercises WHERE box_id = ? AND seed_key IS NOT NULL",
            Int::class.java,
            BOX_B,
        )
        assertTrue(seededInA != null && seededInA >= 70)
        assertEquals(0, seededInB)

        mockMvc.perform(
            post("/api/coaches/exercises/{id}/archive", thrusterId)
                .with(coach(USER_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
        val afterArchive = mockMvc.perform(
            get("/api/coaches/exercises").param("query", "Thruster")
                .with(coach(USER_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        assertFalse(afterArchive.contains("\"name\":\"Thruster\""))
        val seededAfter = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM exercises WHERE box_id = ? AND seed_key IS NOT NULL",
            Int::class.java,
            BOX_A,
        )
        assertEquals(seededInA, seededAfter)

        mockMvc.perform(
            post("/api/coaches/exercises").with(athlete(USER_ATHLETE)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"name":"Secret move","category":"Other"}"""),
        ).andExpect(status().isForbidden)
    }

    @Test
    fun `private training is hidden from athletes who were not assigned`() {
        val library = mockMvc.perform(
            get("/api/coaches/exercises").param("query", "Thruster")
                .with(coach(USER_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        val exerciseId = Regex(""""id":"([^"]+)","name":"Thruster"""").find(library)!!.groupValues[1]
        val draft = mockMvc.perform(
            post("/api/coaches/workouts").with(coach(USER_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """{"title":"Private","blocks":[{"title":"Strength","intent":"ACCESSORY","movements":[{"exerciseId":"$exerciseId","movementName":"Thruster","variants":{"RX":[{"kind":"REPETITIONS","value":"5"}],"SCALED":[{"kind":"REPETITIONS","value":"5"}],"BEGINNER":[{"kind":"REPETITIONS","value":"5"}]}}]}]}""",
                ),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        val workoutId = extractId(draft)
        mockMvc.perform(
            put("/api/coaches/workouts/{id}/audience", workoutId)
                .with(coach(USER_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"visibility":"PRIVATE","athleteIds":["$USER_ATHLETE"]}"""),
        ).andExpect(status().isOk)
        val publicationId = extractId(
            mockMvc.perform(
                post("/api/coaches/workouts/{id}/publish", workoutId)
                    .with(coach(USER_A)).header(BOX_HEADER, BOX_A.toString())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"scheduledFor":"2026-12-01"}"""),
            ).andExpect(status().isOk).andReturn().response.contentAsString,
        )

        val assigned = mockMvc.perform(
            get("/api/athletes/workouts").param("date", "2026-12-01")
                .with(athlete(USER_ATHLETE)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        assertContains(assigned, publicationId)
        assertFalse(assigned.contains(USER_ATHLETE))

        insertMembership("other-athlete", BOX_A, "ATHLETE")
        mockMvc.perform(
            get("/api/athletes/workouts").param("date", "2026-12-01")
                .with(athlete("other-athlete")).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andExpect(content().json("[]"))
        mockMvc.perform(
            get("/api/athletes/publications/{id}", publicationId)
                .with(athlete("other-athlete")).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isNotFound)
        mockMvc.perform(
            post("/api/athletes/results").with(athlete("other-athlete")).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """{"publicationId":"$publicationId","metricId":"$exerciseId","prescriptionId":"RX","score":{"type":"TIME","elapsedSeconds":180,"timeOutcome":"COMPLETED"}}""",
                ),
        ).andExpect(status().isNotFound)

        val coachView = mockMvc.perform(
            get("/api/coaches/schedule").param("date", "2026-12-01")
                .with(coach(USER_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        assertContains(coachView, publicationId)
        assertContains(coachView, USER_ATHLETE)

        val layout = mockMvc.perform(
            post("/api/coaches/day-layouts").with(coach(USER_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"name":"Standard","sections":[{"name":"Warm-up","format":{"kind":"NOTES"},"timeSlot":"06:00"}]}"""),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        val layoutId = extractId(layout)
        val fromTemplate = mockMvc.perform(
            post("/api/coaches/workouts").with(coach(USER_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"From template","templateId":"$layoutId"}"""),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        assertContains(fromTemplate, "Warm-up")
        assertContains(fromTemplate, "NOTES")
        mockMvc.perform(
            get("/api/coaches/day-layouts").with(athlete(USER_ATHLETE)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isForbidden)
    }

    private fun extractId(json: String): String = Regex(""""id":"([^"]+)"""").find(json)!!.groupValues[1]

    private fun insertMembership(userId: String, boxId: UUID, role: String = "COACH") {
        jdbcTemplate.update(
            "INSERT INTO box_memberships (id, user_id, box_id, role, status) VALUES (?, ?, ?, ?, 'ACTIVE')",
            UUID.randomUUID(),
            userId,
            boxId,
            role,
        )
    }

    private fun coach(userId: String) = jwt()
        .jwt { it.subject(userId) }
        .authorities(SimpleGrantedAuthority("COACH"))

    private fun athlete(userId: String) = jwt()
        .jwt { it.subject(userId) }
        .authorities(SimpleGrantedAuthority("ATHLETE"))

    companion object {
        private const val BOX_HEADER = "X-Box-Id"
        private const val USER_A = "oidc-user-a"
        private const val USER_ATHLETE = "oidc-athlete-a"
        private val BOX_A = UUID.fromString("00000000-0000-0000-0000-0000000000a1")
        private val BOX_B = UUID.fromString("00000000-0000-0000-0000-0000000000b2")

        @Container
        @JvmStatic
        val postgres = PostgreSQLContainer<Nothing>("postgres:17")

        @DynamicPropertySource
        @JvmStatic
        fun databaseProperties(registry: DynamicPropertyRegistry) {
            registry.add("spring.datasource.url", postgres::getJdbcUrl)
            registry.add("spring.datasource.username", postgres::getUsername)
            registry.add("spring.datasource.password", postgres::getPassword)
            registry.add("ctosfit.security.issuer-uri") { "https://test.invalid/issuer" }
            registry.add("ctosfit.security.jwk-set-uri") { "https://test.invalid/jwks" }
        }
    }
}
