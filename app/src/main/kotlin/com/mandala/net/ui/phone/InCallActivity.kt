package com.mandala.net.ui.phone

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.hardware.Sensor
import android.hardware.SensorManager
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.telecom.TelecomManager
import android.view.KeyEvent
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.CallMerge
import androidx.compose.material.icons.automirrored.rounded.Message
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.Bluetooth
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.CallEnd
import androidx.compose.material.icons.rounded.Dialpad
import androidx.compose.material.icons.rounded.Headset
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.PhoneInTalk
import androidx.compose.material.icons.rounded.SimCard
import androidx.compose.material.icons.rounded.SwapCalls
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.mandala.core.phone.Numbers
import com.mandala.net.MainActivity
import com.mandala.net.graph
import com.mandala.net.platform.vibrate
import com.mandala.net.service.AudioRoute
import com.mandala.net.service.AudioView
import com.mandala.net.service.CallCenter
import com.mandala.net.service.CallPhase
import com.mandala.net.service.CallView
import com.mandala.net.service.elapsed
import com.mandala.net.ui.Screen
import com.mandala.net.ui.components.PulseRings
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.Sheet
import com.mandala.net.ui.components.SwitchItem
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.rememberNow
import com.mandala.net.ui.theme.Brand
import com.mandala.net.ui.theme.MandalaTheme
import com.mandala.net.ui.theme.tabular
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/** Layar panggilan, juga di atas layar kunci. */
class InCallActivity : ComponentActivity() {
    private var proximity: PowerManager.WakeLock? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        enableEdgeToEdge(
            SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
        )
        setupProximity()
        setContent { MandalaTheme(dark = true) { InCallContent(::finish, ::addCall) } }
    }

    /** Layar mati saat HP menempel di telinga, kecuali memakai speaker atau headset. */
    private fun setupProximity() {
        val power = getSystemService(PowerManager::class.java)
        val hasSensor =
            getSystemService(SensorManager::class.java).getDefaultSensor(Sensor.TYPE_PROXIMITY) !=
                null
        if (
            hasSensor && power.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)
        )
            proximity =
                power
                    .newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "mandala:telinga")
                    .apply { setReferenceCounted(false) }
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.CREATED) {
                combine(CallCenter.flow, CallCenter.audio) { calls, audio ->
                        audio.route == AudioRoute.EARPIECE &&
                            calls.any {
                                it.phase == CallPhase.ACTIVE || it.phase == CallPhase.DIALING
                            }
                    }
                    .collect { near ->
                        val lock = proximity ?: return@collect
                        if (near && !lock.isHeld) lock.acquire(4 * 60 * 60_000L)
                        else if (!near && lock.isHeld)
                            lock.release(PowerManager.RELEASE_FLAG_WAIT_FOR_NO_PROXIMITY)
                    }
            }
        }
    }

    override fun onDestroy() {
        proximity?.let { if (it.isHeld) it.release() }
        super.onDestroy()
    }

    private fun addCall() {
        val open = { startActivity(MainActivity.intent(this, Screen.PHONE)) }
        val keyguard = getSystemService(KeyguardManager::class.java)
        if (!keyguard.isKeyguardLocked) open()
        else
            keyguard.requestDismissKeyguard(
                this,
                object : KeyguardManager.KeyguardDismissCallback() {
                    override fun onDismissSucceeded() = open()
                },
            )
    }

    @Suppress("MissingPermission")
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        val ringing = CallCenter.flow.value.any { it.phase == CallPhase.RINGING }
        if (
            ringing &&
                (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN || keyCode == KeyEvent.KEYCODE_VOLUME_UP)
        ) {
            runCatching { getSystemService(TelecomManager::class.java).silenceRinger() }
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    companion object {
        fun intent(context: Context): Intent =
            Intent(context, InCallActivity::class.java)
                .addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_NO_USER_ACTION or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
    }
}

@Composable
private fun InCallContent(onClose: () -> Unit, onAddCall: () -> Unit) {
    val calls by CallCenter.flow.collectAsStateWithLifecycle()
    val audio by CallCenter.audio.collectAsStateWithLifecycle()
    var last by remember { mutableStateOf<CallView?>(null) }
    val main =
        calls.firstOrNull { it.phase == CallPhase.RINGING }
            ?: calls.firstOrNull { it.phase == CallPhase.SELECT_SIM }
            ?: calls.firstOrNull {
                it.phase in setOf(CallPhase.DIALING, CallPhase.CONNECTING, CallPhase.ACTIVE)
            }
            ?: calls.firstOrNull { it.live }
            ?: calls.firstOrNull()
    LaunchedEffect(main) { if (main != null) last = main }
    // Setelah berakhir, alasannya ditampilkan sebentar sebelum layar ditutup.
    LaunchedEffect(calls.none { it.live }) {
        if (calls.none { it.live }) {
            delay(if (last == null) 600 else 1_500)
            onClose()
        }
    }
    val connected = main?.phase == CallPhase.ACTIVE && main.incoming.not()
    val context = LocalContext.current
    LaunchedEffect(connected) {
        if (connected && graph.settings.callTimer.value && main?.redial != true) context.vibrate(60)
    }

    Box(
        Modifier.fillMaxSize()
            .background(
                Brush.verticalGradient(listOf(Color(0xFF16203A), Brand.Ink, Color(0xFF120E26)))
            ),
        contentAlignment = Alignment.TopCenter,
    ) {
        val call = main ?: last?.copy(phase = CallPhase.ENDED) ?: return@Box
        Column(
            Modifier.fillMaxSize()
                .widthIn(max = 520.dp)
                .systemBarsPadding()
                .padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            calls.firstOrNull { it.id != call.id && it.live }?.let { OtherCall(it) }
            Caller(call)
            Spacer(Modifier.weight(1f))
            when (call.phase) {
                CallPhase.RINGING ->
                    IncomingControls(call, calls.any { it.id != call.id && it.live })
                CallPhase.SELECT_SIM -> SimChooser(call)
                CallPhase.ENDED,
                CallPhase.ENDING -> Spacer(Modifier.height(160.dp))
                else -> ActiveControls(call, audio, calls.count { it.live } > 1, onAddCall)
            }
            Spacer(Modifier.height(28.dp))
        }
    }
}

@Composable
private fun OtherCall(call: CallView) {
    Row(
        Modifier.fillMaxWidth()
            .padding(top = 12.dp)
            .clip(MaterialTheme.shapes.large)
            .background(Color.White.copy(alpha = 0.08f))
            .clickable { CallCenter.swap() }
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(Icons.Rounded.Pause, null, Modifier.size(20.dp))
        Text(
            call.title,
            Modifier.weight(1f),
            style = MaterialTheme.typography.titleSmall,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            call.phase.label,
            style = MaterialTheme.typography.labelMedium,
            color = Color.White.copy(alpha = 0.7f),
        )
    }
}

@Composable
private fun Caller(call: CallView) {
    val now by rememberNow()
    val waiting =
        call.phase == CallPhase.RINGING ||
            call.phase == CallPhase.DIALING ||
            call.phase == CallPhase.CONNECTING
    Column(Modifier.padding(top = 36.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(176.dp), contentAlignment = Alignment.Center) {
            if (waiting) {
                val turn by
                    rememberInfiniteTransition(label = "denyut")
                        .animateFloat(
                            0f,
                            1f,
                            infiniteRepeatable(tween(2_400, easing = LinearEasing)),
                            label = "denyut",
                        )
                PulseRings(turn, Brand.Mint, Modifier.fillMaxSize())
            }
            Avatar(call.title, call.contact?.initials.orEmpty(), call.contact?.photo, 112.dp)
        }
        Spacer(Modifier.height(14.dp))
        Text(
            call.title,
            style = MaterialTheme.typography.headlineLarge,
            color = Color.White,
            textAlign = TextAlign.Center,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
        val sub =
            if (call.conference) call.members.joinToString(", ")
            else
                listOfNotNull(
                        if (call.contact != null) Numbers.pretty(call.number)
                        else Numbers.origin(call.number),
                        call.sim,
                    )
                    .joinToString(" · ")
        if (sub.isNotEmpty())
            Text(
                sub,
                style = MaterialTheme.typography.bodyLarge,
                color = Color.White.copy(alpha = 0.7f),
                textAlign = TextAlign.Center,
            )
        Spacer(Modifier.height(8.dp))
        Text(
            when (call.phase) {
                CallPhase.ENDED -> call.endReason ?: "Panggilan berakhir"
                CallPhase.HOLDING -> "Ditahan · ${call.elapsed(now).orEmpty()}"
                else -> call.elapsed(now) ?: call.phase.label
            },
            style = MaterialTheme.typography.titleMedium.tabular,
            color =
                if (call.phase == CallPhase.ACTIVE) Brand.Mint else Color.White.copy(alpha = 0.85f),
        )
    }
}

private val GREEN = Color(0xFF12A150)
private val RED = Color(0xFFE5383B)

@Composable
private fun RoundAction(
    icon: ImageVector,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = Color.White.copy(alpha = 0.12f),
    tint: Color = Color.White,
    on: Boolean = false,
    enabled: Boolean = true,
    size: Int = 68,
) {
    Column(
        modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(
            Modifier.size(size.dp)
                .clip(CircleShape)
                .background(if (on) Color.White else color)
                .clickable(enabled, onClickLabel = label, role = Role.Button, onClick = onClick)
                .semantics {
                    contentDescription = label
                    selected = on
                },
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                icon,
                null,
                Modifier.size((size * 0.42f).dp),
                tint = if (on) Brand.Ink else tint.copy(alpha = if (enabled) 1f else 0.35f),
            )
        }
        Text(
            label,
            style = MaterialTheme.typography.labelMedium,
            color = Color.White.copy(alpha = if (enabled) 0.85f else 0.4f),
            maxLines = 1,
        )
    }
}

@Composable
private fun IncomingControls(call: CallView, busy: Boolean) {
    var replying by remember { mutableStateOf(false) }
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        if (!call.hidden)
            TextButton({ replying = true }) {
                Icon(
                    Icons.AutoMirrored.Rounded.Message,
                    null,
                    Modifier.size(18.dp),
                    tint = Color.White,
                )
                Spacer(Modifier.size(8.dp))
                Text("Tolak dengan pesan", color = Color.White)
            }
        SlideToAnswer({ CallCenter.answer(call.id) }, { CallCenter.reject(call.id) })
        if (busy)
            Text(
                "Menjawab akan menahan panggilan yang sedang berjalan",
                style = MaterialTheme.typography.bodySmall,
                color = Color.White.copy(alpha = 0.7f),
            )
    }
    if (replying)
        Sheet("Tolak dengan pesan", { replying = false }) {
            listOf(
                    "Maaf, sedang tidak bisa bicara.",
                    "Nanti saya telepon balik.",
                    "Sedang di jalan.",
                    "Ada apa? Kirim pesan saja.",
                )
                .forEach { text ->
                    RowItem(
                        text,
                        onClick = {
                            replying = false
                            CallCenter.reject(call.id, text)
                        },
                    )
                }
        }
}

/** Geser ke kanan untuk menjawab, ke kiri untuk menolak. Ketukan pada tiap sisi juga berlaku. */
@Composable
private fun SlideToAnswer(onAnswer: () -> Unit, onReject: () -> Unit) {
    var drag by remember { mutableFloatStateOf(0f) }
    val limit = with(LocalDensity.current) { 112.dp.toPx() }
    val state = rememberDraggableState { drag = (drag + it).coerceIn(-limit, limit) }
    Box(
        Modifier.fillMaxWidth()
            .heightIn(min = 92.dp)
            .clip(CircleShape)
            .background(Color.White.copy(alpha = 0.08f)),
        contentAlignment = Alignment.Center,
    ) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            SideButton(Icons.Rounded.CallEnd, "Tolak", RED, onReject)
            SideButton(Icons.Rounded.Call, "Jawab", GREEN, onAnswer)
        }
        Box(
            Modifier.offset { IntOffset(drag.roundToInt(), 0) }
                .size(72.dp)
                .clip(CircleShape)
                .background(
                    when {
                        drag > limit * 0.35f -> GREEN
                        drag < -limit * 0.35f -> RED
                        else -> Color.White
                    }
                )
                .draggable(
                    state,
                    Orientation.Horizontal,
                    onDragStopped = {
                        when {
                            drag > limit * 0.7f -> onAnswer()
                            drag < -limit * 0.7f -> onReject()
                        }
                        drag = 0f
                    },
                )
                .semantics {
                    contentDescription = "Geser kanan untuk menjawab, kiri untuk menolak"
                    role = Role.Button
                    onClick("Jawab") {
                        onAnswer()
                        true
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                if (drag < -limit * 0.35f) Icons.Rounded.CallEnd else Icons.Rounded.Call,
                null,
                Modifier.size(30.dp),
                tint = if (kotlin.math.abs(drag) > limit * 0.35f) Color.White else GREEN,
            )
        }
    }
}

@Composable
private fun SideButton(icon: ImageVector, label: String, color: Color, onClick: () -> Unit) {
    Row(
        Modifier.clip(CircleShape)
            .clickable(onClickLabel = label, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 22.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Icon(icon, null, Modifier.size(20.dp), tint = color)
        Text(label, style = MaterialTheme.typography.labelLarge, color = Color.White)
    }
}

private fun AudioRoute.icon(): ImageVector =
    when (this) {
        AudioRoute.EARPIECE -> Icons.Rounded.PhoneInTalk
        AudioRoute.SPEAKER -> Icons.AutoMirrored.Rounded.VolumeUp
        AudioRoute.HEADSET -> Icons.Rounded.Headset
        AudioRoute.BLUETOOTH -> Icons.Rounded.Bluetooth
    }

@Composable
private fun ActiveControls(
    call: CallView,
    audio: AudioView,
    several: Boolean,
    onAddCall: () -> Unit,
) {
    var keypad by remember { mutableStateOf(false) }
    var typed by remember { mutableStateOf("") }
    var routes by remember { mutableStateOf(false) }
    BackHandler(keypad) { keypad = false }
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        AnimatedContent(keypad, label = "papan") { open ->
            if (open)
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        typed.takeLast(24),
                        Modifier.heightIn(min = 36.dp),
                        style = MaterialTheme.typography.headlineSmall.tabular,
                        color = Color.White,
                    )
                    Keypad(
                        { typed += it },
                        onDown = { CallCenter.startTone(call.id, it) },
                        onUp = { CallCenter.stopTone(call.id) },
                        onLong = {
                            typed += it
                            true
                        },
                        localTones = false,
                        keyHeight = 54.dp,
                        keyColor = Color.White.copy(alpha = 0.10f),
                    )
                }
            else
                Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                    Row(Modifier.fillMaxWidth()) {
                        RoundAction(
                            Icons.Rounded.MicOff,
                            "Bisukan",
                            { CallCenter.mute(!audio.muted) },
                            Modifier.weight(1f),
                            on = audio.muted,
                        )
                        RoundAction(
                            Icons.Rounded.Dialpad,
                            "Papan angka",
                            { keypad = true },
                            Modifier.weight(1f),
                        )
                        val simple = audio.available.none { it == AudioRoute.BLUETOOTH }
                        RoundAction(
                            if (simple) AudioRoute.SPEAKER.icon() else audio.route.icon(),
                            if (simple) "Speaker" else audio.route.label,
                            {
                                if (!simple) routes = true
                                else if (audio.route == AudioRoute.SPEAKER)
                                    CallCenter.route(
                                        audio.available.firstOrNull { it == AudioRoute.HEADSET }
                                            ?: AudioRoute.EARPIECE
                                    )
                                else CallCenter.route(AudioRoute.SPEAKER)
                            },
                            Modifier.weight(1f),
                            on = audio.route == AudioRoute.SPEAKER,
                        )
                    }
                    Row(Modifier.fillMaxWidth()) {
                        RoundAction(
                            Icons.Rounded.Pause,
                            "Tahan",
                            { CallCenter.toggleHold(call.id) },
                            Modifier.weight(1f),
                            on = call.phase == CallPhase.HOLDING,
                            enabled = call.canHold,
                        )
                        if (several || call.canSwap)
                            RoundAction(
                                Icons.Rounded.SwapCalls,
                                "Tukar",
                                CallCenter::swap,
                                Modifier.weight(1f),
                            )
                        else
                            RoundAction(
                                Icons.Rounded.PersonAdd,
                                "Tambah",
                                onAddCall,
                                Modifier.weight(1f),
                                enabled = call.phase == CallPhase.ACTIVE,
                            )
                        RoundAction(
                            Icons.AutoMirrored.Rounded.CallMerge,
                            "Gabung",
                            CallCenter::merge,
                            Modifier.weight(1f),
                            enabled = call.canMerge,
                        )
                    }
                }
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Spacer(Modifier.weight(1f))
            RoundAction(
                Icons.Rounded.CallEnd,
                "Tutup",
                { CallCenter.hangUp(call.id) },
                Modifier.weight(1f),
                RED,
                size = 76,
            )
            Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                if (keypad)
                    TextButton({ keypad = false }) { Text("Sembunyikan", color = Color.White) }
            }
        }
    }
    if (routes)
        Sheet("Suara lewat", { routes = false }) {
            audio.available.forEach { r ->
                RowItem(
                    r.label,
                    icon = r.icon(),
                    tone = if (r == audio.route) Tone.SUCCESS else Tone.NEUTRAL,
                    chevron = false,
                    onClick = {
                        CallCenter.route(r)
                        routes = false
                    },
                )
            }
        }
}

@Composable
private fun SimChooser(call: CallView) {
    val context = LocalContext.current
    val sims = remember { CallCenter.sims(context) }
    var always by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "Telepon dengan kartu",
            style = MaterialTheme.typography.titleMedium,
            color = Color.White,
        )
        sims.forEach { sim ->
            RowItem(
                sim.label,
                detail = sim.number.ifBlank { null },
                icon = Icons.Rounded.SimCard,
                onClick = { CallCenter.chooseSim(call.id, sim, always) },
            )
        }
        SwitchItem("Selalu pakai kartu ini", always, { always = it })
        TextButton({ CallCenter.hangUp(call.id) }) { Text("Batal", color = Color.White) }
    }
}
