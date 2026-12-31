package com.mandala.net

import android.annotation.SuppressLint
import android.location.LocationListener
import android.location.LocationManager
import android.os.Looper
import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.Tasks
import com.mandala.core.firewall.AppRule
import com.mandala.core.firewall.FirewallProfile
import com.mandala.core.geo.Geo
import com.mandala.core.geo.GeoPoint
import com.mandala.core.geo.Stick
import com.mandala.core.geo.TravelMode
import com.mandala.net.data.SpeedPhase
import com.mandala.net.service.VpnStatus
import com.mandala.net.ui.Screen
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** Menjalankan fitur dengan layanan Android, modem emulator, dan server sungguhan. */
@RunWith(AndroidJUnit4::class)
class RealTest {
    private val s = Stage

    @Before
    fun prepare() {
        graph.settings.onboarded.value = true
        s.open(Screen.HOME)
    }

    @After
    fun tidy() {
        graph.mock.stop()
        graph.speed.stop()
        graph.firewall.stop()
        graph.vpn.disconnect()
        SystemClock.sleep(1_500)
    }

    /** Membuka internet dari UID paket uji, yaitu aplikasi lain menurut Android. */
    private fun other(url: String): android.os.Bundle =
        s.context.contentResolver.call(
            android.net.Uri.parse("content://com.mandala.net.test.probe"),
            "buka",
            url,
            null,
        )!!

    private fun probe() = other("https://www.gstatic.com/generate_204").getInt("kode")

    private fun address() = other("https://api.ipify.org").getString("isi").orEmpty()

    @SuppressLint("MissingPermission")
    @Test
    fun joystickMovesEveryApp() {
        s.open(Screen.LOCATION)
        val monas = GeoPoint(-6.175392, 106.827153)
        graph.settings.jitter.value = false
        graph.settings.speedKmh.value = 60
        assertNull(graph.mock.start(monas))
        val manager = s.context.getSystemService(LocationManager::class.java)
        val seen = java.util.Collections.synchronizedList(mutableListOf<GeoPoint>())
        val listener = LocationListener { seen += GeoPoint(it.latitude, it.longitude) }
        manager.requestLocationUpdates(
            LocationManager.GPS_PROVIDER,
            0,
            0f,
            listener,
            Looper.getMainLooper(),
        )
        s.until("GPS memakai titik simulasi", 15_000) {
            seen.lastOrNull()?.let { Geo.distance(it, monas) < 5 } == true
        }
        graph.mock.stick = Stick(0f, -1f)
        SystemClock.sleep(3_000)
        s.shot("lokasi-joystick")
        // Google Maps membaca lokasi saat Mandala tidak tampil.
        s.device.pressHome()
        SystemClock.sleep(6_000)
        s.shot("lokasi-mengambang")
        graph.mock.stick = Stick.Center
        val end = seen.last()
        val moved = Geo.distance(monas, end)
        s.note("joystick: ${seen.size} titik, bergeser $moved meter")
        assertTrue("Hanya bergeser $moved meter", moved > 80)
        assertTrue("Tidak ke utara", end.lat > monas.lat)
        val fused =
            Tasks.await(
                LocationServices.getFusedLocationProviderClient(s.context)
                    .getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, null),
                15,
                TimeUnit.SECONDS,
            )
        assertNotNull("Fused Location kosong", fused)
        assertTrue(
            "Fused Location berbeda",
            Geo.distance(GeoPoint(fused.latitude, fused.longitude), graph.mock.flow.value.point!!) <
                30,
        )
        manager.removeUpdates(listener)
    }

    @Test
    fun routeFollowsRoads() {
        s.open(Screen.LOCATION)
        val from = GeoPoint(-6.175392, 106.827153)
        val to = GeoPoint(-6.195000, 106.823000)
        val routes = runBlocking { graph.places.route(listOf(from, to), TravelMode.MOTOR) }
        val path = routes.first().points
        s.note("rute: ${routes.size} pilihan, ${routes.first().meters} m, ${path.size} titik")
        assertTrue(path.size > 20)
        graph.settings.speedKmh.value = 90
        assertNull(graph.mock.follow(path))
        SystemClock.sleep(9_000)
        s.shot("lokasi-rute")
        val v = graph.mock.flow.value
        val nearest =
            path.zipWithNext().minOf { (a, b) ->
                Geo.distance(a, v.point!!) + Geo.distance(v.point!!, b) - Geo.distance(a, b)
            }
        assertTrue("Keluar dari jalan $nearest m", nearest < 3)
        assertTrue(v.progress > 0.02)
        val found = runBlocking { graph.places.search("Bundaran HI", from) }
        assertTrue("Pencarian kosong", found.isNotEmpty())
    }

    @Test
    fun speedTestIsReal() {
        s.open(Screen.SPEED)
        graph.speed.start()
        s.until("unduhan berjalan", 40_000) {
            graph.speed.flow.value.phase == SpeedPhase.DOWNLOAD &&
                graph.speed.flow.value.liveMbps > 0
        }
        SystemClock.sleep(3_000)
        s.shot("tes-unduh")
        s.until("tes selesai", 60_000) { !graph.speed.flow.value.running }
        val v = graph.speed.flow.value
        s.note(
            "tes kecepatan: ${v.server} unduh ${v.downloadMbps} unggah ${v.uploadMbps} ping ${v.pingMs} masalah ${v.problem}"
        )
        assertEquals(SpeedPhase.DONE, v.phase)
        assertTrue(v.downloadMbps!! > 1 && v.uploadMbps!! > 0.5)
        SystemClock.sleep(1_000)
        s.shot("tes-hasil")
    }

    @Test
    fun firewallBlocksOnlyChosenApp() {
        assertEquals(204, probe())
        graph.settings.firewallProfiles.value =
            listOf(
                FirewallProfile(
                    "Uji",
                    mapOf(
                        "com.mandala.net.test" to
                            AppRule(wifi = true, mobile = true, background = false)
                    ),
                )
            )
        graph.settings.firewallProfile.value = 0
        s.open(Screen.FIREWALL)
        graph.firewall.start()
        s.until("firewall menyala", 15_000) { graph.firewall.flow.value.running }
        SystemClock.sleep(1_500)
        assertEquals("Aplikasi yang diblokir masih tersambung", 0, probe())
        val mine = runBlocking { graph.places.search("Monas Jakarta", null) }
        assertTrue("Aplikasi lain ikut terblokir", mine.isNotEmpty())
        s.until("paket tertahan dihitung", 10_000) { graph.firewall.flow.value.packets > 0 }
        s.shot("firewall-menyala")
        graph.firewall.stop()
        s.until("firewall mati", 10_000) { !graph.firewall.flow.value.running }
        SystemClock.sleep(1_500)
        assertEquals("Internet tidak kembali", 204, probe())
    }

    @Test
    fun vpnConnectsToRealServer() {
        s.open(Screen.VPN)
        graph.vpn.connect(null)
        s.until("VPN tersambung", 150_000) { graph.vpn.flow.value.status == VpnStatus.ON }
        assertTrue(
            "IP publik tidak tampil",
            s.device.wait(
                androidx.test.uiautomator.Until.hasObject(
                    androidx.test.uiautomator.By.textStartsWith("IP ")
                ),
                40_000,
            ) == true,
        )
        s.shot("vpn-tersambung")
        s.device.openNotification()
        SystemClock.sleep(1_500)
        s.shot("vpn-notifikasi")
        s.device.pressBack()
        val v = graph.vpn.flow.value
        s.note("vpn: ${v.server?.host} ${v.title} alamat ${v.address}")
        assertEquals("Internet lewat VPN mati", 204, probe())
        val seen = address()
        s.note("ip aplikasi lain lewat vpn: $seen")
        graph.vpn.disconnect()
        s.until("VPN mati", 15_000) { graph.vpn.flow.value.status == VpnStatus.OFF }
        SystemClock.sleep(2_000)
        val direct = address()
        assertTrue("IP tidak berubah lewat VPN", seen.isNotBlank() && seen != direct)
    }

    /** Bertanya ke GitHub sungguhan. Aplikasi uji selalu dibangun dari versi terbaru. */
    @Test
    fun updateCheckReachesGitHub() {
        val found = kotlinx.coroutines.runBlocking { graph.updater.check() }
        val v = graph.updater.flow.value
        s.note("pembaruan: ${v.phase} ${found?.version} ${v.problem}")
        assertEquals(null, v.problem)
        assertEquals(com.mandala.net.data.UpdatePhase.CURRENT, v.phase)
    }
}
