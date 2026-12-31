package com.mandala.core.geo

import kotlin.math.PI
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlinx.serialization.Serializable

@Serializable
data class GeoPoint(val lat: Double, val lng: Double) {
    val valid: Boolean
        get() = lat in -90.0..90.0 && lng in -180.0..180.0
}

object Geo {
    const val EARTH_RADIUS = 6_371_008.8

    private fun rad(v: Double) = v * PI / 180

    private fun deg(v: Double) = v * 180 / PI

    /** Jarak lingkaran besar dalam meter. */
    fun distance(a: GeoPoint, b: GeoPoint): Double {
        val dLat = rad(b.lat - a.lat)
        val dLng = rad(b.lng - a.lng)
        val h = sin(dLat / 2).pow(2) + cos(rad(a.lat)) * cos(rad(b.lat)) * sin(dLng / 2).pow(2)
        return 2 * EARTH_RADIUS * asin(min(1.0, sqrt(h)))
    }

    /** Arah awal dari [a] ke [b], 0 sampai 360 derajat searah jarum jam dari utara. */
    fun bearing(a: GeoPoint, b: GeoPoint): Double {
        val dLng = rad(b.lng - a.lng)
        val y = sin(dLng) * cos(rad(b.lat))
        val x = cos(rad(a.lat)) * sin(rad(b.lat)) - sin(rad(a.lat)) * cos(rad(b.lat)) * cos(dLng)
        return (deg(atan2(y, x)) + 360) % 360
    }

    /** Titik sejauh [meters] dari [from] ke arah [bearing]. */
    fun move(from: GeoPoint, bearing: Double, meters: Double): GeoPoint {
        val d = meters / EARTH_RADIUS
        val b = rad(bearing)
        val lat1 = rad(from.lat)
        val lat2 = asin(sin(lat1) * cos(d) + cos(lat1) * sin(d) * cos(b))
        val lng2 =
            rad(from.lng) + atan2(sin(b) * sin(d) * cos(lat1), cos(d) - sin(lat1) * sin(lat2))
        return GeoPoint(deg(lat2).coerceIn(-90.0, 90.0), wrapLng(deg(lng2)))
    }

    fun wrapLng(lng: Double): Double = ((lng + 540) % 360 + 360) % 360 - 180

    /** Cukup teliti untuk ruas jalan yang pendek. */
    fun between(a: GeoPoint, b: GeoPoint, fraction: Double): GeoPoint {
        val f = fraction.coerceIn(0.0, 1.0)
        return GeoPoint(a.lat + (b.lat - a.lat) * f, a.lng + (b.lng - a.lng) * f)
    }

    fun length(points: List<GeoPoint>): Double =
        points.zipWithNext().sumOf { (a, b) -> distance(a, b) }

    /** Selisih arah terpendek, -180 sampai 180. */
    fun turn(from: Double, to: Double): Double = ((to - from + 540) % 360 + 360) % 360 - 180

    private val winds =
        listOf(
            "Utara",
            "Timur laut",
            "Timur",
            "Tenggara",
            "Selatan",
            "Barat daya",
            "Barat",
            "Barat laut",
        )

    fun windName(bearing: Double): String =
        winds[(((bearing % 360 + 360) % 360 + 22.5) / 45).toInt() % 8]

    /** Membaca "-7.25, 112.75", tautan Google Maps, geo:, atau koordinat dengan koma desimal. */
    fun parse(text: String): GeoPoint? {
        val t = text.trim()
        val patterns =
            listOf(
                Regex("""!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)"""),
                Regex(
                    """[?&](?:q|query|ll|destination)=(?:loc:)?(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)"""
                ),
                Regex("""@(-?\d+\.\d+),(-?\d+\.\d+)"""),
                Regex("""^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)"""),
                Regex("""^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$"""),
            )
        for (p in patterns) {
            val m = p.find(t) ?: continue
            val point = GeoPoint(m.groupValues[1].toDouble(), m.groupValues[2].toDouble())
            if (point.valid) return point
        }
        val comma = Regex("""^(-?\d+),(\d+)\s*[; ]\s*(-?\d+),(\d+)$""").find(t) ?: return null
        val (a, b, c, d) = comma.destructured
        return GeoPoint("$a.$b".toDouble(), "$c.$d".toDouble()).takeIf { it.valid }
    }
}

/** Kotak pembatas untuk mengarahkan kamera peta. */
data class GeoBounds(val south: Double, val west: Double, val north: Double, val east: Double) {
    companion object {
        fun of(points: List<GeoPoint>): GeoBounds? =
            if (points.isEmpty()) null
            else
                GeoBounds(
                    points.minOf { it.lat },
                    points.minOf { it.lng },
                    points.maxOf { it.lat },
                    points.maxOf { it.lng },
                )
    }
}
