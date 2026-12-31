package com.mandala.core.speed

import kotlin.math.abs
import kotlin.math.ln
import kotlinx.serialization.Serializable

/**
 * Mengubah hitungan byte menjadi kecepatan. [live] memakai jendela pendek untuk jarum, sedangkan
 * [result] mengabaikan masa pemanasan TCP agar angkanya tidak terlalu rendah.
 */
class SpeedMeter(private val windowMs: Long = 1_000, private val warmupMs: Long = 2_000) {
    private data class Sample(val at: Long, val bytes: Long)

    private val samples = ArrayDeque<Sample>()
    private var first: Sample? = null
    private var warm: Sample? = null
    private var last: Sample? = null

    fun add(atMs: Long, totalBytes: Long) {
        val s = Sample(atMs, totalBytes)
        val f = first ?: s.also { first = it }
        if (warm == null && atMs - f.at >= warmupMs) warm = s
        last = s
        samples.addLast(s)
        while (samples.size > 2 && atMs - samples[1].at >= windowMs) samples.removeFirst()
    }

    val live: Double
        get() = if (samples.size < 2) 0.0 else rate(samples.first(), samples.last())

    val result: Double
        get() {
            val end = last ?: return 0.0
            val w = warm
            val start = if (w != null && end.at - w.at >= 1_000) w else first ?: return 0.0
            return rate(start, end)
        }

    val bytes: Long
        get() = (last?.bytes ?: 0) - (first?.bytes ?: 0)

    private fun rate(a: Sample, b: Sample): Double {
        val ms = b.at - a.at
        return if (ms <= 0) 0.0 else (b.bytes - a.bytes) * 8.0 / 1000 / ms
    }
}

object Latency {
    fun median(values: List<Double>): Double? {
        if (values.isEmpty()) return null
        val s = values.sorted()
        val m = s.size / 2
        return if (s.size % 2 == 1) s[m] else (s[m - 1] + s[m]) / 2
    }

    /** Rata-rata selisih dua ping berurutan (gaya RFC 3550). */
    fun jitter(values: List<Double>): Double? =
        if (values.size < 2) null else values.zipWithNext { a, b -> abs(a - b) }.average()
}

/** Skala jarum logaritmik supaya 5 Mbps dan 500 Mbps sama-sama terbaca. */
object GaugeScale {
    val marks = listOf(0.0, 1.0, 5.0, 10.0, 25.0, 50.0, 100.0, 250.0, 500.0, 1000.0)

    /** Tanda-tanda berjarak sama; di antaranya diinterpolasi logaritmik. */
    fun fraction(mbps: Double): Float {
        val v = mbps.coerceIn(0.0, marks.last())
        val i = marks.indexOfLast { it <= v }.coerceAtMost(marks.size - 2)
        val a = marks[i]
        val b = marks[i + 1]
        val inside = if (a == 0.0) v / b else ln(v / a) / ln(b / a)
        return ((i + inside) / (marks.size - 1)).toFloat().coerceIn(0f, 1f)
    }
}

@Serializable
data class SpeedResult(
    val at: Long,
    val downloadMbps: Double,
    val uploadMbps: Double,
    val pingMs: Double?,
    val jitterMs: Double?,
    val lossPercent: Double?,
    /** Ping saat jaringan penuh; jauh di atas ping biasa berarti antrean router buruk. */
    val loadedPingMs: Double?,
    val server: String,
    val network: String,
    val bytes: Long,
)

data class UseCase(val title: String, val ready: Boolean, val note: String)

object SpeedAdvice {
    fun headline(r: SpeedResult): String =
        when {
            r.downloadMbps >= 100 -> "Internet Anda sangat cepat"
            r.downloadMbps >= 40 -> "Internet Anda cepat"
            r.downloadMbps >= 15 -> "Internet Anda cukup cepat"
            r.downloadMbps >= 5 -> "Internet Anda sedang"
            else -> "Internet Anda lambat"
        }

    fun detail(r: SpeedResult): String =
        when {
            r.downloadMbps >= 100 ->
                "Beberapa perangkat bisa menonton 4K, bermain gim, dan rapat video bersamaan."
            r.downloadMbps >= 40 -> "Beberapa perangkat bisa menonton video HD bersamaan."
            r.downloadMbps >= 15 -> "Satu atau dua perangkat bisa menonton video HD dengan lancar."
            r.downloadMbps >= 5 ->
                "Satu perangkat bisa menonton video HD. Lebih dari itu mungkin tersendat."
            else -> "Cukup untuk pesan dan halaman ringan. Video mungkin tersendat."
        }

    fun uses(r: SpeedResult): List<UseCase> {
        val ping = r.loadedPingMs ?: r.pingMs ?: 999.0
        val idle = r.pingMs ?: 999.0
        return listOf(
            UseCase("Media sosial", r.downloadMbps >= 3, "butuh 3 Mbps"),
            UseCase("Video HD", r.downloadMbps >= 5, "butuh 5 Mbps"),
            UseCase("Video 4K", r.downloadMbps >= 25, "butuh 25 Mbps"),
            UseCase(
                "Rapat video",
                r.downloadMbps >= 4 && r.uploadMbps >= 3 && ping <= 250,
                "butuh unggah 3 Mbps dan ping di bawah 250 ms",
            ),
            UseCase(
                "Gim daring",
                r.downloadMbps >= 3 && idle <= 80 && (r.jitterMs ?: 0.0) <= 30,
                "butuh ping di bawah 80 ms",
            ),
            UseCase("Unggah berkas besar", r.uploadMbps >= 10, "butuh unggah 10 Mbps"),
        )
    }

    /** Penilaian antrean router dari kenaikan ping saat jaringan penuh. */
    fun bufferbloat(r: SpeedResult): String? {
        val extra = (r.loadedPingMs ?: return null) - (r.pingMs ?: return null)
        return when {
            extra < 30 -> "Sangat baik"
            extra < 60 -> "Baik"
            extra < 200 -> "Sedang"
            else -> "Buruk"
        }
    }
}
