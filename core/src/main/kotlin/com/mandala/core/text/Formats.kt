package com.mandala.core.text

import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

/** Semua angka ditampilkan dengan kaidah Indonesia: koma untuk desimal, titik untuk ribuan. */
object Formats {
    private val locale: Locale = Locale.forLanguageTag("id-ID")

    fun decimal(value: Double, digits: Int = 1): String =
        if (value.isNaN() || value.isInfinite()) "–"
        else String.format(locale, "%.${digits}f", value)

    fun whole(value: Long): String = String.format(locale, "%,d", value)

    fun bytes(value: Long): String {
        val units = listOf("B", "KB", "MB", "GB", "TB")
        var size = value.coerceAtLeast(0).toDouble()
        var unit = 0
        while (size >= 1024 && unit < units.lastIndex) {
            size /= 1024
            unit++
        }
        val digits = if (unit == 0 || size >= 100) 0 else if (size >= 10) 1 else 2
        return "${decimal(size, digits)} ${units[unit]}"
    }

    fun bytesPerSecond(value: Long): String = "${bytes(value)}/dtk"

    /** Kecepatan selalu dalam Mbps, sebab itu satuan yang dijual operator. */
    fun mbps(value: Double): String =
        when {
            value.isNaN() || value < 0 -> "–"
            value >= 100 -> decimal(value, 0)
            value >= 10 -> decimal(value, 1)
            else -> decimal(value, 2)
        }

    fun meters(value: Double): String =
        when {
            value.isNaN() -> "–"
            value < 1_000 -> "${value.roundToInt()} m"
            value < 100_000 -> "${decimal(value / 1_000, 1)} km"
            else -> "${decimal(value / 1_000, 0)} km"
        }

    /** 65 menjadi "01:05", 3.725 menjadi "1:02:05". */
    fun clock(seconds: Long): String {
        val s = seconds.coerceAtLeast(0)
        val h = s / 3600
        val m = s % 3600 / 60
        val r = s % 60
        return if (h > 0) String.format(Locale.ROOT, "%d:%02d:%02d", h, m, r)
        else String.format(Locale.ROOT, "%02d:%02d", m, r)
    }

    /** Durasi dalam kata, misalnya "2 jam 5 mnt". */
    fun duration(seconds: Long): String {
        val s = seconds.coerceAtLeast(0)
        val d = s / 86_400
        val h = s % 86_400 / 3600
        val m = s % 3600 / 60
        return when {
            d > 0 -> "$d hari $h jam"
            h > 0 -> "$h jam $m mnt"
            m > 0 -> "$m mnt ${s % 60} dtk"
            else -> "$s dtk"
        }
    }

    /** Waktu relatif singkat untuk daftar riwayat. */
    fun ago(thenMs: Long, nowMs: Long): String {
        val s = (nowMs - thenMs) / 1000
        return when {
            s < 60 -> "Baru saja"
            s < 3600 -> "${s / 60} mnt lalu"
            s < 86_400 -> "${s / 3600} jam lalu"
            s < 7 * 86_400 -> "${s / 86_400} hari lalu"
            else -> "${s / (7 * 86_400)} minggu lalu"
        }
    }

    fun coordinate(lat: Double, lng: Double): String =
        String.format(Locale.ROOT, "%.6f, %.6f", lat, lng)

    /** Derajat, menit, detik untuk layar detail lokasi. */
    fun dms(lat: Double, lng: Double): String {
        fun part(v: Double, positive: String, negative: String): String {
            val a = abs(v)
            val d = a.toInt()
            val m = ((a - d) * 60).toInt()
            val s = (a - d - m / 60.0) * 3600
            return "$d°$m'${decimal(s, 1)}\" ${if (v >= 0) positive else negative}"
        }
        return part(lat, "LU", "LS") + "  " + part(lng, "BT", "BB")
    }

    fun percent(fraction: Double): String = "${(fraction * 100).roundToInt()}%"

    fun hertz(khz: Long): String =
        if (khz >= 1_000_000) "${decimal(khz / 1_000_000.0, 2)} GHz" else "${khz / 1000} MHz"
}
