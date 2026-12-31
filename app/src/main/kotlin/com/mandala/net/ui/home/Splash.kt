package com.mandala.net.ui.home

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.mandala.net.R
import com.mandala.net.ui.theme.Brand
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch

/**
 * Lanjutan layar pembuka sistem. Logo tetap di titik yang sama, lalu cincin mandala mengembang,
 * nama aplikasi muncul, dan semuanya larut ke beranda. Ketuk untuk melewati.
 */
@Composable
fun SplashOverlay(onDone: () -> Unit) {
    val bloom = remember { Animatable(0f) }
    val name = remember { Animatable(0f) }
    val leave = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        coroutineScope {
            launch { bloom.animateTo(1f, tween(1_100, easing = FastOutSlowInEasing)) }
            launch { name.animateTo(1f, tween(500, delayMillis = 250, easing = LinearEasing)) }
        }
        leave.animateTo(1f, tween(320, easing = FastOutSlowInEasing))
        onDone()
    }
    Box(
        Modifier.fillMaxSize()
            .alpha(1f - leave.value)
            .background(Brand.Ink)
            .clickable(
                remember { MutableInteractionSource() },
                null,
                onClickLabel = "Lewati",
                onClick = onDone,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Petals(bloom.value, Modifier.fillMaxSize())
        Image(
            painterResource(R.drawable.logo_mandala),
            null,
            // Mulai sebesar ikon pembuka sistem supaya pergantiannya tidak melompat.
            Modifier.size(128.dp)
                .scale(SYSTEM_SCALE + (1f - SYSTEM_SCALE) * bloom.value + leave.value * 0.25f),
        )
        Column(
            Modifier.align(Alignment.BottomCenter).padding(bottom = 96.dp).alpha(name.value),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                buildAnnotatedString {
                    withStyle(SpanStyle(brush = Brush.horizontalGradient(Brand.colors))) {
                        append("Mandala")
                    }
                },
                style = MaterialTheme.typography.headlineLarge,
            )
            Text(
                "Telepon, jaringan, dan lokasi",
                style = MaterialTheme.typography.bodyMedium,
                color = Color.White.copy(alpha = 0.7f),
            )
        }
    }
}

/** Ukuran logo pada layar pembuka sistem (184 dp) dibanding di sini (128 dp). */
private const val SYSTEM_SCALE = 184f / 128f

/** Cincin kelopak yang mengembang dari logo. */
@Composable
private fun Petals(progress: Float, modifier: Modifier) {
    Canvas(modifier) {
        val c = Offset(size.width / 2, size.height / 2)
        for (ring in 0 until 3) {
            val f = ((progress - ring * 0.14f) / 0.72f).coerceIn(0f, 1f)
            if (f <= 0f) continue
            val color = Brand.colors[ring]
            val radius = (72.dp.toPx() + ring * 34.dp.toPx()) * (0.7f + 0.5f * f)
            val fade = (1f - f * 0.75f) * 0.9f
            val count = 8 + ring * 4
            for (i in 0 until count) {
                val a = 2 * PI * i / count + ring * PI / count + f * 0.35
                val p = Offset(c.x + cos(a).toFloat() * radius, c.y + sin(a).toFloat() * radius)
                drawCircle(color.copy(alpha = fade), (4 - ring).dp.toPx() * (1.2f - 0.5f * f), p)
            }
            drawCircle(color.copy(alpha = fade * 0.45f), radius, c, style = Stroke(1.5.dp.toPx()))
        }
    }
}
