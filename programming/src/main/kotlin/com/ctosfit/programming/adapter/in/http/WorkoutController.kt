package com.ctosfit.programming.adapter.`in`.http

import com.ctosfit.programming.application.port.`in`.AssignWorkoutAudience
import com.ctosfit.programming.application.port.`in`.CreateWorkoutDraft
import com.ctosfit.programming.application.port.`in`.EditWorkoutDraft
import com.ctosfit.programming.application.port.`in`.GetPublishedWorkoutSnapshot
import com.ctosfit.programming.application.port.`in`.GetScheduledWorkoutSnapshots
import com.ctosfit.programming.application.port.`in`.GetWorkoutDraft
import com.ctosfit.programming.application.port.`in`.ManageDayLayouts
import com.ctosfit.programming.application.port.`in`.PublishWorkout
import com.ctosfit.programming.application.port.out.CurrentBoxContextProvider
import com.ctosfit.programming.application.port.out.CurrentCoachContextProvider
import com.ctosfit.programming.application.service.WorkoutDraftNotFoundException
import com.ctosfit.programming.domain.SetGroup
import com.ctosfit.programming.domain.VariantPrescription
import com.ctosfit.programming.domain.BlockScoreType
import com.ctosfit.programming.domain.BlockIntent
import com.ctosfit.programming.domain.ExerciseId
import com.ctosfit.programming.domain.MovementPrescription
import com.ctosfit.programming.domain.MovementTarget
import com.ctosfit.programming.domain.MovementUnit
import com.ctosfit.programming.domain.PartnerMode
import com.ctosfit.programming.domain.PrescriptionVariant
import com.ctosfit.programming.domain.PublicationId
import com.ctosfit.programming.domain.WorkoutBlock
import com.ctosfit.programming.domain.WorkoutBlockId
import com.ctosfit.programming.domain.WorkoutDraft
import com.ctosfit.programming.domain.WorkoutFormat
import com.ctosfit.programming.domain.DayLayoutId
import com.ctosfit.programming.domain.WorkoutAudience
import com.ctosfit.programming.domain.WorkoutId
import com.ctosfit.programming.domain.WorkoutPublication
import com.ctosfit.programming.domain.WorkoutVisibility
import com.fasterxml.jackson.annotation.JsonIgnore
import com.fasterxml.jackson.annotation.JsonSetter
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeParseException
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import java.util.UUID
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.bind.annotation.RestControllerAdvice

class CreateWorkoutRequest(
    val title: String,
    val blocks: List<WorkoutBlockRequest> = emptyList(),
    val templateId: String? = null,
    val audience: WorkoutAudienceRequest? = null,
    val expectedVersion: Int? = null,
) {
    var scheduledFor: LocalDate? = null
        private set

    @get:JsonIgnore
    var hasScheduledFor: Boolean = false
        private set

    @JsonSetter("scheduledFor")
    fun applyScheduledFor(value: LocalDate?) {
        scheduledFor = value
        hasScheduledFor = true
    }
}

data class WorkoutAudienceRequest(
    val visibility: String,
    val athleteIds: List<String> = emptyList(),
)

data class RenameWorkoutRequest(val title: String)

data class AddWorkoutBlockRequest(
    val block: WorkoutBlockRequest,
    val position: Int? = null,
)

data class MoveWorkoutBlockRequest(val position: Int)

data class PublishWorkoutRequest(val scheduledFor: LocalDate)

data class WorkoutBlockRequest(
    val title: String,
    val intent: String,
    val format: WorkoutFormatRequest? = null,
    val movements: List<MovementRequest> = emptyList(),
    val instructions: String? = null,
    val partnerMode: String? = null,
    val timeCapSeconds: Int? = null,
    val timeSlot: String? = null,
    val scoreType: String? = null,
    val variantFormats: Map<String, WorkoutFormatRequest> = emptyMap(),
    val benchmarkId: String? = null,
    val benchmarkName: String? = null,
    val id: String? = null,
)

data class WorkoutFormatRequest(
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
        "AMRAP" -> WorkoutFormat.Amrap(requireField(durationSeconds, "durationSeconds"), restBetweenRoundsSeconds)
        "EMOM" -> WorkoutFormat.Emom(
            requireField(intervalSeconds, "intervalSeconds"),
            requireField(intervalCount, "intervalCount"),
        )
        "FOR_TIME" -> WorkoutFormat.ForTime(timeCapSeconds, repScheme)
        "TABATA" -> WorkoutFormat.Tabata(
            requireField(workSeconds, "workSeconds"),
            requireField(restSeconds, "restSeconds"),
            requireField(rounds, "rounds"),
        )
        "INTERVALS" -> WorkoutFormat.Intervals(
            requireField(rounds, "rounds"),
            requireField(workSeconds, "workSeconds"),
            requireField(restSeconds, "restSeconds"),
        )
        "ROUNDS_AND_REPS" -> WorkoutFormat.RoundsAndReps(rounds)
        "SETS_AND_REPS" -> WorkoutFormat.SetsAndReps(requireField(sets, "sets"), restSeconds)
        "CHIPPER" -> WorkoutFormat.Chipper(timeCapSeconds)
        "NOTES" -> WorkoutFormat.Notes
        "FIND_1RM" -> WorkoutFormat.Find1Rm
        else -> throw IllegalArgumentException("Unsupported workout format: $kind")
    }

    private fun <T : Any> requireField(value: T?, name: String): T =
        requireNotNull(value) { "$name is required for $kind" }
}

data class MovementRequest(
    val exerciseId: String,
    val movementName: String,
    val variants: Map<String, List<MovementTargetRequest>>,
    val variantDetails: Map<String, VariantDetailsRequest> = emptyMap(),
) {
    fun toDomain(): MovementPrescription = MovementPrescription(
        exerciseId = ExerciseId(exerciseId),
        movementName = movementName,
        variants = variants.mapKeys { (variant, _) -> enumValue<PrescriptionVariant>(variant) }
            .mapValues { (_, targets) -> targets.map(MovementTargetRequest::toDomain) },
        variantDetails = variantDetails.mapKeys { PrescriptionVariant.valueOf(it.key) }.mapValues { it.value.toDomain() },
    )
}

data class MovementTargetRequest(
    val kind: String,
    val value: String,
    val unit: String? = null,
    val femaleValue: String? = null,
    val exerciseId: String? = null,
) {
    fun toDomain(): MovementTarget = when (kind) {
        "PERCENTAGE_1RM" -> MovementTarget.Percentage1Rm(BigDecimal(value), ExerciseId(requireNotNull(exerciseId)))
        "REPETITIONS" -> MovementTarget.Repetitions(value.toInt())
        "LOAD" -> MovementTarget.Load(
            BigDecimal(value),
            enumValue<MovementUnit>(requireNotNull(unit) { "unit is required for LOAD" }),
            femaleValue?.let(::BigDecimal),
        )
        "DISTANCE" -> MovementTarget.Distance(
            BigDecimal(value),
            enumValue<MovementUnit>(requireNotNull(unit) { "unit is required for DISTANCE" }),
        )
        "DURATION" -> MovementTarget.Duration(value.toInt())
        "CALORIES" -> MovementTarget.Calories(value.toInt())
        else -> throw IllegalArgumentException("Unsupported movement target: $kind")
    }
}

data class WorkoutBlockResponse(
    val id: String,
    val title: String,
    val intent: String,
    val format: WorkoutFormatRequest?,
    val movements: List<MovementResponse>,
    val instructions: String?,
    val partnerMode: String? = null,
    val timeCapSeconds: Int? = null,
    val timeSlot: String? = null,
    val scoreType: String? = null,
    val variantFormats: Map<String, WorkoutFormatRequest> = emptyMap(),
    val benchmarkId: String? = null,
    val benchmarkName: String? = null,
)

data class MovementResponse(
    val exerciseId: String,
    val movementName: String,
    val variants: Map<String, List<MovementTargetResponse>>,
    val variantDetails: Map<String, VariantDetailsRequest> = emptyMap(),
)

data class MovementTargetResponse(val kind: String, val value: String, val unit: String?, val femaleValue: String? = null, val exerciseId: String? = null)

data class WorkoutDraftResponse(
    val id: String,
    val title: String,
    val version: Int,
    val blocks: List<WorkoutBlockResponse>,
    val visibility: String = "BOX",
    val assignedAthleteIds: List<String> = emptyList(),
    val scheduledFor: LocalDate? = null,
)

data class WorkoutPublicationResponse(
    val id: String,
    val workoutId: String,
    val version: Int,
    val title: String,
    val scheduledFor: LocalDate,
    val publishedAt: Instant,
    val publishedBy: String,
    val blocks: List<WorkoutBlockResponse>,
    val visibility: String = "BOX",
    val assignedAthleteIds: List<String> = emptyList(),
) {
    companion object {
        fun from(publication: WorkoutPublication) = WorkoutPublicationResponse(
            id = publication.id.value,
            workoutId = publication.workoutId.value,
            version = publication.version,
            title = publication.title,
            scheduledFor = publication.scheduledFor,
            publishedAt = publication.publishedAt,
            publishedBy = publication.publishedBy.value,
            blocks = publication.blocks.map(WorkoutBlock::toResponse),
            visibility = publication.visibility.name,
            assignedAthleteIds = publication.assignedAthleteIds.sorted(),
        )
    }
}

fun interface WorkoutDraftTransaction {
    fun save(operation: () -> WorkoutDraft): WorkoutDraft
}

@RestController
@Tag(name = "Workouts", description = "Coach drafts and publication, plus the athlete view of published sessions.")
class WorkoutController(
    private val createWorkoutDraft: CreateWorkoutDraft,
    private val editWorkoutDraft: EditWorkoutDraft,
    private val getWorkoutDraft: GetWorkoutDraft,
    private val assignWorkoutAudience: AssignWorkoutAudience,
    private val manageDayLayouts: ManageDayLayouts,
    private val publishWorkout: PublishWorkout,
    private val getPublishedWorkoutSnapshot: GetPublishedWorkoutSnapshot,
    private val getScheduledWorkoutSnapshots: GetScheduledWorkoutSnapshots,
    private val currentBoxContextProvider: CurrentBoxContextProvider,
    private val currentCoachContextProvider: CurrentCoachContextProvider,
    private val draftTransaction: WorkoutDraftTransaction = WorkoutDraftTransaction { it() },
) {
    @Operation(summary = "Create a workout draft")
    @PostMapping("/api/coaches/workouts")
    fun create(@RequestBody request: CreateWorkoutRequest): ResponseEntity<WorkoutDraftResponse> {
        val blocks = request.templateId?.let { templateId ->
            manageDayLayouts.get(DayLayoutId(templateId)).sections.map { section ->
                WorkoutBlock(
                    id = WorkoutBlockId(UUID.randomUUID().toString()),
                    title = section.name,
                    intent = BlockIntent.ACCESSORY,
                    format = section.format,
                    movements = emptyList(),
                    timeCapSeconds = section.timeCapSeconds,
                    timeSlot = section.timeSlot,
                )
            }
        } ?: request.blocks.map { it.toDomain() }
        val draft = draftTransaction.save {
            val created = createWorkoutDraft.create(request.title, blocks, request.scheduledFor)
            request.audience?.let { assignWorkoutAudience.assign(created.id, it.toDomain()) } ?: created
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(draft.toResponse())
    }

    @Operation(summary = "List workout drafts")
    @GetMapping("/api/coaches/workouts")
    fun listDrafts(): List<WorkoutDraftResponse> = getWorkoutDraft.list().map { it.toResponse() }

    @Operation(summary = "Replace a workout draft")
    @PutMapping("/api/coaches/workouts/{workoutId}")
    fun replaceDraft(@PathVariable workoutId: String, @RequestBody request: CreateWorkoutRequest): WorkoutDraftResponse =
        draftTransaction.save {
            val saved = editWorkoutDraft.replace(
                WorkoutId(workoutId),
                request.title,
                request.blocks.map {
                    it.toDomain(it.id?.let(::WorkoutBlockId) ?: WorkoutBlockId(UUID.randomUUID().toString()))
                },
                request.expectedVersion,
                request.scheduledFor,
                request.hasScheduledFor,
            )
            request.audience?.let { assignWorkoutAudience.assign(saved.id, it.toDomain()) } ?: saved
        }.toResponse()

    @Operation(summary = "Read a workout draft")
    @GetMapping("/api/coaches/workouts/{workoutId}")
    fun getDraft(@PathVariable workoutId: String): WorkoutDraftResponse =
        getWorkoutDraft.get(WorkoutId(workoutId)).toResponse()

    @Operation(summary = "Assign who can see a workout draft")
    @PutMapping("/api/coaches/workouts/{workoutId}/audience")
    fun assignAudience(
        @PathVariable workoutId: String,
        @RequestBody request: WorkoutAudienceRequest,
    ): WorkoutDraftResponse = assignWorkoutAudience.assign(WorkoutId(workoutId), request.toDomain()).toResponse()


    @Operation(summary = "Read the coach schedule for a date or inclusive date range")
    @GetMapping("/api/coaches/schedule")
    fun getCoachSchedule(
        @RequestParam(required = false) date: String? = null,
        @RequestParam(required = false) from: String? = null,
        @RequestParam(required = false) to: String? = null,
    ): List<WorkoutPublicationResponse> {
        val boxId = currentCoachContextProvider.currentCoachContext().boxId
        if (date?.isBlank() == true || from?.isBlank() == true || to?.isBlank() == true) {
            throw IllegalArgumentException("Schedule date parameter must not be blank")
        }
        return when {
            date != null && from == null && to == null ->
                getScheduledWorkoutSnapshots.get(boxId, parseScheduleDate(date))
            date == null && from != null && to != null ->
                getScheduledWorkoutSnapshots.getRange(boxId, parseScheduleDate(from), parseScheduleDate(to))
            else -> throw IllegalArgumentException("Provide either date, or both from and to")
        }.map(WorkoutPublicationResponse::from)
    }

    private fun parseScheduleDate(raw: String): LocalDate = try {
        LocalDate.parse(raw)
    } catch (_: DateTimeParseException) {
        throw IllegalArgumentException("Schedule dates must be valid YYYY-MM-DD dates")
    }

    @Operation(summary = "Rename a workout draft")
    @PutMapping("/api/coaches/workouts/{workoutId}/title")
    fun rename(
        @PathVariable workoutId: String,
        @RequestBody request: RenameWorkoutRequest,
    ): WorkoutDraftResponse = editWorkoutDraft.rename(WorkoutId(workoutId), request.title).toResponse()

    @Operation(summary = "Add a block to a workout draft")
    @PostMapping("/api/coaches/workouts/{workoutId}/blocks")
    fun addBlock(
        @PathVariable workoutId: String,
        @RequestBody request: AddWorkoutBlockRequest,
    ): WorkoutDraftResponse {
        val block = request.block.toDomain(WorkoutBlockId(UUID.randomUUID().toString()))
        return editWorkoutDraft.addBlock(WorkoutId(workoutId), block, request.position).toResponse()
    }

    @Operation(summary = "Replace a block on a workout draft")
    @PutMapping("/api/coaches/workouts/{workoutId}/blocks/{blockId}")
    fun replaceBlock(
        @PathVariable workoutId: String,
        @PathVariable blockId: String,
        @RequestBody request: WorkoutBlockRequest,
    ): WorkoutDraftResponse = editWorkoutDraft.replaceBlock(
        WorkoutId(workoutId),
        WorkoutBlockId(blockId),
        request.toDomain(WorkoutBlockId(blockId)),
    ).toResponse()

    @Operation(summary = "Move a block within a workout draft")
    @PatchMapping("/api/coaches/workouts/{workoutId}/blocks/{blockId}/position")
    fun moveBlock(
        @PathVariable workoutId: String,
        @PathVariable blockId: String,
        @RequestBody request: MoveWorkoutBlockRequest,
    ): WorkoutDraftResponse = editWorkoutDraft.moveBlock(
        WorkoutId(workoutId),
        WorkoutBlockId(blockId),
        request.position,
    ).toResponse()

    @Operation(summary = "Remove a block from a workout draft")
    @DeleteMapping("/api/coaches/workouts/{workoutId}/blocks/{blockId}")
    fun removeBlock(
        @PathVariable workoutId: String,
        @PathVariable blockId: String,
    ): WorkoutDraftResponse = editWorkoutDraft.removeBlock(
        WorkoutId(workoutId),
        WorkoutBlockId(blockId),
    ).toResponse()

    @Operation(summary = "Publish a workout draft")
    @PostMapping("/api/coaches/workouts/{workoutId}/publish")
    fun publish(
        @PathVariable workoutId: String,
        @RequestBody request: PublishWorkoutRequest,
    ): WorkoutPublicationResponse = WorkoutPublicationResponse.from(
        publishWorkout.publish(WorkoutId(workoutId), request.scheduledFor),
    )

    @Operation(summary = "Read published workouts for a date")
    @GetMapping("/api/athletes/workouts")
    fun getScheduledWorkouts(@RequestParam("date") date: LocalDate): List<WorkoutPublicationResponse> {
        val boxId = currentBoxContextProvider.currentBoxId()
        return getScheduledWorkoutSnapshots.get(boxId, date).map(WorkoutPublicationResponse::from)
    }

    @Operation(summary = "Read one published workout")
    @GetMapping("/api/athletes/publications/{publicationId}")
    fun getPublication(@PathVariable publicationId: String): ResponseEntity<WorkoutPublicationResponse> {
        val boxId = currentBoxContextProvider.currentBoxId()
        val snapshot = getPublishedWorkoutSnapshot.get(boxId, PublicationId(publicationId))
            ?: return ResponseEntity.notFound().build<WorkoutPublicationResponse>()
        return ResponseEntity.ok(WorkoutPublicationResponse.from(snapshot.snapshot))
    }
}

@RestControllerAdvice(assignableTypes = [WorkoutController::class])
class WorkoutHttpExceptionHandler {
    @ExceptionHandler(IllegalArgumentException::class)
    fun badRequest(exception: IllegalArgumentException): ResponseEntity<Map<String, String>> =
        ResponseEntity.badRequest().body(mapOf("error" to (exception.message ?: "Invalid workout request")))

    @ExceptionHandler(IllegalStateException::class)
    fun conflict(exception: IllegalStateException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.CONFLICT)
            .body(mapOf("error" to (exception.message ?: "Workout cannot be changed")))

    @ExceptionHandler(WorkoutDraftNotFoundException::class)
    fun draftNotFound(exception: WorkoutDraftNotFoundException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to exception.message.orEmpty()))
}

private fun WorkoutBlockRequest.toDomain(id: WorkoutBlockId = WorkoutBlockId(UUID.randomUUID().toString())) =
    WorkoutBlock(
        id = id,
        title = title,
        intent = enumValue(intent),
        format = format?.toDomain(),
        movements = movements.map(MovementRequest::toDomain),
        instructions = instructions,
        partnerMode = partnerMode?.let { enumValue<PartnerMode>(it) },
        timeCapSeconds = timeCapSeconds,
        timeSlot = timeSlot,
        scoreType = scoreType?.let { BlockScoreType.valueOf(it) },
        variantFormats = variantFormats.mapKeys { PrescriptionVariant.valueOf(it.key) }.mapValues { it.value.toDomain() },
        benchmarkId = benchmarkId, benchmarkName = benchmarkName,
    )

private fun WorkoutDraft.toResponse() = WorkoutDraftResponse(
    id = id.value,
    title = title,
    version = version,
    blocks = blocks.map(WorkoutBlock::toResponse),
    visibility = visibility.name,
    assignedAthleteIds = assignedAthleteIds.sorted(),
    scheduledFor = scheduledFor,
)

private fun WorkoutBlock.toResponse() = WorkoutBlockResponse(
    id = id.value,
    title = title,
    intent = intent.name,
    format = format?.toRequest(),
    movements = movements.map { movement ->
        MovementResponse(
            exerciseId = movement.exerciseId.value,
            movementName = movement.movementName,
            variants = movement.variants.mapKeys { (variant, _) -> variant.name }
                .mapValues { (_, targets) -> targets.map(MovementTarget::toResponse) },
            variantDetails = movement.variantDetails.mapKeys { it.key.name }.mapValues { VariantDetailsRequest.from(it.value) },
        )
    },
    instructions = instructions,
    partnerMode = partnerMode?.name,
    timeCapSeconds = timeCapSeconds,
    timeSlot = timeSlot,
    scoreType = scoreType?.name,
    variantFormats = variantFormats.mapKeys { it.key.name }.mapValues { it.value.toRequest() },
    benchmarkId = benchmarkId, benchmarkName = benchmarkName,
)

internal fun WorkoutFormat.toRequest(): WorkoutFormatRequest = when (this) {
    is WorkoutFormat.Rest -> WorkoutFormatRequest("REST", durationSeconds = durationSeconds)
    is WorkoutFormat.Amrap -> WorkoutFormatRequest("AMRAP", durationSeconds = durationSeconds, restBetweenRoundsSeconds = restBetweenRoundsSeconds)
    is WorkoutFormat.Emom -> WorkoutFormatRequest(
        "EMOM", intervalSeconds = intervalSeconds, intervalCount = intervalCount,
    )
    is WorkoutFormat.ForTime -> WorkoutFormatRequest("FOR_TIME", timeCapSeconds = timeCapSeconds, repScheme = repScheme)
    is WorkoutFormat.Tabata -> WorkoutFormatRequest(
        "TABATA", workSeconds = workSeconds, restSeconds = restSeconds, rounds = rounds,
    )
    is WorkoutFormat.Intervals -> WorkoutFormatRequest(
        "INTERVALS", rounds = rounds, workSeconds = workSeconds, restSeconds = restSeconds,
    )
    is WorkoutFormat.RoundsAndReps -> WorkoutFormatRequest("ROUNDS_AND_REPS", rounds = rounds)
    is WorkoutFormat.SetsAndReps -> WorkoutFormatRequest("SETS_AND_REPS", restSeconds = restSeconds, sets = sets)
    is WorkoutFormat.Chipper -> WorkoutFormatRequest("CHIPPER", timeCapSeconds = timeCapSeconds)
    WorkoutFormat.Notes -> WorkoutFormatRequest("NOTES")
    WorkoutFormat.Find1Rm -> WorkoutFormatRequest("FIND_1RM")
}

private fun MovementTarget.toResponse(): MovementTargetResponse = when (this) {
    is MovementTarget.Percentage1Rm -> MovementTargetResponse("PERCENTAGE_1RM", percentage.toPlainString(), null, exerciseId = exerciseId.value)
    is MovementTarget.Repetitions -> MovementTargetResponse("REPETITIONS", count.toString(), null)
    is MovementTarget.Load -> MovementTargetResponse("LOAD", amount.toPlainString(), unit.name, femaleValue?.toPlainString())
    is MovementTarget.Distance -> MovementTargetResponse("DISTANCE", amount.toPlainString(), unit.name)
    is MovementTarget.Duration -> MovementTargetResponse("DURATION", seconds.toString(), null)
    is MovementTarget.Calories -> MovementTargetResponse("CALORIES", count.toString(), null)
}

private inline fun <reified T : Enum<T>> enumValue(value: String): T =
    enumValues<T>().firstOrNull { it.name == value }
        ?: throw IllegalArgumentException("Unsupported ${T::class.simpleName}: $value")

data class SetGroupRequest(val id: String, val sets: Int, val targets: List<MovementTargetRequest>, val restSeconds: Int? = null) {
    fun toDomain() = SetGroup(id, sets, targets.map { it.toDomain() }, restSeconds)
    companion object { fun from(group: SetGroup) = SetGroupRequest(group.id, group.sets, group.targets.map { it.toRequestTarget() }, group.restSeconds) }
}
data class VariantDetailsRequest(val exerciseId: String, val movementName: String, val notes: String? = null, val setGroups: List<SetGroupRequest>) {
    fun toDomain() = VariantPrescription(ExerciseId(exerciseId), movementName, notes, setGroups.map { it.toDomain() })
    companion object { fun from(value: VariantPrescription) = VariantDetailsRequest(value.exerciseId.value, value.movementName, value.notes, value.setGroups.map { SetGroupRequest.from(it) }) }
}

private fun MovementTarget.toRequestTarget(): MovementTargetRequest = toResponse().let { MovementTargetRequest(it.kind, it.value, it.unit, it.femaleValue, it.exerciseId) }


private fun WorkoutAudienceRequest.toDomain(): WorkoutAudience =
    when (val parsed = enumValue<WorkoutVisibility>(visibility)) {
        WorkoutVisibility.BOX -> WorkoutAudience.box()
        WorkoutVisibility.PRIVATE -> WorkoutAudience(parsed, athleteIds.toSet())
    }
