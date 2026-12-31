package com.mandala.net.ui.phone

import android.media.AudioManager
import android.media.ToneGenerator
import android.view.HapticFeedbackConstants
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.mandala.core.phone.T9
import com.mandala.net.graph

private val TONES =
    mapOf(
        '1' to ToneGenerator.TONE_DTMF_1,
        '2' to ToneGenerator.TONE_DTMF_2,
        '3' to ToneGenerator.TONE_DTMF_3,
        '4' to ToneGenerator.TONE_DTMF_4,
        '5' to ToneGenerator.TONE_DTMF_5,
        '6' to ToneGenerator.TONE_DTMF_6,
        '7' to ToneGenerator.TONE_DTMF_7,
        '8' to ToneGenerator.TONE_DTMF_8,
        '9' to ToneGenerator.TONE_DTMF_9,
        '0' to ToneGenerator.TONE_DTMF_0,
        '*' to ToneGenerator.TONE_DTMF_S,
        '#' to ToneGenerator.TONE_DTMF_P,
    )

private class KeyTones {
    private val generator = runCatching { ToneGenerator(AudioManager.STREAM_DTMF, 70) }.getOrNull()

    fun play(key: Char) {
        TONES[key]?.let { generator?.startTone(it, 120) }
    }

    fun release() {
        generator?.release()
    }
}

/**
 * Papan angka. [onDown] dan [onUp] dipakai saat menelepon supaya nada mengikuti lama tekanan;
 * [onLong] dipanggil saat tombol ditahan.
 */
@Composable
fun Keypad(
    onKey: (Char) -> Unit,
    modifier: Modifier = Modifier,
    onLong: (Char) -> Boolean = { false },
    onDown: (Char) -> Unit = {},
    onUp: () -> Unit = {},
    localTones: Boolean = true,
    keyHeight: Dp = 62.dp,
    keyColor: Color = MaterialTheme.colorScheme.surfaceContainerHigh,
) {
    val tones = remember { KeyTones() }
    DisposableEffect(Unit) { onDispose(tones::release) }
    val view = LocalView.current
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("123", "456", "789", "*0#").forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { key ->
                    Key(
                        key,
                        Modifier.weight(1f).height(keyHeight),
                        keyColor,
                        onDown = {
                            if (localTones && graph.settings.dialTones.value) tones.play(key)
                            if (graph.settings.dialVibrate.value)
                                view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            onDown(key)
                        },
                        onUp = onUp,
                        onTap = { onKey(key) },
                        onLong = { if (!onLong(key)) onKey(key) },
                    )
                }
            }
        }
    }
}

@Composable
private fun Key(
    key: Char,
    modifier: Modifier,
    color: Color,
    onDown: () -> Unit,
    onUp: () -> Unit,
    onTap: () -> Unit,
    onLong: () -> Unit,
) {
    var pressed by remember { mutableStateOf(false) }
    val down by rememberUpdatedState(onDown)
    val up by rememberUpdatedState(onUp)
    val tap by rememberUpdatedState(onTap)
    val long by rememberUpdatedState(onLong)
    val name =
        when (key) {
            '*' -> "bintang"
            '#' -> "pagar"
            else -> key.toString()
        }
    Column(
        modifier
            .clip(RoundedCornerShape(20.dp))
            .background(
                if (pressed) MaterialTheme.colorScheme.primary.copy(alpha = 0.28f) else color
            )
            .semantics(mergeDescendants = true) {
                contentDescription = name
                role = Role.Button
                onClick {
                    tap()
                    true
                }
            }
            .pointerInput(key) {
                detectTapGestures(
                    onPress = {
                        pressed = true
                        down()
                        tryAwaitRelease()
                        up()
                        pressed = false
                    },
                    onTap = { tap() },
                    onLongPress = { long() },
                )
            },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(
            key.toString(),
            style = MaterialTheme.typography.headlineSmall,
            color = LocalContentColor.current,
        )
        val letters = T9.letters(key)
        if (letters.isNotEmpty())
            Text(
                letters,
                style = MaterialTheme.typography.labelSmall,
                color = LocalContentColor.current.copy(alpha = 0.6f),
            )
    }
}
