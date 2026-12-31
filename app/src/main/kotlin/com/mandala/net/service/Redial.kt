package com.mandala.net.service

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.telecom.Call
import android.telecom.DisconnectCause
import androidx.core.content.ContextCompat
import com.mandala.core.phone.Numbers
import com.mandala.core.redial.Attempt
import com.mandala.core.redial.FinishReason
import com.mandala.core.redial.Outcome
import com.mandala.core.redial.RedialEffect
import com.mandala.core.redial.RedialEvent
import com.mandala.core.redial.RedialMachine
import com.mandala.core.redial.RedialPlan
import com.mandala.core.redial.RedialState
import com.mandala.core.text.Formats
import com.mandala.net.Graph
import com.mandala.net.data.EventKind
import com.mandala.net.data.RedialSession
import com.mandala.net.graph
import com.mandala.net.platform.Notifications
import com.mandala.net.platform.Overlay
import com.mandala.net.platform.Special
import com.mandala.net.platform.vibrate
import com.mandala.net.ui.Screen
import com.mandala.net.ui.redial.RedialBubble
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class RedialView(
    val plan: RedialPlan? = null,
    val state: RedialState = RedialState.Idle,
    val attempts: List<Attempt> = emptyList(),
    val pausing: Boolean = false,
    /** Jam mesin, sama dengan yang dipakai [state]. */
    val now: Long = 0,
) {
    val running: Boolean
        get() = state !is RedialState.Idle && state !is RedialState.Finished

    val attempt: Int
        get() =
            when (val s = state) {
                is RedialState.Placing -> s.attempt
                is RedialState.Ringing -> s.attempt
                is RedialState.HangingUp -> s.attempt
                is RedialState.Talking -> s.attempt
                is RedialState.Waiting -> s.nextAttempt
                is RedialState.Paused -> s.nextAttempt
                else -> attempts.size
            }

    val headline: String
        get() =
            when (val s = state) {
                RedialState.Idle -> "Siap menelepon"
                is RedialState.Placing -> "Menyambungkan"
                is RedialState.Ringing -> "Menunggu diangkat"
                is RedialState.HangingUp -> "Memutus"
                is RedialState.Talking -> "Diangkat"
                is RedialState.Waiting -> "Menelepon lagi"
                is RedialState.Paused -> "Dijeda"
                is RedialState.Finished -> s.reason.label
            }

    /** Detik yang tersisa sampai langkah berikutnya. */
    val remainingSeconds: Long?
        get() =
            when (val s = state) {
                is RedialState.Ringing -> (s.hangUpAt - now + 999) / 1000
                is RedialState.Waiting -> (s.redialAt - now + 999) / 1000
                else -> null
            }?.coerceAtLeast(0)

    val elapsedSeconds: Long?
        get() =
            when (val s = state) {
                is RedialState.Ringing -> (now - s.since) / 1000
                is RedialState.Talking -> (now - s.since) / 1000
                else -> null
            }

    val fraction: Float
        get() =
            when (val s = state) {
                is RedialState.Ringing ->
                    ((now - s.since).toFloat() / (s.hangUpAt - s.since).coerceAtLeast(1)).coerceIn(
                        0f,
                        1f,
                    )
                is RedialState.Waiting -> {
                    val total = (plan?.delaySeconds ?: 1) * 1000f
                    (1 - (s.redialAt - now) / total).coerceIn(0f, 1f)
                }
                is RedialState.Talking -> 1f
                else -> 0f
            }

    val summary: String
        get() =
            listOfNotNull(
                    "Percobaan $attempt" +
                        (plan?.maxAttempts?.takeIf { it > 0 }?.let { " dari $it" } ?: ""),
                    when (state) {
                        is RedialState.Ringing -> "diputus dalam $remainingSeconds dtk"
                        is RedialState.Waiting -> "dalam $remainingSeconds dtk"
                        is RedialState.Talking -> elapsedSeconds?.let(Formats::clock)
                        else -> null
                    },
                )
                .joinToString(" · ")
}

/** Menghubungkan [RedialMachine] dengan telepon sungguhan. Semua fungsi berjalan di main thread. */
class RedialControl(private val graph: Graph) {
    private val context: Context = graph.context
    private val main = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val machine = RedialMachine(SystemClock::elapsedRealtime)
    private val state = MutableStateFlow(RedialView())
    val flow: StateFlow<RedialView> = state.asStateFlow()

    private var ticker: Job? = null
    private var callId: Int? = null
    private var placedAt = 0L
    private val lock by lazy {
        context
            .getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mandala:redial")
            .apply { setReferenceCounted(false) }
    }

    /** Alasan telepon ulang belum bisa dipakai, atau null bila siap. */
    fun blocker(): String? =
        when {
            !Special.isDefaultDialer(context) ->
                "Jadikan Mandala aplikasi Telepon supaya tahu persis kapan panggilan diangkat."
            CallCenter.flow.value.any { it.live } ->
                "Selesaikan panggilan yang sedang berjalan dulu."
            else -> null
        }

    fun start(plan: RedialPlan): String? {
        blocker()?.let {
            return it
        }
        if (Numbers.clean(plan.number).isEmpty()) return "Isi nomor tujuan dulu."
        if (machine.running) return "Telepon ulang sudah berjalan."
        graph.settings.redialPlan.value = plan
        ContextCompat.startForegroundService(context, Intent(context, RedialService::class.java))
        graph.log(EventKind.REDIAL, "Telepon ulang dimulai", plan.title)
        send(RedialEvent.Start(plan))
        ticker?.cancel()
        ticker = main.launch {
            while (machine.running) {
                send(RedialEvent.Tick)
                delay(200)
            }
        }
        return null
    }

    fun pause() = send(RedialEvent.Pause)

    fun resume() = send(RedialEvent.Resume)

    fun redialNow() = send(RedialEvent.RedialNow)

    fun stop() = send(RedialEvent.Stop)

    /** Benar bila panggilan baru ini adalah milik telepon ulang. */
    fun claims(id: Int, number: String, incoming: Boolean): Boolean {
        val plan = machine.plan ?: return false
        if (incoming || callId != null || machine.state !is RedialState.Placing) return false
        if (SystemClock.elapsedRealtime() - placedAt > RedialMachine.PLACE_TIMEOUT) return false
        val same =
            Numbers.same(number, plan.number) || Numbers.clean(number) == Numbers.clean(plan.number)
        if (same) callId = id
        return same
    }

    fun onCallState(id: Int, phase: CallPhase, details: Call.Details) {
        if (id != callId) return
        when (phase) {
            CallPhase.DIALING -> send(RedialEvent.Dialing)
            CallPhase.ACTIVE -> send(RedialEvent.Answered)
            CallPhase.ENDED -> {
                callId = null
                val cause = details.disconnectCause
                send(RedialEvent.Ended(outcome(cause), cause?.let(CallCenter::reason).orEmpty()))
            }
            else -> Unit
        }
    }

    private fun outcome(cause: DisconnectCause?): Outcome =
        when (cause?.code) {
            DisconnectCause.BUSY -> Outcome.BUSY
            DisconnectCause.REJECTED -> Outcome.REJECTED
            DisconnectCause.LOCAL,
            DisconnectCause.CANCELED -> Outcome.CANCELLED
            DisconnectCause.REMOTE,
            DisconnectCause.MISSED -> Outcome.NO_ANSWER
            else -> Outcome.FAILED
        }

    private fun send(event: RedialEvent) {
        machine.on(event).forEach(::apply)
        state.value =
            RedialView(
                machine.plan,
                machine.state,
                machine.attempts,
                machine.pausing,
                SystemClock.elapsedRealtime(),
            )
    }

    private fun apply(effect: RedialEffect) {
        when (effect) {
            is RedialEffect.Place -> {
                lock.acquire(LOCK_MS)
                callId = null
                placedAt = SystemClock.elapsedRealtime()
                val problem =
                    CallCenter.place(
                        context,
                        effect.number,
                        effect.simId,
                        machine.plan?.speaker == true,
                    )
                if (problem != null) main.launch { send(RedialEvent.PlaceFailed(problem)) }
            }
            RedialEffect.HangUp -> callId?.let(CallCenter::hangUp)
            RedialEffect.Answered -> {
                val plan = machine.plan ?: return
                if (plan.vibrateOnAnswer) context.vibrate(400)
                CallCenter.service?.openScreen()
            }
            is RedialEffect.Finish -> finish(effect.reason)
        }
    }

    private fun finish(reason: FinishReason) {
        ticker?.cancel()
        callId = null
        if (lock.isHeld) lock.release()
        val plan = machine.plan ?: return
        graph.redials.add(RedialSession(plan, machine.attempts, reason))
        val detail = "${plan.title} · ${machine.attempts.size} percobaan"
        graph.log(EventKind.REDIAL, reason.label, detail, reason == FinishReason.ERROR)
        if (reason != FinishReason.STOPPED)
            Notifications.alert(context, ALERT_ID, reason.label, detail, Screen.REDIAL)
    }

    companion object {
        private const val LOCK_MS = 60 * 60_000L
        private const val ALERT_ID = 21
    }
}

/** Menjaga telepon ulang tetap hidup dan menampilkan kendalinya di atas aplikasi lain. */
class RedialService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var overlay: Overlay

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        overlay = Overlay(this, "redial")
        val type =
            if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL else 0
        if (
            !Notifications.startForeground(
                this,
                Notifications.ID_REDIAL,
                notification(graph.redial.flow.value),
                type,
            )
        ) {
            graph.redial.stop()
            stopSelf()
            return
        }
        scope.launch {
            var last = ""
            graph.redial.flow.collect { view ->
                // Saat tersambung, layar panggilan yang memegang kendali.
                val floating =
                    view.running &&
                        view.state !is RedialState.Talking &&
                        graph.settings.redialOverlay.value
                if (floating) overlay.show { drag -> RedialBubble(drag) } else overlay.hide()
                val key = view.headline + view.summary + view.pausing
                if (!view.running) stopSelf()
                else if (key != last) {
                    last = key
                    Notifications.show(
                        this@RedialService,
                        Notifications.ID_REDIAL,
                        notification(view),
                    )
                }
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            PAUSE -> graph.redial.pause()
            RESUME -> graph.redial.resume()
            STOP -> graph.redial.stop()
        }
        if (!graph.redial.flow.value.running) stopSelf()
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        scope.cancel()
        overlay.hide()
        super.onDestroy()
    }

    private fun notification(view: RedialView) =
        Notifications.ongoing(this, Notifications.REDIAL, Screen.REDIAL)
            .setContentTitle("${view.headline} · ${view.plan?.title.orEmpty()}")
            .setContentText(view.summary)
            .setProgress(100, (view.fraction * 100).toInt(), view.state is RedialState.Placing)
            .addAction(
                0,
                if (view.pausing) "Lanjutkan" else "Jeda",
                Notifications.service(
                    this,
                    RedialService::class.java,
                    if (view.pausing) RESUME else PAUSE,
                    if (view.pausing) 31 else 32,
                ),
            )
            .addAction(
                0,
                "Hentikan",
                Notifications.service(this, RedialService::class.java, STOP, 33),
            )
            .build()

    companion object {
        private const val PAUSE = "jeda"
        private const val RESUME = "lanjut"
        private const val STOP = "henti"
    }
}
