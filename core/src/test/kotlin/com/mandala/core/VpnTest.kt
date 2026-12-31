package com.mandala.core

import com.mandala.core.vpn.Countries
import com.mandala.core.vpn.Md4
import com.mandala.core.vpn.MsChap
import com.mandala.core.vpn.Ppp
import com.mandala.core.vpn.SstpCodec
import com.mandala.core.vpn.SstpSession
import com.mandala.core.vpn.TunnelConfig
import com.mandala.core.vpn.VpnException
import com.mandala.core.vpn.VpnGate
import com.mandala.core.vpn.u16
import com.mandala.core.vpn.u8
import java.util.Base64
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

private fun hex(s: String): ByteArray =
    s.filter { !it.isWhitespace() }.chunked(2).map { it.toInt(16).toByte() }.toByteArray()

private fun ByteArray.hex() = joinToString("") { "%02X".format(it) }

class MsChapTest {
    private val challenge = hex("5B5D7C7D7B3F2F3E3C2C602132262628")
    private val peer = hex("21402324255E262A28295F2B3A337C7E")
    private val response = hex("82309ECD8D708B5EA08FAA3981CD83544233114A3D85D6DF")

    @Test
    fun `MD4 cocok dengan vektor RFC 1320`() {
        assertEquals("31D6CFE0D16AE931B73C59D7E0C089C0", Md4.hash(ByteArray(0)).hex())
        assertEquals("A448017AAF21D8525FC10AE87AA6729D", Md4.hash("abc".toByteArray()).hex())
        val long =
            "12345678901234567890123456789012345678901234567890123456789012345678901234567890"
        assertEquals("E33B4DDC9C38F2199C3E7B164FCC0536", Md4.hash(long.toByteArray()).hex())
    }

    @Test
    fun `jawaban cocok dengan contoh RFC 2759`() {
        assertEquals("44EBBA8D5312B8D611474411F56989AE", MsChap.ntHash("clientPass").hex())
        assertEquals("D02E4386BCE91226", MsChap.challengeHash(peer, challenge, "User").hex())
        assertContentEquals(response, MsChap.ntResponse(challenge, peer, "User", "clientPass"))
        assertEquals(
            "S=407A5589115FD0D6209F510FE9C04566932CDA56",
            MsChap.authenticatorResponse("clientPass", response, peer, challenge, "User"),
        )
    }

    @Test
    fun `kunci cocok dengan contoh RFC 3079`() {
        val master = MsChap.masterKey("clientPass", response)
        assertEquals("FDECE3717A8C838CB388E527AE3CDD31", master.hex())
        assertEquals("8B7CDC149B993A1BA118CB153F56DCCB", MsChap.clientReceiveKey(master).hex())
    }
}

/** Server PPP mini untuk menguji klien tanpa jaringan. */
private class FakeServer(private val auth: Int, private val acceptPassword: Boolean = true) {
    val toClient = ArrayDeque<ByteArray>()
    var connected = false
    var config: TunnelConfig? = null
    val ipPackets = mutableListOf<ByteArray>()
    private var challenge = ByteArray(16) { it.toByte() }

    val session =
        SstpSession(
            user = "vpn",
            password = "vpn",
            certificate = "sertifikat".toByteArray(),
            send = ::receive,
            onReady = { config = it },
            onIp = { b, at, n -> ipPackets += b.copyOfRange(at, at + n) },
        )

    fun run() {
        session.start()
        while (toClient.isNotEmpty()) toClient.removeFirst().let { session.onPacket(it, it.size) }
    }

    private fun ppp(protocol: Int, code: Int, id: Int, body: ByteArray) {
        toClient += SstpCodec.data(protocol, Ppp.frame(code, id, body))
    }

    private fun receive(b: ByteArray) {
        assertEquals(b.size, SstpCodec.length(b))
        if (SstpCodec.isControl(b)) {
            val c = assertNotNull(SstpCodec.readControl(b, b.size))
            if (c.type == SstpCodec.CONNECT_REQUEST)
                toClient +=
                    SstpCodec.control(
                        SstpCodec.CONNECT_ACK,
                        listOf(
                            SstpCodec.ATTR_BINDING_REQUEST to
                                byteArrayOf(0, 0, 0, 3) + ByteArray(32)
                        ),
                    )
            if (c.type == SstpCodec.CONNECTED) {
                assertEquals(0x70, b.size)
                connected = true
            }
            return
        }
        val protocol = b.u16(6)
        val f = Ppp.read(b, 8, b.size) ?: return
        when (protocol) {
            Ppp.LCP ->
                if (f.code == Ppp.CONFIGURE_REQUEST) {
                    ppp(Ppp.LCP, Ppp.CONFIGURE_ACK, f.id, f.body)
                    val kind = if (auth == Ppp.CHAP) hex("C22381") else hex("C023")
                    // Opsi 8 tidak didukung klien dan harus ditolak dulu.
                    ppp(
                        Ppp.LCP,
                        Ppp.CONFIGURE_REQUEST,
                        9,
                        Ppp.pack(listOf(Ppp.Option(3, kind), Ppp.Option(8, ByteArray(0)))),
                    )
                } else if (f.code == Ppp.CONFIGURE_REJECT) {
                    val kind = if (auth == Ppp.CHAP) hex("C22381") else hex("C023")
                    ppp(Ppp.LCP, Ppp.CONFIGURE_REQUEST, 10, Ppp.pack(listOf(Ppp.Option(3, kind))))
                } else if (f.code == Ppp.CONFIGURE_ACK && auth == Ppp.CHAP) {
                    ppp(Ppp.CHAP, 1, 1, byteArrayOf(16) + challenge + "srv".toByteArray())
                }
            Ppp.PAP -> ppp(Ppp.PAP, if (acceptPassword) 2 else 3, f.id, byteArrayOf(0))
            Ppp.CHAP -> {
                val peer = f.body.copyOfRange(1, 17)
                val nt = f.body.copyOfRange(25, 49)
                assertContentEquals(MsChap.ntResponse(challenge, peer, "vpn", "vpn"), nt)
                val proof = MsChap.authenticatorResponse("vpn", nt, peer, challenge, "vpn")
                ppp(Ppp.CHAP, if (acceptPassword) 3 else 4, f.id, proof.toByteArray())
            }
            Ppp.IPCP ->
                if (f.code == Ppp.CONFIGURE_REQUEST) {
                    val ip = Ppp.options(f.body).first { it.type == Ppp.OPT_IP }.value
                    if (ip.u8(0) == 0)
                        ppp(
                            Ppp.IPCP,
                            Ppp.CONFIGURE_NAK,
                            f.id,
                            Ppp.pack(
                                listOf(
                                    Ppp.Option(Ppp.OPT_IP, byteArrayOf(10, 1, 2, 3)),
                                    Ppp.Option(Ppp.OPT_DNS1, byteArrayOf(8, 8, 8, 8)),
                                    Ppp.Option(Ppp.OPT_DNS2, byteArrayOf(1, 1, 1, 1)),
                                )
                            ),
                        )
                    else {
                        ppp(Ppp.IPCP, Ppp.CONFIGURE_ACK, f.id, f.body)
                        ppp(
                            Ppp.IPCP,
                            Ppp.CONFIGURE_REQUEST,
                            1,
                            Ppp.pack(listOf(Ppp.Option(Ppp.OPT_IP, byteArrayOf(10, 1, 2, 1)))),
                        )
                    }
                }
        }
    }
}

class SstpSessionTest {
    @Test
    fun `MS-CHAPv2 sampai mendapat alamat IP`() {
        val s = FakeServer(Ppp.CHAP).apply { run() }
        assertTrue(s.connected)
        assertEquals(TunnelConfig("10.1.2.3", listOf("8.8.8.8", "1.1.1.1"), 1400), s.config)
        assertEquals(SstpSession.Phase.READY, s.session.phase)
    }

    @Test
    fun `PAP sampai mendapat alamat IP`() {
        val s = FakeServer(Ppp.PAP).apply { run() }
        assertEquals("10.1.2.3", s.config?.address)
    }

    @Test
    fun `sandi salah memberi pesan yang jelas`() {
        listOf(Ppp.PAP, Ppp.CHAP).forEach { auth ->
            val e = assertFailsWith<VpnException> { FakeServer(auth, acceptPassword = false).run() }
            assertEquals("Nama pengguna atau sandi ditolak", e.message)
        }
    }

    @Test
    fun `paket IP diteruskan apa adanya setelah siap`() {
        val s = FakeServer(Ppp.PAP).apply { run() }
        val packet = ByteArray(60) { it.toByte() }
        val framed = SstpCodec.data(Ppp.IP, packet)
        s.session.onPacket(framed, framed.size)
        assertContentEquals(packet, s.ipPackets.single())
    }

    @Test
    fun `putus dari server menjadi kesalahan`() {
        val s = FakeServer(Ppp.PAP).apply { run() }
        val b = SstpCodec.control(SstpCodec.DISCONNECT)
        assertFailsWith<VpnException> { s.session.onPacket(b, b.size) }
    }
}

class VpnGateTest {
    private fun config(proto: String, port: Int) =
        Base64.getEncoder()
            .encodeToString("# x\r\nproto $proto\r\nremote 1.2.3.4 $port\r\n".toByteArray())

    @Test
    fun `hanya server TCP yang diambil`() {
        val csv =
            """
            *vpn_servers
            #HostName,IP,Score,Ping,Speed,CountryLong,CountryShort,NumVpnSessions,Uptime,TotalUsers,TotalTraffic,LogType,Operator,Message,OpenVPN_ConfigData_Base64
            vpn1,1.2.3.4,100,5,50000000,Japan,JP,9,7200000,1,1,2weeks,"A, B",,${config("tcp", 995)}
            vpn2,1.2.3.5,100,5,50000000,Japan,JP,9,7200000,1,1,2weeks,C,,${config("udp", 1194)}
            *
            """
                .trimIndent()
        val s = VpnGate.parse(csv).single()
        assertEquals(995, s.port)
        assertEquals(50.0, s.speedMbps)
        assertEquals("A, B", s.operator)
        assertEquals(2, s.uptimeHours)
        assertEquals("vpn1.opengw.net", s.endpoint.name)
    }

    @Test
    fun `bendera dari kode negara`() {
        assertEquals("🇮🇩", Countries.flag("ID"))
        assertEquals("🌐", Countries.flag(""))
    }
}
