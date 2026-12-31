package com.mandala.net.ui.location

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DragIndicator
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.geo.Stick
import com.mandala.core.text.Formats
import com.mandala.net.graph
import com.mandala.net.ui.theme.Brand
import com.mandala.net.ui.theme.tabular
import kotlin.math.hypot

/** Tuas arah. Dalam mode [locked], posisinya bertahan setelah jari diangkat. */
@Composable
fun Joystick(size: Dp, locked: Boolean, modifier: Modifier = Modifier) {
    var stick by remember { mutableStateOf(graph.mock.stick) }
    val keep by rememberUpdatedState(locked)
    fun set(s: Stick) {
        stick = s
        graph.mock.stick = s
    }
    DisposableEffect(locked) {
        if (!locked) set(Stick.Center)
        onDispose { if (!keep) set(Stick.Center) }
    }
    Canvas(
        modifier
            .size(size)
            .semantics { contentDescription = "Joystick arah" }
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown()
                    val r = this.size.width / 2f
                    val reach = r * 0.62f
                    fun move(p: Offset) {
                        val x = (p.x - r) / reach
                        val y = (p.y - r) / reach
                        val d = hypot(x, y)
                        set(if (d > 1) Stick(x / d, y / d) else Stick(x, y))
                    }
                    down.consume()
                    move(down.position)
                    do {
                        val event = awaitPointerEvent()
                        val change = event.changes.firstOrNull { it.id == down.id } ?: break
                        change.consume()
                        if (change.pressed) move(change.position)
                    } while (change.pressed)
                    if (!keep) set(Stick.Center)
                }
            }
    ) {
        val r = this.size.minDimension / 2
        drawCircle(Brand.InkSoft.copy(alpha = 0.88f), r)
        drawCircle(
            Brush.linearGradient(Brand.colors),
            r - 1.5.dp.toPx(),
            style = Stroke(2.dp.toPx()),
        )
        for (i in 0 until 4) {
            val a = Math.toRadians(i * 90.0 - 90)
            val dir = Offset(kotlin.math.cos(a).toFloat(), kotlin.math.sin(a).toFloat())
            drawLine(
                Color.White.copy(alpha = if (i == 0) 0.9f else 0.35f),
                center + dir * (r * 0.80f),
                center + dir * (r * 0.90f),
                3.dp.toPx(),
            )
        }
        val knob = center + Offset(stick.x, stick.y) * (r * 0.62f)
        if (!stick.idle) drawLine(Brand.Sky.copy(alpha = 0.5f), center, knob, 4.dp.toPx())
        drawCircle(if (stick.idle) Color.White.copy(alpha = 0.85f) else Brand.Mint, r * 0.30f, knob)
    }
}

/** Joystick di atas aplikasi lain, misalnya Google Maps. */
@Composable
fun JoystickBubble(drag: Modifier) {
    val view by graph.mock.flow.collectAsStateWithLifecycle()
    val speed by graph.settings.speedKmh.flow.collectAsStateWithLifecycle()
    val alpha by graph.settings.joystickAlpha.flow.collectAsStateWithLifecycle()
    val size by graph.settings.joystickSize.flow.collectAsStateWithLifecycle()
    var locked by remember { mutableStateOf(false) }
    Column(
        Modifier.alpha(alpha / 100f)
            .clip(RoundedCornerShape(28.dp))
            .background(Brand.Ink.copy(alpha = 0.55f))
            .padding(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(drag.size(40.dp), contentAlignment = Alignment.Center) {
                Icon(Icons.Rounded.DragIndicator, "Geser jendela", tint = Color.White)
            }
            Text(
                "${Formats.decimal(view.kmh, 0)} km/j",
                Modifier.padding(horizontal = 4.dp),
                style = MaterialTheme.typography.labelLarge.tabular,
                color = Color.White,
            )
            Small(Icons.Rounded.Close, "Hentikan simulasi", graph.mock::stop)
        }
        Joystick(size.dp, locked)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Small(Icons.Rounded.Remove, "Lebih pelan") {
                graph.settings.speedKmh.value = (speed - step(speed)).coerceAtLeast(1)
            }
            Text("$speed", style = MaterialTheme.typography.labelLarge.tabular, color = Color.White)
            Small(Icons.Rounded.Add, "Lebih cepat") {
                graph.settings.speedKmh.value = (speed + step(speed)).coerceAtMost(MAX_SPEED)
            }
            if (view.onRoute)
                Small(
                    if (view.paused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause,
                    if (view.paused) "Lanjutkan rute" else "Jeda rute",
                ) {
                    graph.mock.pause(!view.paused)
                }
            else
                Small(
                    if (locked) Icons.Rounded.Lock else Icons.Rounded.LockOpen,
                    if (locked) "Lepas kunci arah" else "Kunci arah",
                ) {
                    locked = !locked
                }
        }
    }
}

const val MAX_SPEED = 150

private fun step(speed: Int) = if (speed < 10) 1 else if (speed < 40) 5 else 10

@Composable
private fun Small(icon: ImageVector, label: String, onClick: () -> Unit) {
    Box(
        Modifier.size(40.dp).clip(CircleShape).clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, label, Modifier.size(20.dp), tint = Color.White)
    }
}
