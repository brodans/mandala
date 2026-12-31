package com.mandala.core

import com.mandala.core.cell.CellBands
import com.mandala.core.cell.CellQuality
import com.mandala.core.cell.Quality
import com.mandala.core.cell.Radio
import com.mandala.core.device.SocCatalog
import com.mandala.core.firewall.AppRule
import com.mandala.core.firewall.FirewallProfile
import com.mandala.core.firewall.FirewallRules
import com.mandala.core.firewall.IpPacket
import com.mandala.core.firewall.Link
import com.mandala.core.speed.GaugeScale
import com.mandala.core.speed.Latency
import com.mandala.core.speed.Ndt7
import com.mandala.core.speed.SpeedMeter
import com.mandala.core.text.Csv
import com.mandala.core.text.Formats
import com.mandala.core.wifi.AccessPoint
import com.mandala.core.wifi.ChannelAdvisor
import com.mandala.core.wifi.Elements
import com.mandala.core.wifi.RssiHistory
import com.mandala.core.wifi.Security
import com.mandala.core.wifi.Severity
import com.mandala.core.wifi.Subnet
import com.mandala.core.wifi.WifiAudit
import com.mandala.core.wifi.WifiBand
import com.mandala.core.wifi.WifiMath
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class CellTest {
    @Test
    fun `pita LTE dan 5G dari nomor kanal`() {
        assertEquals("B3 · 1815 MHz", CellBands.lteOf(1300)?.label)
        assertEquals("B40", CellBands.lteOf(38950)?.band)
        assertEquals("B8", CellBands.lteOf(3500)?.band)
        assertNull(CellBands.lteOf(2_000_000))
        // 2.350 MHz berada di n40, bukan n3 seperti pada versi lama.
        assertEquals("n40", CellBands.nrOf(470_000)?.band)
        assertEquals("n78", CellBands.nrOf(633_334)?.band)
        assertEquals("n1", CellBands.nrOf(428_000)?.band)
        assertEquals("n77", CellBands.nrOf(633_334, 77)?.band)
        assertEquals("B1", CellBands.wcdmaOf(10_700)?.band)
        assertEquals("DCS 1800", CellBands.gsmOf(600)?.band)
    }

    @Test
    fun `nomor menara`() {
        assertEquals(1000 to 3, CellBands.enb(1000 * 256 + 3))
        assertNull(CellBands.enb(Int.MAX_VALUE))
    }

    @Test
    fun `mutu sinyal`() {
        assertEquals(Quality.EXCELLENT, CellQuality.ofPower(Radio.LTE, -80))
        assertEquals(Quality.FAIR, CellQuality.ofPower(Radio.LTE, -100))
        assertEquals(Quality.NONE, CellQuality.ofPower(Radio.LTE, null))
        assertEquals(1f, CellQuality.fraction(Radio.LTE, -40))
    }
}

class WifiTest {
    private fun ap(
        ssid: String,
        freq: Int,
        rssi: Int = -50,
        security: Security = Security.WPA2,
        id: String = "$ssid$freq",
        width: Int = 20,
    ) = AccessPoint(ssid, id, rssi, freq, width, security = security)

    @Test
    fun `nomor kanal`() {
        assertEquals(1, WifiMath.channel(2412))
        assertEquals(13, WifiMath.channel(2472))
        assertEquals(14, WifiMath.channel(2484))
        assertEquals(36, WifiMath.channel(5180))
        assertEquals(165, WifiMath.channel(5825))
        assertEquals(1, WifiMath.channel(5955))
        listOf(WifiBand.GHZ_2 to 6, WifiBand.GHZ_5 to 149, WifiBand.GHZ_6 to 37).forEach { (b, c) ->
            assertEquals(c, WifiMath.channel(WifiMath.frequency(c, b)))
        }
    }

    @Test
    fun `keamanan`() {
        assertEquals(Security.WPA2, Security.parse("[WPA2-PSK-CCMP][RSN-PSK-CCMP][ESS][WPS]"))
        assertEquals(Security.WPA3, Security.parse("[RSN-SAE-CCMP][ESS]"))
        assertEquals(Security.WPA2_WPA3, Security.parse("[WPA2-PSK-CCMP][RSN-PSK+SAE-CCMP][ESS]"))
        assertEquals(Security.ENTERPRISE, Security.parse("[WPA2-EAP/SHA1-CCMP][ESS]"))
        assertEquals(Security.OPEN, Security.parse("[ESS]"))
        assertEquals(Security.WEP, Security.parse("[WEP][ESS]"))
    }

    @Test
    fun `kanal kosong paling disarankan`() {
        val busy = listOf(ap("a", 2412), ap("b", 2412), ap("c", 2437))
        val best = ChannelAdvisor.best(busy, WifiBand.GHZ_2)
        assertEquals(11, best.first().channel)
        assertEquals(1, best.last().channel)
        assertEquals(100, best.first().score)
    }

    @Test
    fun `kanal lebar ikut mengganggu tetangga`() {
        val wide = listOf(AccessPoint("a", "x", -45, 5180, 80, center = 5210))
        val rate = ChannelAdvisor.rate(wide, WifiBand.GHZ_5).associateBy { it.channel }
        assertTrue(rate.getValue(48).score < 100)
        assertEquals(100, rate.getValue(149).score)
    }

    @Test
    fun `jaringan tiruan terdeteksi`() {
        val real = ap("Kantor", 5180)
        val fake = ap("Kantor", 2412, security = Security.OPEN)
        val found = WifiAudit.check(real, listOf(real, fake))
        assertTrue(found.any { it.severity == Severity.WARNING && "kembar" in it.title })
        assertTrue(WifiAudit.score(WifiAudit.check(fake, listOf(real, fake))) < 50)
    }

    @Test
    fun `beban pemancar dari beacon`() {
        val info =
            Elements.read(
                listOf(11 to byteArrayOf(5, 0, 128.toByte(), 0, 0), 7 to "ID ".toByteArray())
            )
        assertEquals(5, info.stations)
        assertEquals(128, info.utilization)
        assertEquals("ID", info.country)
    }

    @Test
    fun `subnet`() {
        val s = Subnet("192.168.1.23", 24)
        assertEquals("192.168.1.0", s.network)
        assertEquals("192.168.1.255", s.broadcast)
        assertEquals("255.255.255.0", s.maskText)
        assertEquals(254, s.hosts().size)
        assertTrue("192.168.1.9" in s)
        assertFalse("192.168.2.9" in s)
        assertEquals("10.4.7.1", Subnet("10.4.7.9", 8).hosts().first())
    }

    @Test
    fun `riwayat tetap sejajar`() {
        val h = RssiHistory(3)
        h.add(listOf(ap("a", 2412, -50)))
        h.add(listOf(ap("a", 2412, -60), ap("b", 2412, -70)))
        assertEquals(listOf(null, -70), h.of("b2412"))
        repeat(3) { h.add(emptyList()) }
        assertTrue(h.all().isEmpty())
    }
}

class SpeedTest {
    @Test
    fun `pemanasan tidak ikut dihitung`() {
        val m = SpeedMeter()
        var bytes = 0L
        for (t in 0..10_000 step 100) {
            m.add(t.toLong(), bytes)
            bytes += if (t < 2_000) 12_500 else 1_250_000
        }
        assertTrue(abs(m.result - 100) < 0.5, "hasil ${m.result}")
        assertTrue(abs(m.live - 100) < 0.5)
    }

    @Test
    fun `ping dan jitter`() {
        assertEquals(20.0, Latency.median(listOf(90.0, 20.0, 10.0)))
        assertEquals(10.0, Latency.jitter(listOf(10.0, 20.0, 10.0)))
        assertNull(Latency.median(emptyList()))
    }

    @Test
    fun `skala jarum`() {
        assertEquals(0f, GaugeScale.fraction(0.0))
        assertEquals(1f, GaugeScale.fraction(5_000.0))
        val steps = GaugeScale.marks.map(GaugeScale::fraction)
        assertEquals(steps.sorted(), steps)
        steps.zipWithNext { a, b -> assertTrue(abs(b - a - 1f / 9) < 1e-4) }
    }

    @Test
    fun `membaca NDT7`() {
        val body =
            """{"results":[{"machine":"m","hostname":"ndt-mlg45701-x.globalxtreme.autojoin.measurement-lab.org",
            "location":{"city":"Malang","country":"ID"},
            "urls":{"wss:///ndt/v7/download":"wss://a/d","wss:///ndt/v7/upload":"wss://a/u"}}]}"""
        val s = Ndt7.servers(body).single()
        assertEquals("Malang, ID", s.place)
        assertEquals("globalxtreme", s.provider)
        val m =
            assertNotNull(
                Ndt7.measurement(
                    """{"TCPInfo":{"MinRTT":12000,"BytesSent":1000,"BytesRetrans":10,"X":1}}"""
                )
            )
        assertEquals(1.0, m.tcp?.lossPercent)
        assertNull(Ndt7.measurement("rusak"))
        assertEquals(16_384, Ndt7.nextMessageSize(8_192, 131_072))
        assertEquals(8_192, Ndt7.nextMessageSize(8_192, 1_000))
    }
}

class FirewallTest {
    private val apps = listOf("a", "b", "c", "me")

    @Test
    fun `aturan tiap jaringan`() {
        val p =
            FirewallProfile(
                "x",
                mapOf(
                    "a" to AppRule(wifi = true),
                    "b" to AppRule(mobile = true),
                    "c" to AppRule(background = true),
                ),
            )
        fun on(link: Link, lock: Boolean = false, screen: Boolean = true) =
            FirewallRules.blocked(p, link, apps, "me", lock, screen)
        assertEquals(setOf("a"), on(Link.WIFI))
        assertEquals(setOf("b"), on(Link.MOBILE))
        assertEquals(setOf("a", "c"), on(Link.WIFI, screen = false))
        assertEquals(setOf("a", "b", "c"), on(Link.WIFI, lock = true))
        assertEquals(
            setOf("b", "c"),
            FirewallRules.blocked(p.copy(allowOnly = true), Link.WIFI, apps, "me", false),
        )
    }

    @Test
    fun `membaca paket DNS`() {
        val name =
            byteArrayOf(3) +
                "www".toByteArray() +
                byteArrayOf(2) +
                "id".toByteArray() +
                byteArrayOf(0)
        val packet =
            byteArrayOf(0x45, 0, 0, 0, 0, 0, 0, 0, 64, 17, 0, 0, 10, 0, 0, 2, 8, 8, 8, 8) +
                byteArrayOf(0x10, 0, 0, 53, 0, 0, 0, 0) +
                ByteArray(12) +
                name
        val info = assertNotNull(IpPacket.read(packet, packet.size))
        assertEquals("www.id", info.dnsQuery)
        assertEquals("8.8.8.8", info.destination)
        assertEquals(4096, info.sourcePort)
        assertNull(IpPacket.read(ByteArray(3), 3))
    }

    @Test
    fun `alamat IPv6 diringkas`() {
        val b = ByteArray(48)
        b[0] = 0x60
        b[6] = 6
        b[8] = 0x20
        b[9] = 1
        b[23] = 1
        b[39] = 1
        val info = assertNotNull(IpPacket.read(b, 48))
        assertEquals("2001::1", info.source)
        assertEquals("::1", info.destination)
    }
}

class TextTest {
    @Test
    fun `angka gaya Indonesia`() {
        assertEquals("1,50 KB", Formats.bytes(1536))
        assertEquals("999 B", Formats.bytes(999))
        assertEquals("94,3", Formats.mbps(94.27))
        assertEquals("1:02:05", Formats.clock(3725))
        assertEquals("01:05", Formats.clock(65))
        assertEquals("2,7 km", Formats.meters(2685.0))
        assertEquals("1.234.567", Formats.whole(1_234_567))
    }

    @Test
    fun `CSV aman dari rumus`() {
        assertEquals("'=1+1,\"a,b\",-5", Csv.row("=1+1", "a,b", -5))
        assertEquals(listOf("a", "b,\"c\"", ""), Csv.parse("a,\"b,\"\"c\"\"\","))
    }

    @Test
    fun `nama chip`() {
        assertEquals("Snapdragon 695", SocCatalog.name("SM6375"))
        assertNull(SocCatalog.name("xyz"))
        val cpu =
            (1..6).joinToString("\n") { "CPU implementer\t: 0x41\nCPU part\t: 0xd05" } +
                "\n" +
                (1..2).joinToString("\n") { "CPU implementer\t: 0x41\nCPU part\t: 0xd0b" }
        assertEquals("2× Cortex-A76, 6× Cortex-A55", SocCatalog.coreSummary(cpu))
    }
}
