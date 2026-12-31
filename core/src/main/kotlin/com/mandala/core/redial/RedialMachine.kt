package com.mandala.core.redial

import com.mandala.core.phone.Numbers
import kotlinx.serialization.Serializable

/**
 * @property ringSeconds lama menahan panggilan sejak nada sambung diperkirakan mulai
 * @property setupSeconds jeda sambung, waktu jaringan mencari HP tujuan sebelum berdering
 * @property delaySeconds jeda antara dua percobaan
 * @property maxAttempts 0 berarti tanpa batas
 * @property minTalkSeconds panggilan yang tersambung lebih singkat dari ini dianggap gagal
 */
@Serializable
data class RedialPlan(
    val number: String,
    val name: String = "",
    val simId: String? = null,
    val ringSeconds: Int = 30,
    val setupSeconds: Int = 4,
    val delaySeconds: Int = 5,
    val maxAttempts: Int = 30,
    val minTalkSeconds: Int = 0,
    val speaker: Boolean = false,
    val vibrateOnAnswer: Boolean = true,
) {
    val title: String
        get() = name.ifBlank { Numbers.pretty(number) }

    fun checked(): RedialPlan =
        copy(
            ringSeconds = ringSeconds.coerceIn(5, 120),
            setupSeconds = setupSeconds.coerceIn(0, 20),
            delaySeconds = delaySeconds.coerceIn(1, 3600),
            maxAttempts = maxAttempts.coerceIn(0, 999),
            minTalkSeconds = minTalkSeconds.coerceIn(0, 60),
        )
}

enum class Outcome(val label: String) {
    NO_ANSWER("Tidak diangkat"),
    BUSY("Sibuk"),
    REJECTED("Ditolak"),
    ANSWERED("Diangkat"),
    TOO_SHORT("Terputus terlalu cepat"),
    FAILED("Gagal tersambung"),
    CANCELLED("Diputus sendiri"),
}

@Serializable
data class Attempt(
    val index: Int,
    val startedAt: Long,
    val outcome: Outcome,
    val ringMs: Long,
    val talkMs: Long = 0,
    val note: String = "",
)

enum class FinishReason(val label: String) {
    ANSWERED("Panggilan diangkat"),
    MAX_ATTEMPTS("Batas percobaan tercapai"),
    STOPPED("Dihentikan"),
    ERROR("Tidak bisa menelepon"),
}

sealed interface RedialState {
    data object Idle : RedialState

    /** Permintaan sudah dikirim, jaringan belum menerima panggilan. */
    data class Placing(val attempt: Int, val since: Long) : RedialState

    /** Nada sambung. Diputus pada [hangUpAt]. */
    data class Ringing(val attempt: Int, val since: Long, val hangUpAt: Long) : RedialState

    /** Perintah putus sudah dikirim, menunggu kepastian dari sistem. */
    data class HangingUp(val attempt: Int, val since: Long) : RedialState

    data class Talking(val attempt: Int, val since: Long) : RedialState

    data class Waiting(val nextAttempt: Int, val redialAt: Long) : RedialState

    data class Paused(val nextAttempt: Int) : RedialState

    data class Finished(val reason: FinishReason, val detail: String = "") : RedialState
}

sealed interface RedialEvent {
    data class Start(val plan: RedialPlan) : RedialEvent

    data object Dialing : RedialEvent

    data object Answered : RedialEvent

    data class Ended(val outcome: Outcome, val note: String = "") : RedialEvent

    data object Tick : RedialEvent

    data object Pause : RedialEvent

    data object Resume : RedialEvent

    data object RedialNow : RedialEvent

    data object Stop : RedialEvent

    data class PlaceFailed(val message: String) : RedialEvent
}

sealed interface RedialEffect {
    data class Place(val number: String, val simId: String?) : RedialEffect

    data object HangUp : RedialEffect

    data object Answered : RedialEffect

    data class Finish(val reason: FinishReason) : RedialEffect
}

/**
 * Aturan telepon ulang tanpa ketergantungan Android. Satu-satunya sumber kebenaran untuk kapan
 * menelepon, menahan dering, memutus, dan berhenti.
 */
class RedialMachine(private val now: () -> Long) {
    var plan: RedialPlan? = null
        private set

    var state: RedialState = RedialState.Idle
        private set

    var attempts: List<Attempt> = emptyList()
        private set

    private var attemptStartedAt = 0L
    private var ringStartedAt = 0L
    private var pauseAfterCall = false

    val running: Boolean
        get() = state !is RedialState.Idle && state !is RedialState.Finished

    /** Panggilan yang sedang diurus mesin ini masih hidup di jaringan. */
    val onCall: Boolean
        get() =
            state is RedialState.Placing ||
                state is RedialState.Ringing ||
                state is RedialState.HangingUp ||
                state is RedialState.Talking

    fun on(event: RedialEvent): List<RedialEffect> =
        when (event) {
            is RedialEvent.Start -> start(event.plan)
            RedialEvent.Dialing -> dialing()
            RedialEvent.Answered -> answered()
            is RedialEvent.Ended -> ended(event)
            RedialEvent.Tick -> tick()
            RedialEvent.Pause -> pause()
            RedialEvent.Resume -> resume()
            RedialEvent.RedialNow -> if (state is RedialState.Waiting) place() else resume()
            RedialEvent.Stop -> stop()
            is RedialEvent.PlaceFailed -> placeFailed(event.message)
        }

    private fun start(next: RedialPlan): List<RedialEffect> {
        if (running) return emptyList()
        plan = next.checked()
        attempts = emptyList()
        pauseAfterCall = false
        return place()
    }

    private fun place(): List<RedialEffect> {
        val p = plan ?: return emptyList()
        val number = attempts.size + 1
        attemptStartedAt = now()
        ringStartedAt = 0
        state = RedialState.Placing(number, attemptStartedAt)
        return listOf(RedialEffect.Place(p.number, p.simId))
    }

    private fun dialing(): List<RedialEffect> {
        val s = state as? RedialState.Placing ?: return emptyList()
        val p = plan ?: return emptyList()
        ringStartedAt = now()
        val hold = (p.setupSeconds + p.ringSeconds) * 1000L
        state = RedialState.Ringing(s.attempt, ringStartedAt, ringStartedAt + hold)
        return emptyList()
    }

    private fun answered(): List<RedialEffect> {
        if (!onCall || state is RedialState.Talking) return emptyList()
        if (ringStartedAt == 0L) ringStartedAt = now()
        state = RedialState.Talking(attempts.size + 1, now())
        return listOf(RedialEffect.Answered)
    }

    private fun ended(event: RedialEvent.Ended): List<RedialEffect> {
        val s = state
        if (!onCall) return emptyList()
        val p = plan ?: return emptyList()
        val t = now()
        val talk = if (s is RedialState.Talking) t - s.since else 0
        val outcome =
            when {
                // Memutus sendiri setelah tersambung berarti tujuannya sudah tercapai.
                s is RedialState.Talking && event.outcome == Outcome.CANCELLED -> Outcome.ANSWERED
                s is RedialState.Talking && talk < p.minTalkSeconds * 1000L -> Outcome.TOO_SHORT
                s is RedialState.Talking -> Outcome.ANSWERED
                s is RedialState.HangingUp -> Outcome.NO_ANSWER
                else -> event.outcome
            }
        val ringEnd = if (s is RedialState.Talking) s.since else t
        val ring = if (ringStartedAt == 0L) 0 else ringEnd - ringStartedAt
        attempts =
            attempts + Attempt(attempts.size + 1, attemptStartedAt, outcome, ring, talk, event.note)
        return when (outcome) {
            Outcome.ANSWERED -> finish(FinishReason.ANSWERED)
            // Pengguna memutus sendiri, jadi keputusan berikutnya diserahkan kepadanya.
            Outcome.CANCELLED -> {
                state = RedialState.Paused(attempts.size + 1)
                emptyList()
            }
            else -> afterFailure(p)
        }
    }

    private fun afterFailure(p: RedialPlan): List<RedialEffect> {
        if (p.maxAttempts in 1..attempts.size) return finish(FinishReason.MAX_ATTEMPTS)
        state =
            if (pauseAfterCall) RedialState.Paused(attempts.size + 1)
            else RedialState.Waiting(attempts.size + 1, now() + p.delaySeconds * 1000L)
        pauseAfterCall = false
        return emptyList()
    }

    private fun tick(): List<RedialEffect> {
        val t = now()
        return when (val s = state) {
            is RedialState.Ringing ->
                if (t >= s.hangUpAt) {
                    state = RedialState.HangingUp(s.attempt, t)
                    listOf(RedialEffect.HangUp)
                } else emptyList()
            is RedialState.HangingUp ->
                // Beberapa HP mengabaikan perintah pertama.
                if (t - s.since >= HANG_UP_RETRY) {
                    state = s.copy(since = t)
                    listOf(RedialEffect.HangUp)
                } else emptyList()
            is RedialState.Placing ->
                if (t - s.since >= PLACE_TIMEOUT) {
                    listOf(RedialEffect.HangUp) +
                        ended(RedialEvent.Ended(Outcome.FAILED, "Jaringan tidak menanggapi"))
                } else emptyList()
            is RedialState.Waiting -> if (t >= s.redialAt) place() else emptyList()
            else -> emptyList()
        }
    }

    private fun pause(): List<RedialEffect> {
        when (val s = state) {
            is RedialState.Waiting -> state = RedialState.Paused(s.nextAttempt)
            // Panggilan yang sedang berdering dibiarkan selesai dulu.
            is RedialState.Placing,
            is RedialState.Ringing,
            is RedialState.HangingUp -> pauseAfterCall = true
            else -> Unit
        }
        return emptyList()
    }

    private fun resume(): List<RedialEffect> {
        if (pauseAfterCall) {
            pauseAfterCall = false
            return emptyList()
        }
        return if (state is RedialState.Paused) place() else emptyList()
    }

    val pausing: Boolean
        get() = pauseAfterCall || state is RedialState.Paused

    private fun stop(): List<RedialEffect> {
        if (!running) return emptyList()
        // Percakapan yang sudah tersambung tidak ikut diputus.
        val hangUp = onCall && state !is RedialState.Talking
        if (hangUp) {
            val ring = if (ringStartedAt == 0L) 0 else now() - ringStartedAt
            attempts =
                attempts + Attempt(attempts.size + 1, attemptStartedAt, Outcome.CANCELLED, ring)
        }
        return (if (hangUp) listOf(RedialEffect.HangUp) else emptyList()) +
            finish(FinishReason.STOPPED)
    }

    private fun placeFailed(message: String): List<RedialEffect> {
        if (!running) return emptyList()
        attempts =
            attempts + Attempt(attempts.size + 1, attemptStartedAt, Outcome.FAILED, 0, 0, message)
        return finish(FinishReason.ERROR, message)
    }

    private fun finish(reason: FinishReason, detail: String = ""): List<RedialEffect> {
        state = RedialState.Finished(reason, detail)
        return listOf(RedialEffect.Finish(reason))
    }

    companion object {
        const val PLACE_TIMEOUT = 25_000L
        const val HANG_UP_RETRY = 3_000L
    }
}
