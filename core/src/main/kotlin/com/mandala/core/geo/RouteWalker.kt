package com.mandala.core.geo

enum class RouteEnd(val label: String) {
    STOP("Berhenti di tujuan"),
    LOOP("Ulangi dari awal"),
    BOUNCE("Bolak-balik"),
}

data class RouteFix(
    val point: GeoPoint,
    val bearing: Double,
    val traveled: Double,
    val finished: Boolean,
    val segment: Int,
)

/**
 * Berjalan di sepanjang garis rute. Posisi disimpan sebagai jarak dari awal, sehingga perubahan
 * kecepatan atau jeda tidak menggeser titik keluar dari jalan.
 */
class RouteWalker(points: List<GeoPoint>, var end: RouteEnd = RouteEnd.STOP) {
    val points: List<GeoPoint> = points.filterIndexed { i, p -> i == 0 || p != points[i - 1] }
    private val marks = DoubleArray(this.points.size)
    val length: Double

    /** Jarak dari awal rute dalam meter. */
    var offset = 0.0
        private set

    private var forward = true

    init {
        require(this.points.size >= 2) { "Rute butuh sedikitnya dua titik" }
        for (i in 1 until this.points.size) marks[i] =
            marks[i - 1] + Geo.distance(this.points[i - 1], this.points[i])
        length = marks.last()
    }

    val progress: Double
        get() = if (length == 0.0) 1.0 else offset / length

    fun seek(fraction: Double) {
        offset = length * fraction.coerceIn(0.0, 1.0)
    }

    fun current(): RouteFix = fix(false)

    fun advance(meters: Double): RouteFix {
        if (length == 0.0) return fix(true)
        var next = offset + if (forward) meters else -meters
        var finished = false
        when (end) {
            RouteEnd.STOP ->
                if (next >= length) {
                    next = length
                    finished = true
                }
            RouteEnd.LOOP -> next = next.mod(length)
            RouteEnd.BOUNCE -> {
                // Dilipat ke rentang 0..2L agar langkah yang melewati ujung tetap tepat.
                val folded =
                    (if (forward) offset + meters else 2 * length - offset + meters).mod(2 * length)
                forward = folded <= length
                next = if (forward) folded else 2 * length - folded
            }
        }
        offset = next
        return fix(finished)
    }

    private fun fix(finished: Boolean): RouteFix {
        val i = segmentAt(offset)
        val a = points[i]
        val b = points[i + 1]
        val span = marks[i + 1] - marks[i]
        val point = Geo.between(a, b, if (span == 0.0) 0.0 else (offset - marks[i]) / span)
        val ahead = Geo.bearing(a, b)
        val bearing = if (forward) ahead else (ahead + 180) % 360
        return RouteFix(point, bearing, offset, finished, i)
    }

    private fun segmentAt(distance: Double): Int {
        val found = marks.binarySearch(distance)
        val i = if (found >= 0) found else -found - 2
        return i.coerceIn(0, points.size - 2)
    }

    /** Bagian yang sudah dilewati, untuk diwarnai berbeda di peta. */
    fun passed(): List<GeoPoint> {
        val i = segmentAt(offset)
        return points.subList(0, i + 1) + current().point
    }
}
