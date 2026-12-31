package com.mandala.core.wifi

import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.pow

enum class WifiBand(val label: String, val ghz: String) {
    GHZ_2("2,4 GHz", "2.4"),
    GHZ_5("5 GHz", "5"),
    GHZ_6("6 GHz", "6"),
}

/** Satu pemancar dari hasil pindai. */
data class AccessPoint(
    val ssid: String,
    val bssid: String,
    val rssi: Int,
    val frequency: Int,
    val widthMhz: Int = 20,
    val center: Int = frequency,
    val security: Security = Security.OPEN,
    val wps: Boolean = false,
    val standard: String = "",
    val vendor: String? = null,
    val connected: Boolean = false,
    val stations: Int? = null,
    val utilization: Int? = null,
    val country: String? = null,
    val capabilities: String = "",
    val seenAt: Long = 0,
) {
    val band: WifiBand
        get() = WifiMath.band(frequency)

    val channel: Int
        get() = WifiMath.channel(frequency)

    val hidden: Boolean
        get() = ssid.isBlank()

    val title: String
        get() = ssid.ifBlank { "Jaringan tersembunyi" }

    /** Rentang frekuensi yang benar-benar ditempati. */
    val span: IntRange
        get() = (center - widthMhz / 2)..(center + widthMhz / 2)
}

object WifiMath {
    fun band(mhz: Int): WifiBand =
        when {
            mhz < 3000 -> WifiBand.GHZ_2
            mhz < 5925 -> WifiBand.GHZ_5
            else -> WifiBand.GHZ_6
        }

    fun channel(mhz: Int): Int =
        when {
            mhz == 2484 -> 14
            mhz in 2412..2472 -> (mhz - 2407) / 5
            mhz in 5150..5895 -> (mhz - 5000) / 5
            mhz == 5935 -> 2
            mhz in 5945..7125 -> (mhz - 5950) / 5
            else -> 0
        }

    fun frequency(channel: Int, band: WifiBand): Int =
        when (band) {
            WifiBand.GHZ_2 -> if (channel == 14) 2484 else 2407 + channel * 5
            WifiBand.GHZ_5 -> 5000 + channel * 5
            WifiBand.GHZ_6 -> 5950 + channel * 5
        }

    /** Kanal radar yang boleh ditinggalkan router sewaktu-waktu. */
    fun dfs(channel: Int, band: WifiBand): Boolean = band == WifiBand.GHZ_5 && channel in 52..144

    /**
     * Perkiraan jarak dengan model redaman log-jarak. Tembok membuat hasil lebih jauh dari
     * kenyataan, jadi nilainya hanya kisaran.
     */
    fun distance(rssi: Int, mhz: Int): Double {
        val oneMeter = 20 * log10(mhz.toDouble()) - 27.55
        val exponent = 2.8
        return 10.0.pow((20 - oneMeter - rssi) / (10 * exponent)).coerceIn(0.3, 300.0)
    }

    /** Kecepatan teori tertinggi tiap standar, sebagai keterangan. */
    fun generation(standard: Int): String =
        when (standard) {
            4 -> "Wi-Fi 4 (n)"
            5 -> "Wi-Fi 5 (ac)"
            6 -> "Wi-Fi 6 (ax)"
            7 -> "WiGig (ad)"
            8 -> "Wi-Fi 7 (be)"
            1 -> "Wi-Fi lama (a/b/g)"
            else -> ""
        }
}

data class ChannelScore(
    val channel: Int,
    val band: WifiBand,
    val score: Int,
    val sharing: Int,
    val overlapping: Int,
    val dfs: Boolean,
) {
    val label: String
        get() =
            when {
                score >= 85 -> "Sangat lengang"
                score >= 65 -> "Lengang"
                score >= 40 -> "Cukup ramai"
                else -> "Padat"
            }
}

/** Menilai kanal dari tumpang tindih frekuensi dan kekuatan pemancar tetangga. */
object ChannelAdvisor {
    private val candidates =
        mapOf(
            WifiBand.GHZ_2 to (1..13).toList(),
            WifiBand.GHZ_5 to listOf(36, 40, 44, 48, 52, 56, 60, 64, 149, 153, 157, 161, 165),
            WifiBand.GHZ_6 to (1..93 step 4).toList(),
        )

    /** Kanal 2,4 GHz yang tidak saling menindih. */
    val clean24 = setOf(1, 6, 11)

    fun rate(
        points: List<AccessPoint>,
        band: WifiBand,
        ignore: String? = null,
    ): List<ChannelScore> {
        val others = points.filter { it.band == band && it.bssid != ignore }
        return candidates.getValue(band).map { ch ->
            val center = WifiMath.frequency(ch, band)
            val span = (center - 10)..(center + 10)
            var load = 0.0
            var same = 0
            var over = 0
            others.forEach { ap ->
                val shared = overlap(span, ap.span)
                if (shared > 0) {
                    if (ap.channel == ch) same++ else over++
                    // Tumpang tindih sebagian lebih merusak daripada berbagi kanal persis.
                    val weight = if (ap.channel == ch) 1.0 else 1.25
                    val strength = ((ap.rssi + 95) / 50.0).coerceIn(0.05, 1.0)
                    val busy = ap.utilization?.let { 0.6 + it / 255.0 } ?: 1.0
                    load += weight * strength * busy * shared / 20.0
                }
            }
            val penalty = if (WifiMath.dfs(ch, band)) 6 else 0
            val score = (100 / (1 + load * 0.55) - penalty).toInt().coerceIn(0, 100)
            ChannelScore(ch, band, score, same, over, WifiMath.dfs(ch, band))
        }
    }

    /** Pada 2,4 GHz hanya 1, 6, dan 11 yang disarankan agar tidak mengganggu tetangga. */
    fun best(
        points: List<AccessPoint>,
        band: WifiBand,
        ignore: String? = null,
    ): List<ChannelScore> =
        rate(points, band, ignore)
            .filter { band != WifiBand.GHZ_2 || it.channel in clean24 }
            .sortedWith(
                compareByDescending<ChannelScore> { it.score }
                    .thenBy { it.dfs }
                    .thenBy { it.channel }
            )
            .take(3)

    private fun overlap(a: IntRange, b: IntRange): Int =
        (minOf(a.last, b.last) - maxOf(a.first, b.first)).coerceAtLeast(0)
}

/** Riwayat kekuatan tiap pemancar untuk grafik waktu. */
class RssiHistory(private val limit: Int = 60) {
    private val series = LinkedHashMap<String, ArrayDeque<Int?>>()
    private var length = 0

    fun add(points: List<AccessPoint>) {
        val now = points.associateBy { it.bssid }
        length = minOf(limit, length + 1)
        now.keys.forEach { id ->
            series.getOrPut(id) {
                ArrayDeque<Int?>().apply { repeat(length - 1) { addLast(null) } }
            }
        }
        val dead = mutableListOf<String>()
        series.forEach { (id, values) ->
            values.addLast(now[id]?.rssi)
            while (values.size > limit) values.removeFirst()
            if (values.all { it == null }) dead += id
        }
        dead.forEach(series::remove)
    }

    fun of(bssid: String): List<Int?> = series[bssid]?.toList().orEmpty()

    fun all(): Map<String, List<Int?>> = series.mapValues { it.value.toList() }

    /** Selisih rata-rata antarpindai; kecil berarti stabil. */
    fun wobble(bssid: String): Double {
        val v = of(bssid).filterNotNull()
        return if (v.size < 2) 0.0 else v.zipWithNext { a, b -> abs(a - b) }.average()
    }
}
