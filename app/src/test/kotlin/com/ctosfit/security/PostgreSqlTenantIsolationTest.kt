package com.ctosfit.security

import java.util.UUID
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import org.hamcrest.Matchers.everyItem
import org.hamcrest.Matchers.hasItem
import org.hamcrest.Matchers.not
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.Arguments
import org.junit.jupiter.params.provider.MethodSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.springframework.test.json.JsonCompareMode
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.test.web.servlet.setup.DefaultMockMvcBuilder
import org.springframework.test.web.servlet.setup.MockMvcBuilders
import org.springframework.web.context.WebApplicationContext
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers

/**
 * Cross-tenant denial against real PostgreSQL. Callers who belong to both boxes are used
 * for identifier and list checks, so a 404 or an empty list is data scoping and not a
 * missing-membership 403.
 */
@Tag("tenant-isolation")
@Testcontainers(disabledWithoutDocker = false)
@SpringBootTest
class PostgreSqlTenantIsolationTest @Autowired constructor(
    context: WebApplicationContext,
    private val jdbcTemplate: JdbcTemplate,
) {
    private val mockMvc: MockMvc =
        MockMvcBuilders.webAppContextSetup(context).apply<DefaultMockMvcBuilder>(springSecurity()).build()

    @BeforeEach
    fun setUp() {
        jdbcTemplate.update(
            """
            TRUNCATE TABLE
                workout_results,
                publication_prescriptions,
                publication_metrics,
                workout_publications,
                workout_drafts,
                exercise_equipment,
                exercises,
                membership_invitations,
                box_memberships,
                boxes
            RESTART IDENTITY CASCADE
            """.trimIndent(),
        )
        jdbcTemplate.update(
            "INSERT INTO boxes (id, name) VALUES (?, ?), (?, ?)",
            BOX_A,
            "North",
            BOX_B,
            "South",
        )
        insertMembership(OWNER_A, BOX_A, "BOX_OWNER")
        insertMembership(OWNER_B, BOX_B, "BOX_OWNER")
        insertMembership(OWNER_BOTH, BOX_A, "BOX_OWNER")
        insertMembership(OWNER_BOTH, BOX_B, "BOX_OWNER")
        insertMembership(COACH_A, BOX_A, "COACH")
        insertMembership(COACH_BOTH, BOX_A, "COACH")
        insertMembership(COACH_BOTH, BOX_B, "COACH")
        insertMembership(ATHLETE_A, BOX_A, "ATHLETE")
        insertMembership(ATHLETE_A2, BOX_A, "ATHLETE")
        insertMembership(ATHLETE_B, BOX_B, "ATHLETE")
        insertMembership(ATHLETE_BOTH, BOX_A, "ATHLETE")
        insertMembership(ATHLETE_BOTH, BOX_B, "ATHLETE")
        insertMembership(INACTIVE_MEMBER, BOX_A, "COACH", "INACTIVE")
        insertMembership(INACTIVE_MEMBER, BOX_B, "ATHLETE")
    }

    @Test
    fun `exercises deny cross-tenant search update archive and guessed identifiers`() {
        val north = createExercise(COACH_BOTH, BOX_A, "North-only snatch")
        val south = createExercise(COACH_BOTH, BOX_B, "South-only clean")

        mockMvc.perform(get("/api/coaches/exercises").with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString()).param("query", "only"))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$[*].id", hasItem(north)))
            .andExpect(jsonPath("$[*].id", not(hasItem(south))))
            .andExpect(jsonPath("$[*].name", not(hasItem("South-only clean"))))

        mockMvc.perform(
            get("/api/coaches/exercises")
                .with(coach(COACH_BOTH))
                .header(BOX_HEADER, BOX_B.toString())
                .param("query", "North-only")
                .param("includeArchived", "true"),
        ).andExpect(status().isOk).andExpect(content().json("[]"))

        mockMvc.perform(
            put("/api/coaches/exercises/{id}", north)
                .with(coach(COACH_BOTH))
                .header(BOX_HEADER, BOX_B.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(exerciseBody("Changed from south")),
        ).andExpect(status().isNotFound)
        assertEquals("North-only snatch", exerciseName(north))

        mockMvc.perform(
            post("/api/coaches/exercises/{id}/archive", north)
                .with(coach(COACH_BOTH))
                .header(BOX_HEADER, BOX_B.toString()),
        ).andExpect(status().isNotFound)
        assertEquals(0, count("SELECT count(*) FROM exercises WHERE id = ? AND archived_at IS NOT NULL", UUID.fromString(north)))

        val guessed = UUID.randomUUID()
        mockMvc.perform(
            put("/api/coaches/exercises/{id}", guessed)
                .with(coach(COACH_BOTH))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(exerciseBody("Guessed")),
        ).andExpect(status().isNotFound)
        assertEquals(0, count("SELECT count(*) FROM exercises WHERE id = ?", guessed))

        mockMvc.perform(
            post("/api/coaches/exercises/{id}/archive", guessed)
                .with(coach(COACH_BOTH))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isNotFound)
    }

    @Test
    fun `workout drafts deny cross-tenant writes nested block edits and guessed identifiers`() {
        val exerciseId = createExercise(COACH_BOTH, BOX_A, "Thruster")
        val draft = createDraft(COACH_BOTH, BOX_A, "North Fran", exerciseId)
        val versionBefore = draftVersion(draft.workoutId)

        listOf(
            put("/api/coaches/workouts/{id}/title", draft.workoutId).contentType(MediaType.APPLICATION_JSON).content("""{"title":"Stolen"}"""),
            post("/api/coaches/workouts/{id}/blocks", draft.workoutId).contentType(MediaType.APPLICATION_JSON).content(addBlockBody(exerciseId)),
            put("/api/coaches/workouts/{id}/blocks/{blockId}", draft.workoutId, draft.blockId)
                .contentType(MediaType.APPLICATION_JSON)
                .content(blockBody(exerciseId, "Replaced")),
            patch("/api/coaches/workouts/{id}/blocks/{blockId}/position", draft.workoutId, draft.blockId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"position":0}"""),
            delete("/api/coaches/workouts/{id}/blocks/{blockId}", draft.workoutId, draft.blockId),
            post("/api/coaches/workouts/{id}/publish", draft.workoutId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"scheduledFor":"2026-11-24"}"""),
        ).forEach { request ->
            mockMvc.perform(request.with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_B.toString()))
                .andExpect(status().isNotFound)
        }

        assertEquals("North Fran", draftTitle(draft.workoutId))
        assertEquals(versionBefore, draftVersion(draft.workoutId))
        assertEquals(0, count("SELECT count(*) FROM workout_publications WHERE workout_id = ?", UUID.fromString(draft.workoutId)))
        assertTrue(draftContent(draft.workoutId).contains("Metcon"))

        val guessed = UUID.randomUUID()
        mockMvc.perform(
            put("/api/coaches/workouts/{id}/title", guessed)
                .with(coach(COACH_BOTH))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Guessed"}"""),
        ).andExpect(status().isNotFound)
        assertEquals(0, count("SELECT count(*) FROM workout_drafts WHERE id = ?", guessed))
    }

    @Test
    fun `publications deny cross-tenant lists reads guessed ids and foreign exercises`() {
        val northExercise = createExercise(COACH_BOTH, BOX_A, "North thruster")
        val southExercise = createExercise(COACH_BOTH, BOX_B, "South thruster")
        val north = publish(COACH_BOTH, BOX_A, "North Fran", northExercise, "2026-11-24")
        val south = publish(COACH_BOTH, BOX_B, "South Fran", southExercise, "2026-11-24")

        mockMvc.perform(
            get("/api/athletes/workouts").param("date", "2026-11-24").with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_A.toString()),
        )
            .andExpect(status().isOk)
            .andExpect(jsonPath("$[*].id", hasItem(north.publicationId)))
            .andExpect(jsonPath("$[*].id", not(hasItem(south.publicationId))))
            .andExpect(jsonPath("$[*].title", not(hasItem("South Fran"))))

        mockMvc.perform(
            get("/api/athletes/publications/{id}", north.publicationId)
                .with(athlete(ATHLETE_BOTH))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andExpect(jsonPath("$.title").value("North Fran"))

        mockMvc.perform(
            get("/api/athletes/publications/{id}", north.publicationId)
                .with(athlete(ATHLETE_BOTH))
                .header(BOX_HEADER, BOX_B.toString()),
        ).andExpect(status().isNotFound)

        mockMvc.perform(
            get("/api/athletes/publications/{id}", south.publicationId)
                .with(athlete(ATHLETE_A))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isNotFound)

        val guessed = UUID.randomUUID()
        mockMvc.perform(
            get("/api/athletes/publications/{id}", guessed)
                .with(athlete(ATHLETE_BOTH))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isNotFound)
        assertEquals(0, count("SELECT count(*) FROM workout_publications WHERE id = ?", guessed))

        mockMvc.perform(
            post("/api/coaches/workouts")
                .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Foreign movement","blocks":[${blockBody(southExercise, "Metcon")}]}"""),
        ).andExpect(status().isBadRequest)
        assertEquals(0, count("SELECT count(*) FROM workout_drafts WHERE title = ?", "Foreign movement"))
        assertEquals(BOX_B, exerciseBox(southExercise))
    }

    @Test
    fun `results deny cross-tenant submits lists personal bests and other athletes`() {
        val exerciseId = createExercise(COACH_BOTH, BOX_A, "Thruster")
        val north = publish(COACH_BOTH, BOX_A, "North Fran", exerciseId, "2026-11-24")
        val southExercise = createExercise(COACH_BOTH, BOX_B, "South burpee")
        publish(COACH_BOTH, BOX_B, "South chipper", southExercise, "2026-11-24")

        val northResult = submitResult(ATHLETE_BOTH, BOX_A, north.publicationId, exerciseId)
        val secondAthleteResult = submitResult(ATHLETE_A2, BOX_A, north.publicationId, exerciseId)

        mockMvc.perform(
            post("/api/athletes/results")
                .with(athlete(ATHLETE_BOTH))
                .header(BOX_HEADER, BOX_B.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(resultBody(north.publicationId, exerciseId)),
        ).andExpect(status().isNotFound)
        assertEquals(2, count("SELECT count(*) FROM workout_results WHERE publication_id = ?", UUID.fromString(north.publicationId)))
        assertEquals(BOX_A, resultBox(northResult))

        val guessedPublication = UUID.randomUUID()
        mockMvc.perform(
            post("/api/athletes/results")
                .with(athlete(ATHLETE_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(resultBody(guessedPublication.toString(), exerciseId)),
        ).andExpect(status().isNotFound)
        assertEquals(0, count("SELECT count(*) FROM workout_results WHERE publication_id = ?", guessedPublication))

        mockMvc.perform(get("/api/athletes/results").with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_B.toString()))
            .andExpect(status().isOk)
            .andExpect(content().json("[]"))
        mockMvc.perform(get("/api/athletes/personal-bests").with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_B.toString()))
            .andExpect(status().isOk)
            .andExpect(content().json("[]"))

        mockMvc.perform(get("/api/athletes/results").with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$[*].id", hasItem(northResult)))
            .andExpect(jsonPath("$[*].id", not(hasItem(secondAthleteResult))))
            .andExpect(jsonPath("$[*].athleteId", everyItem(org.hamcrest.Matchers.equalTo(ATHLETE_BOTH))))

        mockMvc.perform(get("/api/athletes/personal-bests").with(athlete(ATHLETE_A2)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$[*].resultId", hasItem(secondAthleteResult)))
            .andExpect(jsonPath("$[*].resultId", not(hasItem(northResult))))

        mockMvc.perform(get("/api/coaches/results").with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$[*].id", hasItem(northResult)))
            .andExpect(jsonPath("$[*].id", hasItem(secondAthleteResult)))
        mockMvc.perform(get("/api/coaches/results").with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_B.toString()))
            .andExpect(status().isOk)
            .andExpect(content().json("[]"))
        mockMvc.perform(get("/api/coaches/results").with(coach(COACH_A)).header(BOX_HEADER, BOX_B.toString()))
            .andExpect(status().isForbidden)
    }

    @Test
    fun `memberships deny cross-tenant lists writes and guessed users`() {
        mockMvc.perform(get("/api/box-owner/memberships").with(owner(OWNER_BOTH)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$[*].userId", hasItem(ATHLETE_A)))
            .andExpect(jsonPath("$[*].userId", not(hasItem(ATHLETE_B))))
            .andExpect(jsonPath("$[*].userId", not(hasItem(OWNER_B))))
            .andExpect(jsonPath("$[*].boxId", everyItem(org.hamcrest.Matchers.equalTo(BOX_A.toString()))))

        mockMvc.perform(get("/api/box-owner/memberships").with(owner(OWNER_BOTH)).header(BOX_HEADER, BOX_B.toString()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$[*].userId", hasItem(ATHLETE_B)))
            .andExpect(jsonPath("$[*].userId", not(hasItem(ATHLETE_A))))
            .andExpect(jsonPath("$[*].boxId", everyItem(org.hamcrest.Matchers.equalTo(BOX_B.toString()))))

        mockMvc.perform(get("/api/box-owner/memberships").with(owner(OWNER_A)).header(BOX_HEADER, BOX_B.toString()))
            .andExpect(status().isForbidden)

        mockMvc.perform(
            post("/api/box-owner/memberships")
                .with(owner(OWNER_A))
                .header(BOX_HEADER, BOX_B.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"userId":"intruder","role":"COACH"}"""),
        ).andExpect(status().isForbidden)
        assertEquals(0, count("SELECT count(*) FROM box_memberships WHERE user_id = ?", "intruder"))

        mockMvc.perform(
            post("/api/box-owner/memberships")
                .with(owner(OWNER_BOTH))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"userId":"scoped-coach","role":"COACH"}"""),
        ).andExpect(status().isCreated)
        assertEquals(1, count("SELECT count(*) FROM box_memberships WHERE user_id = ? AND box_id = ?", "scoped-coach", BOX_A))
        assertEquals(0, count("SELECT count(*) FROM box_memberships WHERE user_id = ? AND box_id = ?", "scoped-coach", BOX_B))

        mockMvc.perform(
            patch("/api/box-owner/memberships/{userId}", ATHLETE_B)
                .with(owner(OWNER_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"role":"COACH"}"""),
        ).andExpect(status().isNotFound)
        assertEquals("ATHLETE", membershipRole(ATHLETE_B, BOX_B))

        mockMvc.perform(
            delete("/api/box-owner/memberships/{userId}", ATHLETE_B)
                .with(owner(OWNER_BOTH))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isNotFound)
        assertEquals("ACTIVE", membershipStatus(ATHLETE_B, BOX_B))

        val guessedUser = "guessed-member"
        mockMvc.perform(
            patch("/api/box-owner/memberships/{userId}", guessedUser)
                .with(owner(OWNER_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"role":"ATHLETE"}"""),
        ).andExpect(status().isNotFound)
        assertEquals(0, count("SELECT count(*) FROM box_memberships WHERE user_id = ?", guessedUser))

        mockMvc.perform(
            delete("/api/box-owner/memberships/{userId}", OWNER_A)
                .with(owner(OWNER_A))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isForbidden)
        assertEquals("ACTIVE", membershipStatus(OWNER_A, BOX_A))
        assertEquals("BOX_OWNER", membershipRole(OWNER_A, BOX_A))

        mockMvc.perform(
            post("/api/box-owner/memberships")
                .with(athlete(ATHLETE_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"userId":"athlete-intruder","role":"COACH"}"""),
        ).andExpect(status().isForbidden)
        assertEquals(0, count("SELECT count(*) FROM box_memberships WHERE user_id = ?", "athlete-intruder"))
    }

    @Test
    fun `inactive memberships lose the selected box and keep an active membership elsewhere`() {
        mockMvc.perform(get("/api/coaches/exercises").with(coach(INACTIVE_MEMBER)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isForbidden)
        mockMvc.perform(
            get("/api/athletes/workouts").param("date", "2026-11-24").with(athlete(INACTIVE_MEMBER)).header(BOX_HEADER, BOX_B.toString()),
        ).andExpect(status().isOk).andExpect(content().json("[]"))

        val exerciseId = createExercise(COACH_A, BOX_A, "Still north")
        mockMvc.perform(
            delete("/api/box-owner/memberships/{userId}", COACH_A)
                .with(owner(OWNER_A))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
        assertEquals("INACTIVE", membershipStatus(COACH_A, BOX_A))

        mockMvc.perform(get("/api/coaches/exercises").with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isForbidden)
        mockMvc.perform(
            put("/api/coaches/exercises/{id}", exerciseId)
                .with(coach(COACH_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(exerciseBody("Tampered after deactivation")),
        ).andExpect(status().isForbidden)
        assertEquals("Still north", exerciseName(exerciseId))

        mockMvc.perform(get("/api/coaches/exercises").with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$[*].id", hasItem(exerciseId)))

        mockMvc.perform(
            post("/api/box-owner/memberships")
                .with(owner(OWNER_A))
                .header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"userId":"$COACH_A","role":"COACH"}"""),
        ).andExpect(status().isCreated)
        mockMvc.perform(get("/api/coaches/exercises").with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$[*].name", hasItem("Still north")))
    }

    @Test
    fun `an athlete token does not grant athlete routes to an owner or coach membership`() {
        val exerciseId = createExercise(COACH_BOTH, BOX_A, "Role boundary thruster")
        val published = publish(COACH_BOTH, BOX_A, "Role boundary Fran", exerciseId, "2026-11-24")
        val resultsBefore = count("SELECT count(*) FROM workout_results")

        listOf(OWNER_A, COACH_A).forEach { userId ->
            mockMvc.perform(
                get("/api/athletes/workouts").param("date", "2026-11-24").with(athlete(userId)).header(BOX_HEADER, BOX_A.toString()),
            ).andExpect(status().isForbidden)
            mockMvc.perform(
                get("/api/athletes/publications/{id}", published.publicationId)
                    .with(athlete(userId))
                    .header(BOX_HEADER, BOX_A.toString()),
            ).andExpect(status().isForbidden)
            mockMvc.perform(
                post("/api/athletes/results")
                    .with(athlete(userId))
                    .header(BOX_HEADER, BOX_A.toString())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(resultBody(published.publicationId, exerciseId)),
            ).andExpect(status().isForbidden)
        }

        mockMvc.perform(
            delete("/api/box-owner/memberships/{userId}", ATHLETE_A)
                .with(coach(COACH_A))
                .header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isForbidden)
        assertEquals("ACTIVE", membershipStatus(ATHLETE_A, BOX_A))
        assertEquals(resultsBefore, count("SELECT count(*) FROM workout_results"))
    }

    @Test
    fun `selected box header is required and unknown boxes are not authorized`() {
        mockMvc.perform(get("/api/coaches/exercises").with(coach(COACH_BOTH)))
            .andExpect(status().isBadRequest)
        mockMvc.perform(get("/api/coaches/exercises").with(coach(COACH_BOTH)).header(BOX_HEADER, "not-a-uuid"))
            .andExpect(status().isBadRequest)
        mockMvc.perform(get("/api/coaches/exercises").with(coach(COACH_BOTH)).header(BOX_HEADER, UUID.randomUUID().toString()))
            .andExpect(status().isForbidden)
        mockMvc.perform(get("/api/coaches/exercises").with(coach("nobody")).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isForbidden)
    }

    @ParameterizedTest(name = "{0} {1} token={2} user={3} -> {5}")
    @MethodSource("roleBoundaries")
    fun `owner coach and athlete boundaries follow token role and active membership`(
        httpMethod: String,
        path: String,
        tokenRole: String,
        userId: String,
        boxId: UUID,
        expectedStatus: Int,
    ) {
        val request = when (httpMethod) {
            "GET" -> get(path)
            "POST" -> post(path)
            "DELETE" -> delete(path)
            else -> error("Unsupported method $httpMethod")
        }
        mockMvc.perform(request.with(token(userId, tokenRole)).header(BOX_HEADER, boxId.toString()))
            .andExpect(status().`is`(expectedStatus))
    }

    @Test
    fun `workout formats and partner mode round trip without changing published prescriptions`() {
        val first = createExercise(COACH_BOTH, BOX_A, "Thruster")
        val second = createExercise(COACH_BOTH, BOX_A, "Row")
        val formats = listOf(
            "AMRAP" to mapOf("durationSeconds" to 720),
            "EMOM" to mapOf("intervalSeconds" to 60, "intervalCount" to 10),
            "FOR_TIME" to mapOf("timeCapSeconds" to 600),
            "TABATA" to mapOf("workSeconds" to 20, "restSeconds" to 10, "rounds" to 8),
            "INTERVALS" to mapOf("rounds" to 5, "workSeconds" to 180, "restSeconds" to 60),
            "ROUNDS_AND_REPS" to mapOf("rounds" to 5),
            "SETS_AND_REPS" to mapOf("sets" to 5, "restSeconds" to 120),
            "CHIPPER" to mapOf("timeCapSeconds" to 900),
        )
        fun block(kind: String, fields: Map<String, Int>, partner: String? = null): String {
            val parameters = fields.entries.joinToString("") { (name, value) -> ""","$name":$value""" }
            val partnerField = partner?.let { ""","partnerMode":"$it"""" }.orEmpty()
            return """{"title":"$kind","intent":"CONDITIONING","format":{"kind":"$kind"$parameters},"movements":[${movement(first)},${movement(second)}]$partnerField}"""
        }

        val blocks = formats.joinToString(",") { (kind, fields) ->
            block(kind, fields, "SHARED_WORK".takeIf { kind == "AMRAP" })
        }
        val draft = mockMvc.perform(
            post("/api/coaches/workouts")
                .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Format matrix","blocks":[$blocks]}"""),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        val draftId = extractId(draft)
        val blockId = extractBlockId(draft)

        fun publishFormatVersion(date: String): String {
            val response = mockMvc.perform(
                post("/api/coaches/workouts/{id}/publish", draftId)
                    .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"scheduledFor":"$date"}"""),
            ).andExpect(status().isOk).andReturn().response.contentAsString
            return extractId(response)
        }
        val publicationId = publishFormatVersion("2026-11-24")
        val resultId = submitResult(ATHLETE_BOTH, BOX_A, publicationId, first)

        fun replacePartner(mode: String?) = mockMvc.perform(
            put("/api/coaches/workouts/{id}/blocks/{blockId}", draftId, blockId)
                .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(block(formats.first().first, formats.first().second, mode)),
        )
        replacePartner("INVALID").andExpect(status().isBadRequest)
        replacePartner("SYNCHRONIZED").andExpect(status().isOk)
            .andExpect(jsonPath("$.blocks[0].partnerMode").value("SYNCHRONIZED"))
        val synchronizedId = publishFormatVersion("2026-11-25")
        replacePartner(null).andExpect(status().isOk)
        val individualId = publishFormatVersion("2026-11-26")

        fun schedule(date: String) = mockMvc.perform(
            get("/api/athletes/workouts").param("date", date)
                .with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
        schedule("2026-11-25").andExpect(jsonPath("$[0].id").value(synchronizedId))
            .andExpect(jsonPath("$[0].blocks[0].partnerMode").value("SYNCHRONIZED"))
        schedule("2026-11-26").andExpect(jsonPath("$[0].id").value(individualId))
            .andExpect(jsonPath("$[0].blocks[0].partnerMode").doesNotExist())

        mockMvc.perform(
            get("/api/athletes/results")
                .with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$[0].id").value(resultId))
            .andExpect(jsonPath("$[0].publicationId").value(publicationId))

        val saved = mockMvc.perform(
            get("/api/athletes/publications/{id}", publicationId)
                .with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
        formats.forEachIndexed { index, (kind, fields) ->
            saved.andExpect(jsonPath("$.blocks[$index].format.kind").value(kind))
            fields.forEach { (field, value) ->
                saved.andExpect(jsonPath("$.blocks[$index].format.$field").value(value))
            }
        }
        saved.andExpect(jsonPath("$.blocks[0].partnerMode").value("SHARED_WORK"))
            .andExpect(jsonPath("$.blocks[1].partnerMode").doesNotExist())
            .andExpect(jsonPath("$.blocks[7].movements[0].exerciseId").value(first))
            .andExpect(jsonPath("$.blocks[7].movements[1].exerciseId").value(second))
            .andExpect(jsonPath("$.blocks[7].movements[0].variants.RX[0].value").value("21"))

        val legacyShape = jdbcTemplate.queryForObject(
            "SELECT NOT jsonb_exists(content_json -> 'blocks' -> 1, 'partnerMode') FROM workout_publications WHERE id = ?",
            Boolean::class.java,
            UUID.fromString(publicationId),
        )
        assertEquals(true, legacyShape)
    }

    @Test
    fun `structured editor reopens drafts and preserves published set groups and variants`() {
        val exercise = createExercise(COACH_BOTH, BOX_A, "Back squat")
        val substitute = createExercise(COACH_BOTH, BOX_A, "Front squat")
        val draft = createDraft(COACH_BOTH, BOX_A, "Strength", exercise)
        val payload = editorBody(exercise, substitute)
        mockMvc.perform(put("/api/coaches/workouts/{id}", draft.workoutId)
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
            .contentType(MediaType.APPLICATION_JSON).content(payload))
            .andExpect(status().isOk)
        mockMvc.perform(get("/api/coaches/workouts").with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isOk).andExpect(jsonPath("$[*].id", hasItem(draft.workoutId)))
        mockMvc.perform(get("/api/coaches/workouts/{id}", draft.workoutId)
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.blocks[0].movements[0].variants.RX_PLUS[1].femaleValue").value("45"))
            .andExpect(jsonPath("$.blocks[0].movements[0].variantDetails.SCALED.exerciseId").value(substitute))
            .andExpect(jsonPath("$.blocks[0].movements[0].variantDetails.RX.setGroups[0].sets").value(2))
            .andExpect(jsonPath("$.blocks[0].movements[0].variantDetails.RX.setGroups[0].targets[1].exerciseId").value(exercise))
            .andExpect(jsonPath("$.blocks[1].scoreType").value("NONE"))
        mockMvc.perform(get("/api/athletes/workouts").param("date", "2026-11-24")
            .with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isOk).andExpect(jsonPath("$[0]").doesNotExist())
        val published = mockMvc.perform(post("/api/coaches/workouts/{id}/publish", draft.workoutId)
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
            .contentType(MediaType.APPLICATION_JSON).content("""{"scheduledFor":"2026-11-24"}"""))
            .andExpect(status().isOk).andReturn().response.contentAsString
        val publicationId = extractId(published)
        fun readSnapshot() = mockMvc.perform(get("/api/athletes/publications/{id}", publicationId)
            .with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.blocks[0].movements[0].variantDetails.RX.setGroups[0].sets").value(2))

        val snapshot = readSnapshot().andReturn().response.contentAsString
        mockMvc.perform(put("/api/coaches/workouts/{id}", draft.workoutId)
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
            .contentType(MediaType.APPLICATION_JSON).content(payload.replace("\"sets\":2", "\"sets\":3")))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.blocks[0].movements[0].variantDetails.RX.setGroups[0].sets").value(3))

        readSnapshot().andExpect(
            content().json(snapshot, JsonCompareMode.STRICT),
        )
    }

    @Test
    fun `four WOD patterns survive draft reload and publication`() {
        val thruster = createExercise(COACH_BOTH, BOX_A, "Thruster")
        val pullUp = createExercise(COACH_BOTH, BOX_A, "Pull-Up")
        val toesToBar = createExercise(COACH_BOTH, BOX_A, "Toes-to-Bar")
        val powerClean = createExercise(COACH_BOTH, BOX_A, "Power Clean")
        val doubleUnder = createExercise(COACH_BOTH, BOX_A, "Double-Under")
        val backSquat = createExercise(COACH_BOTH, BOX_A, "Back Squat")
        val barMuscleUp = createExercise(COACH_BOTH, BOX_A, "Bar Muscle-Up")
        val handstandWalk = createExercise(COACH_BOTH, BOX_A, "Handstand Walk")

        fun target(kind: String, value: String, extra: String = "") =
            """{"kind":"$kind","value":"$value"$extra}"""
        fun simple(id: String, name: String, kind: String, value: String, extra: String = "") =
            """{"exerciseId":"$id","movementName":"$name","variants":{"RX":[${target(kind, value, extra)}]}}"""
        fun ladder(id: String, name: String, load: String = "") : String {
            val groups = listOf(21, 15, 9).mapIndexed { index, count ->
                """{"id":"round-$index","sets":1,"targets":[${target("REPETITIONS", "$count")}$load]}"""
            }.joinToString(",")
            val first = """${target("REPETITIONS", "21")}$load"""
            return """{"exerciseId":"$id","movementName":"$name","variants":{"RX":[$first]},"variantDetails":{"RX":{"exerciseId":"$id","movementName":"$name","setGroups":[$groups]}}}"""
        }
        val load43 = ",${target("LOAD", "43", ",\"unit\":\"KILOGRAMS\",\"femaleValue\":\"23\"")}"
        val load100 = ",${target("LOAD", "100", ",\"unit\":\"KILOGRAMS\",\"femaleValue\":\"80\"")}"
        val clean = """{"exerciseId":"$powerClean","movementName":"Power Clean","variants":{"RX":[${target("REPETITIONS", "2")}$load100]}}"""
        val blocks = listOf(
            """{"title":"21-15-9","intent":"CONDITIONING","scoreType":"TIME","format":{"kind":"FOR_TIME","repScheme":[21,15,9]},"movements":[${ladder(thruster, "Thruster", load43)},${ladder(pullUp, "Pull-Up") }]}""",
            """{"title":"EMOM","intent":"CONDITIONING","scoreType":"NONE","format":{"kind":"EMOM","intervalSeconds":60,"intervalCount":10},"movements":[${simple(toesToBar, "Toes-to-Bar", "REPETITIONS", "3")},$clean,${simple(doubleUnder, "Double-Under", "REPETITIONS", "50") }]}""",
            """{"title":"Find 1RM Back Squat","intent":"STRENGTH","scoreType":"LOAD","format":{"kind":"FIND_1RM"},"movements":[${simple(backSquat, "Back Squat", "REPETITIONS", "1") }]}""",
            """{"title":"AMRAP","intent":"CONDITIONING","scoreType":"ROUNDS_AND_REPS","format":{"kind":"AMRAP","durationSeconds":720,"restBetweenRoundsSeconds":60},"movements":[${simple(doubleUnder, "Double-Under", "REPETITIONS", "100")},${simple(barMuscleUp, "Bar Muscle-Up", "REPETITIONS", "10")},${simple(handstandWalk, "Handstand Walk", "DISTANCE", "100", ",\"unit\":\"METERS\"")}]}""",
        )
        val draft = mockMvc.perform(post("/api/coaches/workouts")
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Four WOD patterns","blocks":[${blocks.joinToString(",") }]}"""))
            .andExpect(status().isCreated).andReturn().response.contentAsString
        val draftId = extractId(draft)
        fun assertPatterns(path: String, published: Boolean = false) {
            val request = get(path).with(if (published) athlete(ATHLETE_BOTH) else coach(COACH_BOTH))
                .header(BOX_HEADER, BOX_A.toString())
            mockMvc.perform(request).andExpect(status().isOk)
                .andExpect(jsonPath("$.blocks[0].format.repScheme[0]").value(21))
                .andExpect(jsonPath("$.blocks[0].format.repScheme[2]").value(9))
                .andExpect(jsonPath("$.blocks[0].movements[0].variantDetails.RX.setGroups[1].targets[0].value").value("15"))
                .andExpect(jsonPath("$.blocks[0].movements[0].variantDetails.RX.setGroups[0].targets[1].femaleValue").value("23"))
                .andExpect(jsonPath("$.blocks[1].format.intervalCount").value(10))
                .andExpect(jsonPath("$.blocks[1].movements[1].variants.RX[1].femaleValue").value("80"))
                .andExpect(jsonPath("$.blocks[2].scoreType").value("LOAD"))
                .andExpect(jsonPath("$.blocks[2].format.kind").value("FIND_1RM"))
                .andExpect(jsonPath("$.blocks[2].movements[0].variants.RX[0].value").value("1"))
                .andExpect(jsonPath("$.blocks[3].format.restBetweenRoundsSeconds").value(60))
                .andExpect(jsonPath("$.blocks[3].movements[2].variants.RX[0].unit").value("METERS"))
        }
        assertPatterns("/api/coaches/workouts/$draftId")
        val publication = mockMvc.perform(post("/api/coaches/workouts/{id}/publish", draftId)
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
            .contentType(MediaType.APPLICATION_JSON).content("""{"scheduledFor":"2026-11-24"}"""))
            .andExpect(status().isOk).andReturn().response.contentAsString
        assertPatterns("/api/athletes/publications/${extractId(publication)}", published = true)
    }

    @Test
    fun `full editor writes reject foreign nested exercise references and unauthorized draft access`() {
        val local = createExercise(COACH_BOTH, BOX_A, "Local squat")
        val foreign = createExercise(COACH_BOTH, BOX_B, "Foreign squat")
        val draft = createDraft(COACH_BOTH, BOX_A, "Protected", local)
        val before = draftContent(draft.workoutId)
        listOf(editorBody(local, foreign), editorBody(local, local, foreign)).forEach { payload ->
            mockMvc.perform(put("/api/coaches/workouts/{id}", draft.workoutId)
                .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isBadRequest)
            assertEquals(before, draftContent(draft.workoutId))
        }
        mockMvc.perform(put("/api/coaches/workouts/{id}", draft.workoutId)
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_B.toString())
            .contentType(MediaType.APPLICATION_JSON).content(editorBody(foreign, foreign)))
            .andExpect(status().isNotFound)
        mockMvc.perform(get("/api/coaches/workouts/{id}", draft.workoutId)
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_B.toString())).andExpect(status().isNotFound)
        mockMvc.perform(get("/api/coaches/workouts").with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_B.toString()))
            .andExpect(status().isOk).andExpect(jsonPath("$[*].id", not(hasItem(draft.workoutId))))
        mockMvc.perform(get("/api/coaches/workouts/{id}", draft.workoutId)
            .with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_A.toString())).andExpect(status().isForbidden)
        mockMvc.perform(put("/api/coaches/workouts/{id}", draft.workoutId)
            .with(athlete(ATHLETE_BOTH)).header(BOX_HEADER, BOX_A.toString())
            .contentType(MediaType.APPLICATION_JSON).content(editorBody(local, local))).andExpect(status().isForbidden)
        assertEquals(before, draftContent(draft.workoutId))
    }

    @Test
    fun `editor saves reject stale versions and roll back invalid audience changes`() {
        val exercise = createExercise(COACH_BOTH, BOX_A, "Editor deadlift")
        val draft = createDraft(COACH_BOTH, BOX_A, "Original", exercise)
        val before = draftContent(draft.workoutId)
        val payload = editorBody(exercise, exercise)
        val invalidAudience = payload.replaceFirst(
            "{",
            """{"audience":{"visibility":"PRIVATE","athleteIds":["${UUID.randomUUID()}"]},""",
        )
        mockMvc.perform(put("/api/coaches/workouts/{id}", draft.workoutId)
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
            .contentType(MediaType.APPLICATION_JSON).content(invalidAudience))
            .andExpect(status().isBadRequest)
        assertEquals(before, draftContent(draft.workoutId))

        mockMvc.perform(put("/api/coaches/workouts/{id}", draft.workoutId)
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
            .contentType(MediaType.APPLICATION_JSON).content(payload))
            .andExpect(status().isOk)
        val saved = draftContent(draft.workoutId)
        mockMvc.perform(put("/api/coaches/workouts/{id}", draft.workoutId)
            .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
            .contentType(MediaType.APPLICATION_JSON).content(payload.replaceFirst("{", """{"expectedVersion":1,""")))
            .andExpect(status().isConflict)
        assertEquals(saved, draftContent(draft.workoutId))
    }

    private fun editorBody(exercise: String, substitute: String, reference: String = exercise) = """
        {"title":"Structured strength","blocks":[
          {"title":"Squats","intent":"STRENGTH","format":{"kind":"SETS_AND_REPS","sets":5},"scoreType":"LOAD",
           "movements":[{"exerciseId":"$exercise","movementName":"Back squat",
             "variants":{"RX":[{"kind":"REPETITIONS","value":"5"}],"SCALED":[{"kind":"REPETITIONS","value":"5"}],
               "RX_PLUS":[{"kind":"REPETITIONS","value":"5"},{"kind":"LOAD","value":"60","femaleValue":"45","unit":"KILOGRAMS"}],
               "BEGINNER":[{"kind":"REPETITIONS","value":"3"}]},
             "variantDetails":{"RX":{"exerciseId":"$exercise","movementName":"Back squat","setGroups":[
               {"id":"first","sets":2,"restSeconds":60,"targets":[{"kind":"REPETITIONS","value":"5"},{"kind":"PERCENTAGE_1RM","value":"60","exerciseId":"$reference"}]},
               {"id":"second","sets":2,"targets":[{"kind":"REPETITIONS","value":"5"},{"kind":"PERCENTAGE_1RM","value":"70","exerciseId":"$exercise"}]},
               {"id":"third","sets":1,"targets":[{"kind":"REPETITIONS","value":"3"},{"kind":"PERCENTAGE_1RM","value":"80","exerciseId":"$exercise"}]}]},
               "SCALED":{"exerciseId":"$substitute","movementName":"Front squat","notes":"Controlled tempo","setGroups":[{"id":"scaled","sets":1,"targets":[{"kind":"REPETITIONS","value":"5"}]}]}}}]},
          {"title":"Recovery","intent":"ACCESSORY","format":{"kind":"REST","durationSeconds":90},"scoreType":"NONE","movements":[]}
        ]}
    """.trimIndent()

    @Test
    fun `legacy individual draft keeps identical JSON on a same-version save`() {
        val exerciseId = createExercise(COACH_BOTH, BOX_A, "Legacy thruster")
        val draftId = UUID.randomUUID()
        val blockId = UUID.randomUUID()
        val legacyContent = """
            {
              "schemaVersion":1,"title":"Legacy draft","version":3,
              "blocks":[{
                "id":"$blockId","title":"Metcon","intent":"CONDITIONING","format":null,"instructions":null,
                "movements":[{
                  "exerciseId":"$exerciseId","movementName":"Thruster",
                  "variants":{"RX":[{"kind":"REPETITIONS","value":"21","unit":null}]}
                }]
              }]
            }
        """.trimIndent()
        jdbcTemplate.update(
            "INSERT INTO workout_drafts (id, box_id, title, version, content_json) VALUES (?, ?, ?, ?, CAST(? AS jsonb))",
            draftId, BOX_A, "Legacy draft", 3, legacyContent,
        )

        mockMvc.perform(
            put("/api/coaches/workouts/{id}/title", draftId)
                .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Legacy draft"}"""),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.version").value(3))
            .andExpect(jsonPath("$.blocks[0].partnerMode").doesNotExist())

        val unchanged = jdbcTemplate.queryForObject(
            "SELECT content_json = CAST(? AS jsonb) FROM workout_drafts WHERE id = ?",
            Boolean::class.java,
            legacyContent,
            draftId,
        )
        assertEquals(true, unchanged)
    }

    @Test
    fun `coach schedule range enforces tenant scope ordering viewer redaction and query bounds`() {
        val crossRoleCoachInAOnly = "cross-role-coach-a"
        insertMembership(crossRoleCoachInAOnly, BOX_A, "COACH")
        insertMembership(crossRoleCoachInAOnly, BOX_B, "ATHLETE")

        val exA = createExercise(COACH_A, BOX_A, "Box A Thruster")
        val exB = createExercise(COACH_BOTH, BOX_B, "Box B Clean")

        val draftMonA = createDraft(COACH_A, BOX_A, "Monday A", exA)
        val pubMonV1Body = mockMvc.perform(
            post("/api/coaches/workouts/{id}/publish", draftMonA.workoutId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"scheduledFor":"2026-12-07"}"""),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        val pubMonV1Id = extractId(pubMonV1Body)

        mockMvc.perform(
            put("/api/coaches/workouts/{id}/title", draftMonA.workoutId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Monday A Revised"}"""),
        ).andExpect(status().isOk)

        val pubMonV2Body = mockMvc.perform(
            post("/api/coaches/workouts/{id}/publish", draftMonA.workoutId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"scheduledFor":"2026-12-07"}"""),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        val pubMonV2Id = extractId(pubMonV2Body)

        val privDraftA = createDraft(COACH_A, BOX_A, "Tuesday Private A", exA)
        mockMvc.perform(
            put("/api/coaches/workouts/{id}/audience", privDraftA.workoutId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"visibility":"PRIVATE","athleteIds":["$ATHLETE_A"]}"""),
        ).andExpect(status().isOk)
        val pubTuePrivBody = mockMvc.perform(
            post("/api/coaches/workouts/{id}/publish", privDraftA.workoutId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"scheduledFor":"2026-12-08"}"""),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        val pubTuePrivId = extractId(pubTuePrivBody)

        publish(COACH_A, BOX_A, "Before range", exA, "2026-12-06")
        publish(COACH_A, BOX_A, "After range", exA, "2026-12-14")
        publish(COACH_BOTH, BOX_B, "Box B Monday", exB, "2026-12-07")
        publish(COACH_BOTH, BOX_B, "Box B Tuesday", exB, "2026-12-08")

        // Ordered by scheduled_for ASC, published_at DESC, version DESC, id DESC; private roster visible to Box A coach & owner
        mockMvc.perform(
            get("/api/coaches/schedule?from=2026-12-07&to=2026-12-13")
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(3))
            .andExpect(jsonPath("$[0].id").value(pubMonV2Id))
            .andExpect(jsonPath("$[0].version").value(2))
            .andExpect(jsonPath("$[1].id").value(pubMonV1Id))
            .andExpect(jsonPath("$[1].version").value(1))
            .andExpect(jsonPath("$[2].id").value(pubTuePrivId))
            .andExpect(jsonPath("$[2].visibility").value("PRIVATE"))
            .andExpect(jsonPath("$[2].assignedAthleteIds[0]").value(ATHLETE_A))

        mockMvc.perform(
            get("/api/coaches/schedule?from=2026-12-07&to=2026-12-13")
                .with(owner(OWNER_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(3))

        // Single-day range order parity with ?date=
        mockMvc.perform(
            get("/api/coaches/schedule?from=2026-12-07&to=2026-12-07")
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$[0].id").value(pubMonV2Id))
            .andExpect(jsonPath("$[1].id").value(pubMonV1Id))

        // 31 inclusive days accepted; empty range returns 200 []
        mockMvc.perform(
            get("/api/coaches/schedule?from=2026-11-01&to=2026-12-01")
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk).andExpect(content().json("[]"))

        // Bad query combinations -> 400
        for (badQuery in listOf(
            "",
            "?from=2026-12-07",
            "?to=2026-12-13",
            "?from=2026-12-13&to=2026-12-07",
            "?from=2026-11-01&to=2026-12-02",
            "?date=2026-12-07&from=2026-12-07&to=2026-12-13",
            "?date=",
            "?from=%20&to=2026-12-13",
            "?from=2026-12-07&to=invalid-date",
        )) {
            mockMvc.perform(
                get("/api/coaches/schedule$badQuery")
                    .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString()),
            ).andExpect(status().isBadRequest)
        }

        // Security & cross-tenant denials
        mockMvc.perform(get("/api/coaches/schedule?from=2026-12-07&to=2026-12-13"))
            .andExpect(status().isUnauthorized)
        mockMvc.perform(
            get("/api/coaches/schedule?from=2026-12-07&to=2026-12-13")
                .with(athlete(ATHLETE_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isForbidden)
        mockMvc.perform(
            get("/api/coaches/schedule?from=2026-12-07&to=2026-12-13")
                .with(coach(INACTIVE_MEMBER)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isForbidden)
        mockMvc.perform(
            get("/api/coaches/schedule?from=2026-12-07&to=2026-12-13")
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_B.toString()),
        ).andExpect(status().isForbidden)
        mockMvc.perform(
            get("/api/coaches/schedule?from=2026-12-07&to=2026-12-13")
                .with(coach(crossRoleCoachInAOnly)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
        mockMvc.perform(
            get("/api/coaches/schedule?from=2026-12-07&to=2026-12-13")
                .with(coach(crossRoleCoachInAOnly)).header(BOX_HEADER, BOX_B.toString()),
        ).andExpect(status().isForbidden)

        // Athlete endpoint keeps private audience visibility + redaction and excludes drafts
        mockMvc.perform(
            get("/api/athletes/workouts?date=2026-12-08")
                .with(athlete(ATHLETE_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].id").value(pubTuePrivId))
            .andExpect(jsonPath("$[0].assignedAthleteIds.length()").value(0))

        mockMvc.perform(
            get("/api/athletes/workouts?date=2026-12-08")
                .with(athlete(ATHLETE_A2)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(0))
    }

    @Test
    fun `draft scheduledFor persists omitted vs explicit null version conflicts and snapshot immutability`() {
        val exA = createExercise(COACH_A, BOX_A, "Clean")

        // Legacy JSONB without scheduledFor reads cleanly as null
        val legacyDraftId = UUID.randomUUID()
        val legacyBlockId = UUID.randomUUID()
        val legacyJson = """
            {
              "schemaVersion":1,"title":"Legacy no date","version":1,
              "blocks":[{
                "id":"$legacyBlockId","title":"Metcon","intent":"CONDITIONING","format":null,"instructions":null,
                "movements":[{"exerciseId":"$exA","movementName":"Clean","variants":{"RX":[{"kind":"REPETITIONS","value":"5","unit":null}]}}]
              }]
            }
        """.trimIndent()
        jdbcTemplate.update(
            "INSERT INTO workout_drafts (id, box_id, title, version, content_json) VALUES (?, ?, ?, ?, CAST(? AS jsonb))",
            legacyDraftId, BOX_A, "Legacy no date", 1, legacyJson,
        )
        mockMvc.perform(
            get("/api/coaches/workouts/{id}", legacyDraftId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.scheduledFor").doesNotExist())

        // Create with scheduledFor + PRIVATE audience
        val createdBody = mockMvc.perform(
            post("/api/coaches/workouts")
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Wednesday Plan","scheduledFor":"2026-12-09","audience":{"visibility":"PRIVATE","athleteIds":["$ATHLETE_A"]},"blocks":[${blockBody(exA, "Metcon")}]}"""),
        ).andExpect(status().isCreated)
            .andExpect(jsonPath("$.scheduledFor").value("2026-12-09"))
            .andExpect(jsonPath("$.visibility").value("PRIVATE"))
            .andExpect(jsonPath("$.assignedAthleteIds[0]").value(ATHLETE_A))
            .andReturn().response.contentAsString
        val draftId = extractId(createdBody)
        val blockId = extractBlockId(createdBody)

        // List preserves scheduledFor
        mockMvc.perform(
            get("/api/coaches/workouts")
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$[?(@.id=='$draftId')].scheduledFor").value("2026-12-09"))

        // Omitted scheduledFor on PUT preserves 2026-12-09 and advances version to 2
        mockMvc.perform(
            put("/api/coaches/workouts/{id}", draftId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Wednesday Edited","expectedVersion":1,"blocks":[{"id":"$blockId",${blockBody(exA, "Metcon").removePrefix("{")}]}"""),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.version").value(2))
            .andExpect(jsonPath("$.scheduledFor").value("2026-12-09"))
            .andExpect(jsonPath("$.visibility").value("PRIVATE"))

        // Stale expectedVersion fails with 409 Conflict without mutating draft
        mockMvc.perform(
            put("/api/coaches/workouts/{id}", draftId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Stale","expectedVersion":1,"scheduledFor":"2026-12-11","blocks":[]}"""),
        ).andExpect(status().isConflict)

        // Publish on explicit 2026-12-10; snapshot does not embed draft's scheduledFor in content_json and draft keeps 2026-12-09
        val pubBody = mockMvc.perform(
            post("/api/coaches/workouts/{id}/publish", draftId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"scheduledFor":"2026-12-10"}"""),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.scheduledFor").value("2026-12-10"))
            .andReturn().response.contentAsString
        val publicationId = extractId(pubBody)

        // Replanning then explicitly clearing draft scheduledFor leaves published 2026-12-10 snapshot untouched
        mockMvc.perform(
            put("/api/coaches/workouts/{id}", draftId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Moved to Friday","expectedVersion":2,"scheduledFor":"2026-12-11","blocks":[{"id":"$blockId",${blockBody(exA, "Metcon").removePrefix("{")}]}"""),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.version").value(3))
            .andExpect(jsonPath("$.scheduledFor").value("2026-12-11"))

        mockMvc.perform(
            put("/api/coaches/workouts/{id}", draftId)
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Unscheduled now","expectedVersion":3,"scheduledFor":null,"blocks":[{"id":"$blockId",${blockBody(exA, "Metcon").removePrefix("{")}]}"""),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.version").value(4))
            .andExpect(jsonPath("$.scheduledFor").doesNotExist())

        mockMvc.perform(
            get("/api/coaches/schedule?date=2026-12-10")
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].id").value(publicationId))
            .andExpect(jsonPath("$[0].title").value("Wednesday Edited"))
            .andExpect(jsonPath("$[0].scheduledFor").value("2026-12-10"))

        val publicationContent = jdbcTemplate.queryForObject(
            "SELECT content_json::text FROM workout_publications WHERE id = ?",
            String::class.java,
            UUID.fromString(publicationId),
        )!!
        assertEquals(false, publicationContent.contains("scheduledFor"))
        assertEquals(false, draftContent(draftId).contains("scheduledFor"))
    }

    @Test
    fun `current box profile returns box time zone only to active box members`() {
        jdbcTemplate.update("UPDATE boxes SET time_zone = ? WHERE id = ?", "Europe/Lisbon", BOX_A)
        jdbcTemplate.update("UPDATE boxes SET time_zone = ? WHERE id = ?", "America/Los_Angeles", BOX_B)

        mockMvc.perform(
            get("/api/boxes/current")
                .with(owner(OWNER_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.id").value(BOX_A.toString()))
            .andExpect(jsonPath("$.name").value("North"))
            .andExpect(jsonPath("$.timeZone").value("Europe/Lisbon"))

        mockMvc.perform(
            get("/api/boxes/current")
                .with(coach(COACH_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.timeZone").value("Europe/Lisbon"))

        mockMvc.perform(
            get("/api/boxes/current")
                .with(athlete(ATHLETE_A)).header(BOX_HEADER, BOX_A.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.timeZone").value("Europe/Lisbon"))

        mockMvc.perform(
            get("/api/boxes/current")
                .with(coach(COACH_BOTH)).header(BOX_HEADER, BOX_B.toString()),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.id").value(BOX_B.toString()))
            .andExpect(jsonPath("$.timeZone").value("America/Los_Angeles"))

        mockMvc.perform(get("/api/boxes/current"))
            .andExpect(status().isUnauthorized)
        mockMvc.perform(get("/api/boxes/current").with(coach(COACH_A)))
            .andExpect(status().isBadRequest)
        mockMvc.perform(get("/api/boxes/current").with(coach(COACH_A)).header(BOX_HEADER, "not-a-uuid"))
            .andExpect(status().isBadRequest)
        mockMvc.perform(get("/api/boxes/current").with(coach(COACH_A)).header(BOX_HEADER, BOX_B.toString()))
            .andExpect(status().isForbidden)
        mockMvc.perform(get("/api/boxes/current").with(coach(INACTIVE_MEMBER)).header(BOX_HEADER, BOX_A.toString()))
            .andExpect(status().isForbidden)
            .andExpect(jsonPath("$.error").value("The authenticated user cannot access this box"))
    }

    @Test
    fun `user box list returns only active memberships for the authenticated caller`() {
        jdbcTemplate.update("UPDATE boxes SET time_zone = ? WHERE id = ?", "Europe/Lisbon", BOX_A)
        jdbcTemplate.update("UPDATE boxes SET time_zone = ? WHERE id = ?", "America/Los_Angeles", BOX_B)

        mockMvc.perform(get("/api/boxes/mine"))
            .andExpect(status().isUnauthorized)

        mockMvc.perform(get("/api/boxes/mine").with(owner(OWNER_A)))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].id").value(BOX_A.toString()))
            .andExpect(jsonPath("$[0].name").value("North"))
            .andExpect(jsonPath("$[0].timeZone").value("Europe/Lisbon"))
            .andExpect(jsonPath("$[0].role").value("BOX_OWNER"))

        mockMvc.perform(get("/api/boxes/mine").with(coach(COACH_BOTH)))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[*].id", hasItem(BOX_A.toString())))
            .andExpect(jsonPath("$[*].id", hasItem(BOX_B.toString())))

        mockMvc.perform(get("/api/boxes/mine").with(athlete(INACTIVE_MEMBER)))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].id").value(BOX_B.toString()))
            .andExpect(jsonPath("$[0].role").value("ATHLETE"))

        mockMvc.perform(get("/api/boxes/mine").with(owner("brand-new-owner")))
            .andExpect(status().isOk)
            .andExpect(content().json("[]"))
    }

    @Test
    fun `box creation persists across reads and tenant access errors return readable json`() {
        val createdResponse = mockMvc.perform(
            post("/api/boxes")
                .with(owner("solo-owner"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"name":"Solo Box","timeZone":"Europe/Lisbon"}"""),
        ).andExpect(status().isCreated)
            .andExpect(jsonPath("$.name").value("Solo Box"))
            .andExpect(jsonPath("$.timeZone").value("Europe/Lisbon"))
            .andReturn().response.contentAsString
        val createdBoxId = extractId(createdResponse)

        mockMvc.perform(get("/api/boxes/mine").with(owner("solo-owner")))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].id").value(createdBoxId))
            .andExpect(jsonPath("$[0].name").value("Solo Box"))
            .andExpect(jsonPath("$[0].role").value("BOX_OWNER"))

        val exId = createExercise("solo-owner", UUID.fromString(createdBoxId), "Back Squat")
        val createdDraft = createDraft("solo-owner", UUID.fromString(createdBoxId), "Monday Strength", exId)

        mockMvc.perform(get("/api/coaches/workouts").with(owner("solo-owner")).header(BOX_HEADER, createdBoxId))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].id").value(createdDraft.workoutId))
            .andExpect(jsonPath("$[0].title").value("Monday Strength"))

        mockMvc.perform(get("/api/coaches/workouts").with(coach(COACH_A)).header(BOX_HEADER, createdBoxId))
            .andExpect(status().isForbidden)
            .andExpect(jsonPath("$.error").value("The authenticated user cannot access this box"))

        mockMvc.perform(get("/api/boxes/current").with(owner("solo-owner")))
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.error").value("X-Box-Id is required"))

        mockMvc.perform(get("/api/boxes/current").with(owner("solo-owner")).header(BOX_HEADER, "not-a-uuid"))
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.error").value("X-Box-Id must be a UUID"))
    }

    private fun createExercise(userId: String, boxId: UUID, name: String): String {
        val body = mockMvc.perform(
            post("/api/coaches/exercises")
                .with(coach(userId))
                .header(BOX_HEADER, boxId.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(exerciseBody(name)),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        return extractId(body)
    }

    private fun createDraft(userId: String, boxId: UUID, title: String, exerciseId: String): DraftRef {
        val body = mockMvc.perform(
            post("/api/coaches/workouts")
                .with(coach(userId))
                .header(BOX_HEADER, boxId.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"$title","blocks":[${blockBody(exerciseId, "Metcon")}]}"""),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        return DraftRef(extractId(body), extractBlockId(body))
    }

    private fun publish(userId: String, boxId: UUID, title: String, exerciseId: String, date: String): PublishedRef {
        val draft = createDraft(userId, boxId, title, exerciseId)
        val body = mockMvc.perform(
            post("/api/coaches/workouts/{id}/publish", draft.workoutId)
                .with(coach(userId))
                .header(BOX_HEADER, boxId.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"scheduledFor":"$date"}"""),
        ).andExpect(status().isOk).andReturn().response.contentAsString
        return PublishedRef(draft.workoutId, draft.blockId, extractId(body))
    }

    private fun submitResult(userId: String, boxId: UUID, publicationId: String, metricId: String): String {
        val body = mockMvc.perform(
            post("/api/athletes/results")
                .with(athlete(userId))
                .header(BOX_HEADER, boxId.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(resultBody(publicationId, metricId)),
        ).andExpect(status().isCreated).andReturn().response.contentAsString
        assertTrue(body.contains(userId))
        return extractId(body)
    }

    private fun exerciseBody(name: String) =
        """{"name":"$name","category":"Strength","equipment":["Barbell"]}"""

    private fun movement(exerciseId: String) =
        """{"exerciseId":"$exerciseId","movementName":"Thruster","variants":{"RX":[{"kind":"REPETITIONS","value":"21"}],"SCALED":[{"kind":"REPETITIONS","value":"15"}],"BEGINNER":[{"kind":"REPETITIONS","value":"9"}]}}"""

    private fun blockBody(exerciseId: String, title: String) =
        """{"title":"$title","intent":"CONDITIONING","format":{"kind":"FOR_TIME","timeCapSeconds":600},"movements":[${movement(exerciseId)}]}"""

    private fun addBlockBody(exerciseId: String) = """{"block":${blockBody(exerciseId, "Accessory")},"position":1}"""

    private fun resultBody(publicationId: String, metricId: String) =
        """{"publicationId":"$publicationId","metricId":"$metricId","prescriptionId":"RX","score":{"type":"TIME","elapsedSeconds":180,"timeOutcome":"COMPLETED"}}"""

    private fun insertMembership(userId: String, boxId: UUID, role: String, status: String = "ACTIVE") {
        jdbcTemplate.update(
            "INSERT INTO box_memberships (id, user_id, box_id, role, status) VALUES (?, ?, ?, ?, ?)",
            UUID.randomUUID(),
            userId,
            boxId,
            role,
            status,
        )
    }

    private fun count(sql: String, vararg args: Any): Int =
        jdbcTemplate.queryForObject(sql, Int::class.java, *args)!!

    private fun exerciseName(exerciseId: String): String =
        jdbcTemplate.queryForObject(
            "SELECT name FROM exercises WHERE id = ?",
            String::class.java,
            UUID.fromString(exerciseId),
        )!!

    private fun exerciseBox(exerciseId: String): UUID =
        jdbcTemplate.queryForObject(
            "SELECT box_id FROM exercises WHERE id = ?",
            UUID::class.java,
            UUID.fromString(exerciseId),
        )!!

    private fun draftTitle(workoutId: String): String =
        jdbcTemplate.queryForObject(
            "SELECT title FROM workout_drafts WHERE id = ?",
            String::class.java,
            UUID.fromString(workoutId),
        )!!

    private fun draftVersion(workoutId: String): Int =
        jdbcTemplate.queryForObject(
            "SELECT version FROM workout_drafts WHERE id = ?",
            Int::class.java,
            UUID.fromString(workoutId),
        )!!

    private fun draftContent(workoutId: String): String =
        jdbcTemplate.queryForObject(
            "SELECT content_json::text FROM workout_drafts WHERE id = ?",
            String::class.java,
            UUID.fromString(workoutId),
        )!!

    private fun resultBox(resultId: String): UUID =
        jdbcTemplate.queryForObject(
            "SELECT box_id FROM workout_results WHERE id = ?",
            UUID::class.java,
            UUID.fromString(resultId),
        )!!

    private fun membershipRole(userId: String, boxId: UUID): String =
        jdbcTemplate.queryForObject(
            "SELECT role FROM box_memberships WHERE user_id = ? AND box_id = ?",
            String::class.java,
            userId,
            boxId,
        )!!

    private fun membershipStatus(userId: String, boxId: UUID): String =
        jdbcTemplate.queryForObject(
            "SELECT status FROM box_memberships WHERE user_id = ? AND box_id = ?",
            String::class.java,
            userId,
            boxId,
        )!!

    private fun extractId(json: String): String = Regex(""""id"\s*:\s*"([^"]+)"""").find(json)!!.groupValues[1]

    private fun extractBlockId(json: String): String =
        Regex(""""blocks"\s*:\s*\[\s*\{\s*"id"\s*:\s*"([^"]+)"""").find(json)!!.groupValues[1]

    private fun token(userId: String, role: String) =
        jwt().jwt { it.subject(userId) }.authorities(SimpleGrantedAuthority(role))

    private fun coach(userId: String) = token(userId, "COACH")

    private fun athlete(userId: String) = token(userId, "ATHLETE")

    private fun owner(userId: String) = token(userId, "BOX_OWNER")

    private data class DraftRef(val workoutId: String, val blockId: String)

    private data class PublishedRef(val workoutId: String, val blockId: String, val publicationId: String)

    companion object {
        private const val BOX_HEADER = "X-Box-Id"
        private const val OWNER_A = "owner-a"
        private const val OWNER_B = "owner-b"
        private const val OWNER_BOTH = "owner-both"
        private const val COACH_A = "coach-a"
        private const val COACH_BOTH = "coach-both"
        private const val ATHLETE_A = "athlete-a"
        private const val ATHLETE_A2 = "athlete-a2"
        private const val ATHLETE_B = "athlete-b"
        private const val ATHLETE_BOTH = "athlete-both"
        private const val INACTIVE_MEMBER = "inactive-member"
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

        @JvmStatic
        fun roleBoundaries(): List<Arguments> {
            val workouts = "/api/athletes/workouts?date=2026-11-24"
            return listOf(
                Arguments.of("GET", "/api/coaches/exercises", "ATHLETE", ATHLETE_A, BOX_A, 403),
                Arguments.of("GET", "/api/coaches/exercises", "COACH", ATHLETE_A, BOX_A, 403),
                Arguments.of("GET", "/api/box-owner/memberships", "BOX_OWNER", COACH_A, BOX_A, 403),
                Arguments.of("GET", workouts, "COACH", COACH_A, BOX_A, 403),
                Arguments.of("POST", "/api/coaches/workouts", "ATHLETE", ATHLETE_A, BOX_A, 403),
                Arguments.of("DELETE", "/api/box-owner/memberships/$ATHLETE_A", "COACH", COACH_A, BOX_A, 403),
                Arguments.of("POST", "/api/athletes/results", "BOX_OWNER", OWNER_A, BOX_A, 403),
                Arguments.of("GET", "/api/coaches/results", "ATHLETE", ATHLETE_A, BOX_A, 403),
                Arguments.of("GET", "/api/athletes/personal-bests", "COACH", COACH_BOTH, BOX_B, 403),
                Arguments.of("GET", "/api/box-owner/memberships", "COACH", OWNER_A, BOX_A, 200),
                Arguments.of("GET", "/api/coaches/exercises", "BOX_OWNER", OWNER_A, BOX_A, 200),
                Arguments.of("GET", "/api/coaches/exercises", "COACH", COACH_A, BOX_A, 200),
                Arguments.of("GET", workouts, "ATHLETE", ATHLETE_A, BOX_A, 200),
                Arguments.of("GET", "/api/coaches/exercises", "COACH", COACH_BOTH, BOX_B, 200),
                Arguments.of("GET", "/api/coaches/exercises", "COACH", COACH_A, BOX_B, 403),
                Arguments.of("GET", "/api/coaches/exercises", "BOX_OWNER", OWNER_A, BOX_B, 403),
                Arguments.of("GET", workouts, "ATHLETE", INACTIVE_MEMBER, BOX_A, 403),
                Arguments.of("GET", workouts, "ATHLETE", INACTIVE_MEMBER, BOX_B, 200),
            )
        }
    }
}
