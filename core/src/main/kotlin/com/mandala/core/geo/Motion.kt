package com.mandala.core.geo

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.min
import kotlin.random.Random

enum class TravelMode(val label: String, val kmh: Double, val profile: String) {
    WALK("Jalan kaki", 5.0, "foot"),
    RUN("Lari", 11.0, "foot"),
    BIKE("Sepeda", 18.0, "bike"),
    MOTOR("Motor", 40.0, "driving"),
    CAR("Mobil", 60.0, "driving"),
    TOLL("Tol", 90.0, "driving"),
}

/** Posisi tuas joystick, masing-masing -1 sampai 1. Sumbu y positif ke bawah seperti layar. */
data class Stick(val x: Float, val y: Float) {
    val strength: Double
        get() = min(1.0, hypot(x.toDouble(), y.toDouble()))

    /** Arah kompas: atas = utara. */
    val bearing: Double
        get() = (atan2(x.toDouble(), -y.toDouble()) * 180 / PI + 360) % 360

    val idle: Boolean
        get() = strength < DEAD_ZONE

    companion object {
        const val DEAD_ZONE = 0.12
        val Center = Stick(0f, 0f)
    }
}

/**
 * Menghaluskan kecepatan supaya aplikasi peta melihat gerak yang wajar, bukan lompatan dari nol ke
 * kecepatan penuh.
 */
class SpeedRamp(private val metersPerSecond2: Double = 2.5) {
    var speed = 0.0
        private set

    fun toward(target: Double, seconds: Double): Double {
        val step = metersPerSecond2 * (1 + target / 12) * seconds
        speed =
            if (abs(target - speed) <= step) target else speed + if (target > speed) step else -step
        return speed
    }

    fun reset() {
        speed = 0.0
    }
}

/** Getaran kecil seperti GPS sungguhan. Penyimpangan ditarik kembali agar tidak menjauh. */
class Jitter(private val maxMeters: Double, private val random: Random = Random.Default) {
    private var north = 0.0
    private var east = 0.0

    fun apply(point: GeoPoint): GeoPoint {
        if (maxMeters <= 0) return point
        north =
            (north * 0.85 + (random.nextDouble() - 0.5) * maxMeters * 0.5).coerceIn(
                -maxMeters,
                maxMeters,
            )
        east =
            (east * 0.85 + (random.nextDouble() - 0.5) * maxMeters * 0.5).coerceIn(
                -maxMeters,
                maxMeters,
            )
        val d = hypot(north, east)
        return if (d == 0.0) point
        else Geo.move(point, (atan2(east, north) * 180 / PI + 360) % 360, d)
    }
}
