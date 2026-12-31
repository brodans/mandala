package com.mandala.net.ui.components

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.mandala.core.speed.GaugeScale
import com.mandala.net.ui.theme.Brand
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

data class Series(
    val name: String,
    val color: Color,
    val values: List<Float?>,
    val bold: Boolean = false,
)

/** Grafik garis waktu nyata. Titik terbaru selalu di tepi kanan. */
@Composable
fun LineChart(
    series: List<Series>,
    range: ClosedFloatingPointRange<Float>,
    marks: List<Float>,
    markLabel: (Float) -> String,
    description: String,
    modifier: Modifier = Modifier,
    capacity: Int = 60,
    height: Dp = 180.dp,
    fill: Boolean = false,
) {
    val measurer = rememberTextMeasurer()
    val grid = MaterialTheme.colorScheme.outlineVariant
    val style =
        MaterialTheme.typography.labelSmall.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
    Canvas(modifier.fillMaxWidth().height(height).semantics { contentDescription = description }) {
        val gutter =
            marks.maxOfOrNull { measurer.measure(markLabel(it), style).size.width }?.toFloat() ?: 0f
        val left = gutter + 8.dp.toPx()
        val top = 6.dp.toPx()
        val h = size.height - top * 2
        val w = size.width - left
        val span = (range.endInclusive - range.start).takeIf { it > 0 } ?: 1f
        fun y(v: Float) = top + h * (1 - (v.coerceIn(range) - range.start) / span)

        marks.forEach { m ->
            drawLine(grid, Offset(left, y(m)), Offset(size.width, y(m)), 1.dp.toPx())
            val t = measurer.measure(markLabel(m), style)
            drawText(
                t,
                topLeft =
                    Offset(
                        gutter - t.size.width,
                        (y(m) - t.size.height / 2).coerceIn(0f, size.height - t.size.height),
                    ),
            )
        }
        series.forEach { s ->
            val step = w / (capacity - 1).coerceAtLeast(1)
            val shown = s.values.takeLast(capacity)
            val offset = capacity - shown.size
            val path = Path()
            var open = false
            var firstX = 0f
            var lastPoint: Offset? = null
            shown.forEachIndexed { i, v ->
                if (v == null) {
                    open = false
                } else {
                    val p = Offset(left + step * (i + offset), y(v))
                    if (open) path.lineTo(p.x, p.y)
                    else {
                        path.moveTo(p.x, p.y)
                        if (lastPoint == null) firstX = p.x
                    }
                    open = true
                    lastPoint = p
                }
            }
            val end = lastPoint ?: return@forEach
            if (fill && shown.none { it == null }) {
                val area =
                    Path().apply {
                        addPath(path)
                        lineTo(end.x, top + h)
                        lineTo(firstX, top + h)
                        close()
                    }
                drawPath(
                    area,
                    Brush.verticalGradient(
                        listOf(s.color.copy(alpha = 0.28f), s.color.copy(alpha = 0f)),
                        top,
                        top + h,
                    ),
                )
            }
            drawPath(
                path,
                s.color,
                style =
                    Stroke(
                        (if (s.bold) 3.dp else 2.dp).toPx(),
                        cap = StrokeCap.Round,
                        join = StrokeJoin.Round,
                    ),
            )
            if (shown.lastOrNull() != null)
                drawCircle(s.color, (if (s.bold) 4.dp else 3.dp).toPx(), end)
        }
    }
}

/** Batang tegak untuk riwayat, dengan nilai tertinggi mengisi tinggi penuh. */
@Composable
fun BarHistory(
    values: List<Pair<Float, Float>>,
    first: Color,
    second: Color,
    description: String,
    modifier: Modifier = Modifier,
    height: Dp = 120.dp,
) {
    val grid = MaterialTheme.colorScheme.outlineVariant
    Canvas(modifier.fillMaxWidth().height(height).semantics { contentDescription = description }) {
        val max = values.maxOfOrNull { maxOf(it.first, it.second) }?.takeIf { it > 0 } ?: 1f
        repeat(4) { i ->
            val y = size.height * i / 3
            drawLine(grid, Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
        }
        if (values.isEmpty()) return@Canvas
        val slot = size.width / values.size
        val bar = min(slot * 0.32f, 12.dp.toPx())
        values.forEachIndexed { i, (a, b) ->
            val x = slot * i + slot / 2
            fun column(v: Float, at: Float, color: Color) {
                val h = (size.height * v / max).coerceAtLeast(if (v > 0) bar / 2 else 0f)
                if (h <= 0) return
                drawLine(
                    color,
                    Offset(at, size.height - bar / 2),
                    Offset(at, (size.height - h + bar / 2).coerceAtMost(size.height - bar / 2)),
                    bar,
                    StrokeCap.Round,
                )
            }
            column(a, x - bar * 0.65f, first)
            column(b, x + bar * 0.65f, second)
        }
    }
}

private const val START = 150f
private const val SWEEP = 240f

/** Speedometer dengan skala logaritmik, dipakai layar tes kecepatan. */
@Composable
fun SpeedGauge(mbps: Double, active: Boolean, colors: List<Color>, modifier: Modifier = Modifier) {
    val measurer = rememberTextMeasurer()
    val style = MaterialTheme.typography.labelMedium
    val needle by
        animateFloatAsState(
            GaugeScale.fraction(mbps),
            spring(dampingRatio = 0.8f, stiffness = Spring.StiffnessLow),
            label = "jarum",
        )
    Canvas(modifier) {
        val stroke = 16.dp.toPx()
        val d = min(size.width, size.height * 1.18f) - stroke
        val center = Offset(size.width / 2, d / 2 + stroke / 2)
        val box = Offset(center.x - d / 2, center.y - d / 2)
        drawArc(
            Color.White.copy(alpha = 0.10f),
            START,
            SWEEP,
            false,
            box,
            Size(d, d),
            style = Stroke(stroke, cap = StrokeCap.Round),
        )
        // Gradasi sapuan dimulai dari titik putus di bawah agar warnanya menyambung.
        rotate(90f, center) {
            val brush =
                Brush.sweepGradient(
                    0f to colors.first(),
                    0.17f to colors.first(),
                    0.5f to colors[colors.size / 2],
                    0.85f to colors.last(),
                    1f to colors.last(),
                    center = center,
                )
            if (needle > 0.002f)
                drawArc(
                    brush,
                    START - 90,
                    SWEEP * needle,
                    false,
                    box,
                    Size(d, d),
                    style = Stroke(stroke, cap = StrokeCap.Round),
                )
        }
        ticks(center, d / 2 - stroke, needle, measurer, style)
        if (active) needle(center, d / 2 - stroke * 2.9f, needle, colors)
    }
}

private fun DrawScope.ticks(
    c: Offset,
    r: Float,
    at: Float,
    measurer: TextMeasurer,
    style: TextStyle,
) {
    val n = GaugeScale.marks.size - 1
    GaugeScale.marks.forEachIndexed { i, v ->
        val f = i.toFloat() / n
        val a = Math.toRadians((START + SWEEP * f).toDouble())
        val color = Color.White.copy(alpha = if (at >= f - 0.005f && at > 0.002f) 0.95f else 0.45f)
        val t = measurer.measure(v.toInt().toString(), style.copy(color = color))
        val p =
            Offset(
                c.x + cos(a).toFloat() * (r - 14.dp.toPx()),
                c.y + sin(a).toFloat() * (r - 14.dp.toPx()),
            )
        drawText(t, topLeft = Offset(p.x - t.size.width / 2, p.y - t.size.height / 2))
    }
}

private fun DrawScope.needle(c: Offset, length: Float, at: Float, colors: List<Color>) {
    val a = Math.toRadians((START + SWEEP * at).toDouble())
    val dir = Offset(cos(a).toFloat(), sin(a).toFloat())
    val side = Offset(-dir.y, dir.x)
    val base = 5.dp.toPx()
    val inner = c + dir * (length * 0.42f)
    val tip = c + dir * length
    val path =
        Path().apply {
            moveTo(inner.x + side.x * base, inner.y + side.y * base)
            lineTo(tip.x + side.x * 1.2f, tip.y + side.y * 1.2f)
            lineTo(tip.x - side.x * 1.2f, tip.y - side.y * 1.2f)
            lineTo(inner.x - side.x * base, inner.y - side.y * base)
            close()
        }
    drawPath(
        path,
        Brush.linearGradient(listOf(Color.White.copy(alpha = 0.05f), colors[1]), inner, tip),
    )
}

/** Busur mutu sinyal dengan nilai di tengahnya. */
@Composable
fun ArcMeter(
    fraction: Float,
    color: Color,
    modifier: Modifier = Modifier,
    track: Color = Color.White.copy(alpha = 0.12f),
    stroke: Dp = 12.dp,
) {
    val shown by
        animateFloatAsState(fraction, spring(stiffness = Spring.StiffnessLow), label = "busur")
    Canvas(modifier) {
        val s = stroke.toPx()
        val d = min(size.width, size.height) - s
        val at = Offset((size.width - d) / 2, (size.height - d) / 2)
        drawArc(track, 135f, 270f, false, at, Size(d, d), style = Stroke(s, cap = StrokeCap.Round))
        if (shown > 0.01f)
            drawArc(
                color,
                135f,
                270f * shown,
                false,
                at,
                Size(d, d),
                style = Stroke(s, cap = StrokeCap.Round),
            )
    }
}

/** Bar sinyal bertingkat seperti di status bar. */
@Composable
fun SignalBars(
    bars: Int,
    color: Color,
    modifier: Modifier = Modifier,
    off: Color = MaterialTheme.colorScheme.outlineVariant,
) {
    Canvas(modifier) {
        val gap = size.width * 0.12f
        val w = (size.width - gap * 3) / 4
        for (i in 0 until 4) {
            val h = size.height * (0.34f + 0.22f * i)
            val x = i * (w + gap) + w / 2
            drawLine(
                if (i < bars) color else off,
                Offset(x, size.height - w / 2),
                Offset(x, size.height - h + w / 2),
                w,
                StrokeCap.Round,
            )
        }
    }
}

data class ChannelShape(
    val label: String,
    val color: Color,
    val low: Float,
    val high: Float,
    val rssi: Int,
    val strong: Boolean,
)

/** Kubah tiap pemancar pada sumbu frekuensi, seperti aplikasi penganalisis Wi-Fi. */
@Composable
fun ChannelChart(
    shapes: List<ChannelShape>,
    range: ClosedFloatingPointRange<Float>,
    ticks: List<Pair<Float, String>>,
    description: String,
    modifier: Modifier = Modifier,
    height: Dp = 260.dp,
) {
    val measurer = rememberTextMeasurer()
    val grid = MaterialTheme.colorScheme.outlineVariant
    val axis =
        MaterialTheme.typography.labelSmall.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
    val sorted = remember(shapes) { shapes.sortedBy { it.strong } }
    Canvas(modifier.fillMaxWidth().height(height).semantics { contentDescription = description }) {
        val left = 30.dp.toPx()
        val bottom = 22.dp.toPx()
        val h = size.height - bottom
        val w = size.width - left
        fun x(f: Float) = left + w * (f - range.start) / (range.endInclusive - range.start)
        fun y(rssi: Float) = h * (1 - ((rssi + 100) / 75f).coerceIn(0f, 1f))

        listOf(-30, -50, -70, -90).forEach { v ->
            drawLine(
                grid,
                Offset(left, y(v.toFloat())),
                Offset(size.width, y(v.toFloat())),
                1.dp.toPx(),
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 8f)),
            )
            val t = measurer.measure("$v", axis)
            drawText(
                t,
                topLeft =
                    Offset(left - t.size.width - 5.dp.toPx(), y(v.toFloat()) - t.size.height / 2),
            )
        }
        drawLine(grid, Offset(left, h), Offset(size.width, h), 1.dp.toPx())
        ticks.forEach { (f, label) ->
            val t = measurer.measure(label, axis)
            drawText(
                t,
                topLeft =
                    Offset(
                        (x(f) - t.size.width / 2).coerceAtMost(size.width - t.size.width),
                        h + 4.dp.toPx(),
                    ),
            )
        }
        sorted.forEach { s ->
            val a = x(s.low)
            val b = x(s.high)
            val top = y(s.rssi.toFloat())
            val lean = (b - a) * 0.22f
            val path =
                Path().apply {
                    moveTo(a, h)
                    cubicTo(a + lean * 0.3f, top, a + lean, top, a + lean * 1.4f, top)
                    lineTo(b - lean * 1.4f, top)
                    cubicTo(b - lean, top, b - lean * 0.3f, top, b, h)
                }
            drawPath(path, s.color.copy(alpha = if (s.strong) 0.30f else 0.12f))
            drawPath(
                path,
                s.color,
                style = Stroke((if (s.strong) 3.dp else 1.5.dp).toPx(), join = StrokeJoin.Round),
            )
        }
        // Label ditulis terakhir, dan dilewati bila akan menimpa label lain.
        val taken = mutableListOf<Pair<Offset, Size>>()
        shapes
            .sortedWith(
                compareByDescending<ChannelShape> { it.strong }.thenByDescending { it.rssi }
            )
            .forEach { s ->
                val t = measurer.measure(s.label.take(18), axis.copy(color = s.color))
                val sz = Size(t.size.width.toFloat(), t.size.height.toFloat())
                val at =
                    Offset(
                        ((x(s.low) + x(s.high)) / 2 - sz.width / 2).coerceIn(
                            left,
                            (size.width - sz.width).coerceAtLeast(left),
                        ),
                        (y(s.rssi.toFloat()) - sz.height - 2.dp.toPx()).coerceAtLeast(0f),
                    )
                val clash = taken.any { (o, z) ->
                    at.x < o.x + z.width &&
                        o.x < at.x + sz.width &&
                        at.y < o.y + z.height &&
                        o.y < at.y + sz.height
                }
                if (!clash) {
                    drawText(t, topLeft = at)
                    taken += at to sz
                }
            }
    }
}

/** Lingkaran radar yang berdenyut, dipakai tombol VPN dan pemindai. */
@Composable
fun PulseRings(progress: Float, color: Color, modifier: Modifier = Modifier, rings: Int = 3) {
    Canvas(modifier) {
        val r = size.minDimension / 2
        repeat(rings) { i ->
            val f = (progress + i.toFloat() / rings) % 1f
            drawCircle(
                color.copy(alpha = (1 - f) * 0.35f),
                r * (0.62f + 0.38f * f),
                style = Stroke(2.dp.toPx()),
            )
        }
    }
}

val brandColors: List<Color>
    get() = Brand.colors
