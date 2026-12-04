package com.ctosfit.programming.adapter.out

import com.ctosfit.programming.application.port.out.DayLayoutRepository
import com.ctosfit.programming.domain.BoxId
import com.ctosfit.programming.domain.DayLayoutId
import com.ctosfit.programming.domain.DayLayoutSection
import com.ctosfit.programming.domain.DayLayoutTemplate
import com.ctosfit.programming.domain.WorkoutFormat
import java.sql.SQLException
import java.util.UUID
import javax.sql.DataSource
import tools.jackson.module.kotlin.jacksonObjectMapper
import tools.jackson.module.kotlin.readValue

class JdbcDayLayoutRepository(
    private val dataSource: DataSource,
) : DayLayoutRepository {
    private val mapper = jacksonObjectMapper()

    override fun list(boxId: BoxId): List<DayLayoutTemplate> =
        dataSource.connection.use { connection ->
            connection.prepareStatement(
                """
                SELECT id, box_id, name, sections_json
                FROM day_layout_templates
                WHERE box_id = ?
                ORDER BY LOWER(name), id
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, uuid(boxId.value))
                statement.executeQuery().use { rows ->
                    buildList {
                        while (rows.next()) add(rows.toTemplate())
                    }
                }
            }
        }

    override fun find(boxId: BoxId, id: DayLayoutId): DayLayoutTemplate? =
        dataSource.connection.use { connection ->
            connection.prepareStatement(
                "SELECT id, box_id, name, sections_json FROM day_layout_templates WHERE box_id = ? AND id = ?",
            ).use { statement ->
                statement.setObject(1, uuid(boxId.value))
                statement.setObject(2, uuid(id.value))
                statement.executeQuery().use { rows -> if (rows.next()) rows.toTemplate() else null }
            }
        }

    override fun save(template: DayLayoutTemplate): DayLayoutTemplate {
        val json = mapper.writeValueAsString(template.sections.map(SectionDocument::from))
        try {
            dataSource.connection.use { connection ->
                connection.prepareStatement(
                    """
                    INSERT INTO day_layout_templates (id, box_id, name, sections_json, created_by)
                    VALUES (?, ?, ?, ?::jsonb, ?)
                    ON CONFLICT (id) DO UPDATE SET
                        name = EXCLUDED.name,
                        sections_json = EXCLUDED.sections_json
                    WHERE day_layout_templates.box_id = EXCLUDED.box_id
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, uuid(template.id.value))
                    statement.setObject(2, uuid(template.boxId.value))
                    statement.setString(3, template.name)
                    statement.setString(4, json)
                    statement.setString(5, "coach")
                    if (statement.executeUpdate() != 1) {
                        throw IllegalArgumentException("Day layout was not found in this box")
                    }
                }
            }
        } catch (exception: SQLException) {
            if (exception.sqlState == "23505") throw IllegalArgumentException("A day layout with this name already exists")
            throw exception
        }
        return template
    }

    override fun delete(boxId: BoxId, id: DayLayoutId): Boolean =
        dataSource.connection.use { connection ->
            connection.prepareStatement("DELETE FROM day_layout_templates WHERE box_id = ? AND id = ?").use { statement ->
                statement.setObject(1, uuid(boxId.value))
                statement.setObject(2, uuid(id.value))
                statement.executeUpdate() == 1
            }
        }

    private fun java.sql.ResultSet.toTemplate(): DayLayoutTemplate {
        val sections = mapper.readValue<List<SectionDocument>>(getString("sections_json")).map { it.toDomain() }
        return DayLayoutTemplate(
            id = DayLayoutId(getObject("id", UUID::class.java).toString()),
            boxId = BoxId(getObject("box_id", UUID::class.java).toString()),
            name = getString("name"),
            sections = sections,
        )
    }

    private fun uuid(value: String): UUID = UUID.fromString(value)
}

private data class SectionDocument(
    val name: String,
    val format: SectionFormatDocument? = null,
    val timeCapSeconds: Int? = null,
    val timeSlot: String? = null,
) {
    fun toDomain() = DayLayoutSection(name, format?.toDomain(), timeCapSeconds, timeSlot)

    companion object {
        fun from(section: DayLayoutSection) = SectionDocument(
            name = section.name,
            format = section.format?.let(SectionFormatDocument::from),
            timeCapSeconds = section.timeCapSeconds,
            timeSlot = section.timeSlot,
        )
    }
}

private data class SectionFormatDocument(
    val kind: String,
    val durationSeconds: Int? = null,
    val intervalSeconds: Int? = null,
    val intervalCount: Int? = null,
    val workSeconds: Int? = null,
    val restSeconds: Int? = null,
    val rounds: Int? = null,
    val sets: Int? = null,
    val timeCapSeconds: Int? = null,
    val repScheme: List<Int> = emptyList(),
    val restBetweenRoundsSeconds: Int? = null,
) {
    fun toDomain(): WorkoutFormat = when (kind) {
        "REST" -> WorkoutFormat.Rest(requireNotNull(durationSeconds))
        "AMRAP" -> WorkoutFormat.Amrap(requireNotNull(durationSeconds), restBetweenRoundsSeconds)
        "EMOM" -> WorkoutFormat.Emom(requireNotNull(intervalSeconds), requireNotNull(intervalCount))
        "FOR_TIME" -> WorkoutFormat.ForTime(timeCapSeconds, repScheme)
        "TABATA" -> WorkoutFormat.Tabata(requireNotNull(workSeconds), requireNotNull(restSeconds), requireNotNull(rounds))
        "INTERVALS" -> WorkoutFormat.Intervals(requireNotNull(rounds), requireNotNull(workSeconds), requireNotNull(restSeconds))
        "ROUNDS_AND_REPS" -> WorkoutFormat.RoundsAndReps(rounds)
        "SETS_AND_REPS" -> WorkoutFormat.SetsAndReps(requireNotNull(sets), restSeconds)
        "CHIPPER" -> WorkoutFormat.Chipper(timeCapSeconds)
        "NOTES" -> WorkoutFormat.Notes
        "FIND_1RM" -> WorkoutFormat.Find1Rm
        else -> throw IllegalStateException("Unsupported day layout format")
    }

    companion object {
        fun from(format: WorkoutFormat): SectionFormatDocument = when (format) {
            is WorkoutFormat.Rest -> SectionFormatDocument("REST", durationSeconds = format.durationSeconds)
            is WorkoutFormat.Amrap -> SectionFormatDocument("AMRAP", durationSeconds = format.durationSeconds, restBetweenRoundsSeconds = format.restBetweenRoundsSeconds)
            is WorkoutFormat.Emom -> SectionFormatDocument("EMOM", intervalSeconds = format.intervalSeconds, intervalCount = format.intervalCount)
            is WorkoutFormat.ForTime -> SectionFormatDocument("FOR_TIME", timeCapSeconds = format.timeCapSeconds, repScheme = format.repScheme)
            is WorkoutFormat.Tabata -> SectionFormatDocument("TABATA", workSeconds = format.workSeconds, restSeconds = format.restSeconds, rounds = format.rounds)
            is WorkoutFormat.Intervals -> SectionFormatDocument("INTERVALS", rounds = format.rounds, workSeconds = format.workSeconds, restSeconds = format.restSeconds)
            is WorkoutFormat.RoundsAndReps -> SectionFormatDocument("ROUNDS_AND_REPS", rounds = format.rounds)
            is WorkoutFormat.SetsAndReps -> SectionFormatDocument("SETS_AND_REPS", sets = format.sets, restSeconds = format.restSeconds)
            is WorkoutFormat.Chipper -> SectionFormatDocument("CHIPPER", timeCapSeconds = format.timeCapSeconds)
            WorkoutFormat.Notes -> SectionFormatDocument("NOTES")
            WorkoutFormat.Find1Rm -> SectionFormatDocument("FIND_1RM")
        }
    }
}
