package com.mandala.core

import com.mandala.core.geo.Geo
import com.mandala.core.geo.GeoPoint
import com.mandala.core.geo.Gpx
import com.mandala.core.geo.Jitter
import com.mandala.core.geo.Places
import com.mandala.core.geo.RouteEnd
import com.mandala.core.geo.RouteWalker
import com.mandala.core.geo.Routing
import com.mandala.core.geo.RoutingException
import com.mandala.core.geo.SpeedRamp
import com.mandala.core.geo.Stick
import kotlin.math.abs
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import kotlin.test.assertTrue

private val Tugu = GeoPoint(-7.245833, 112.737778)
private val Gubeng = GeoPoint(-7.265278, 112.752222)

private fun near(expected: Double, actual: Double, tolerance: Double) =
    assertTrue(abs(expected - actual) <= tolerance, "diharapkan $expected, dapat $actual")

class GeoTest {
    @Test
    fun `jarak dan arah`() {
        near(2685.0, Geo.distance(Tugu, Gubeng), 15.0)
        near(0.0, Geo.bearing(GeoPoint(0.0, 0.0), GeoPoint(1.0, 0.0)), 1e-6)
        near(90.0, Geo.bearing(GeoPoint(0.0, 0.0), GeoPoint(0.0, 1.0)), 1e-6)
        near(-20.0, Geo.turn(10.0, 350.0), 1e-9)
        assertEquals("Tenggara", Geo.windName(135.0))
        assertEquals("Utara", Geo.windName(359.0))
    }

    @Test
    fun `berpindah lalu kembali ke titik semula`() {
        val there = Geo.move(Tugu, 73.0, 1500.0)
        near(1500.0, Geo.distance(Tugu, there), 0.01)
        near(0.0, Geo.distance(Tugu, Geo.move(there, Geo.bearing(there, Tugu), 1500.0)), 0.05)
        near(-179.9, Geo.move(GeoPoint(0.0, 179.9), 90.0, 22_239.0).lng, 0.001)
    }

    @Test
    fun `membaca koordinat dari berbagai bentuk`() {
        val want = GeoPoint(-7.25, 112.75)
        listOf(
                "-7.25, 112.75",
                "-7.25 112.75",
                "geo:-7.25,112.75?z=17",
                "https://www.google.com/maps/@-7.25,112.75,17z",
                "https://maps.google.com/?q=-7.25,112.75",
                "-7,25; 112,75",
            )
            .forEach { assertEquals(want, Geo.parse(it), it) }
        assertNull(Geo.parse("Jalan Pemuda 1"))
        assertNull(Geo.parse("120.0, 500.0"))
        // Titik tempat lebih tepat daripada pusat kamera.
        assertEquals(
            want,
            Geo.parse("https://www.google.com/maps/place/X/@-7.1,112.1,17z/data=!3d-7.25!4d112.75"),
        )
    }
}

class RouteWalkerTest {
    private val line = listOf(GeoPoint(0.0, 0.0), GeoPoint(0.0, 0.01), GeoPoint(0.01, 0.01))

    @Test
    fun `selalu berada di garis dan berhenti di ujung`() {
        val w = RouteWalker(line)
        var moved = 0.0
        var last = w.current()
        while (!last.finished) {
            last = w.advance(17.0)
            moved += 17.0
            assertTrue(abs(last.point.lat) < 1e-9 || abs(last.point.lng - 0.01) < 1e-9)
        }
        assertEquals(line.last(), last.point)
        near(w.length, moved, 17.0)
        near(1.0, w.progress, 1e-9)
    }

    @Test
    fun `arah mengikuti ruas`() {
        val w = RouteWalker(line)
        near(90.0, w.advance(100.0).bearing, 0.01)
        near(0.0, w.advance(1200.0).bearing, 0.01)
    }

    @Test
    fun `berulang dan bolak-balik`() {
        val loop = RouteWalker(line, RouteEnd.LOOP)
        near(50.0, loop.advance(loop.length + 50).traveled, 0.01)

        val bounce = RouteWalker(line, RouteEnd.BOUNCE)
        near(bounce.length - 50, bounce.advance(bounce.length + 50).traveled, 0.01)
        near(180.0, bounce.current().bearing, 0.01)
        near(bounce.length - 150, bounce.advance(100.0).traveled, 0.01)
        near(30.0, bounce.advance(bounce.length - 150 + 30).traveled, 0.01)
        near(90.0, bounce.current().bearing, 0.01)
    }

    @Test
    fun `lompat ke tengah rute`() {
        val w = RouteWalker(line).apply { seek(0.5) }
        near(0.0, Geo.distance(line[1], w.current().point), 5.0)
        assertTrue(w.passed().size >= 2)
    }

    @Test
    fun `satu titik ditolak`() {
        assertFailsWith<IllegalArgumentException> { RouteWalker(listOf(Tugu, Tugu)) }
    }
}

class MotionTest {
    @Test
    fun `tuas joystick`() {
        near(0.0, Stick(0f, -1f).bearing, 1e-6)
        near(90.0, Stick(1f, 0f).bearing, 1e-6)
        near(180.0, Stick(0f, 1f).bearing, 1e-6)
        near(270.0, Stick(-1f, 0f).bearing, 1e-6)
        assertTrue(Stick(0.05f, 0.05f).idle)
        near(1.0, Stick(1f, 1f).strength, 1e-9)
    }

    @Test
    fun `kecepatan naik bertahap`() {
        val r = SpeedRamp()
        val first = r.toward(16.0, 0.5)
        assertTrue(first in 0.5..8.0)
        repeat(20) { r.toward(16.0, 0.5) }
        assertEquals(16.0, r.speed)
        repeat(20) { r.toward(0.0, 0.5) }
        assertEquals(0.0, r.speed)
    }

    @Test
    fun `getaran tidak pernah menjauh`() {
        val j = Jitter(3.0, Random(7))
        repeat(2_000) { assertTrue(Geo.distance(Tugu, j.apply(Tugu)) <= 3.0 * 1.5) }
        assertEquals(Tugu, Jitter(0.0).apply(Tugu))
    }
}

class RoutingTest {
    @Test
    fun `polyline bolak-balik`() {
        assertEquals(
            listOf(GeoPoint(38.5, -120.2), GeoPoint(40.7, -120.95), GeoPoint(43.252, -126.453)),
            Routing.decode("_p~iF~ps|U_ulLnnqC_mqNvxq`@", 1e5),
        )
        val points = listOf(Tugu, Gubeng, GeoPoint(-7.3, 112.7))
        assertEquals(points, Routing.decode(Routing.encode(points, 1e6), 1e6))
    }

    @Test
    fun `membaca jawaban OSRM`() {
        val line = Routing.encode(listOf(Tugu, Gubeng), 1e6).replace("\\", "\\\\")
        val body =
            """{"code":"Ok","routes":[{"geometry":"$line","distance":3100.5,"duration":420,
            "legs":[{"summary":"Jalan Pemuda","steps":[
            {"distance":3100.5,"name":"Jalan Pemuda","maneuver":{"type":"turn","modifier":"left","location":[112.7,-7.2]}},
            {"distance":0,"name":"","maneuver":{"type":"arrive","location":[112.75,-7.26]}}]}]}]}"""
        val r = Routing.parse(body).single()
        assertEquals(2, r.points.size)
        assertEquals("Jalan Pemuda", r.summary)
        assertEquals(
            listOf("Belok kiri ke Jalan Pemuda", "Tiba di tujuan"),
            r.steps.map { it.text },
        )
    }

    @Test
    fun `kesalahan dijelaskan`() {
        assertEquals(
            "Tidak ada jalan yang menghubungkan titik-titik ini",
            assertFailsWith<RoutingException> { Routing.parse("""{"code":"NoRoute"}""") }.message,
        )
        assertFailsWith<RoutingException> { Routing.parse("<html>") }
    }

    @Test
    fun `hasil pencarian tempat`() {
        val p =
            Places.parseSearch(
                    """[{"lat":"-7.25","lon":"112.75","name":"Balai Kota","display_name":"Balai Kota, Surabaya, Indonesia"}]"""
                )
                .single()
        assertEquals("Balai Kota", p.name)
        assertEquals("Surabaya, Indonesia", p.address)
    }

    @Test
    fun `GPX bolak-balik`() {
        val t = Gpx.read(Gpx.write("Pagi & sore", listOf(Tugu, Gubeng)))
        assertEquals("Pagi & sore", t.name)
        assertEquals(listOf(Tugu, Gubeng), t.points)
        assertFailsWith<IllegalArgumentException> { Gpx.read("bukan xml") }
        assertFailsWith<IllegalArgumentException> { Gpx.read("<!DOCTYPE x><gpx/>") }
    }
}
