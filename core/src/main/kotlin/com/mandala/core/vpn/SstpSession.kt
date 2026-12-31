package com.mandala.core.vpn

import java.security.SecureRandom

data class TunnelConfig(val address: String, val dns: List<String>, val mtu: Int)

class VpnException(message: String, cause: Throwable? = null) : Exception(message, cause)

/**
 * Mesin status SSTP dan PPP tanpa urusan soket. Semua byte masuk lewat [onPacket], semua byte
 * keluar lewat [send].
 */
class SstpSession(
    private val user: String,
    private val password: String,
    private val certificate: ByteArray,
    private val send: (ByteArray) -> Unit,
    private val onReady: (TunnelConfig) -> Unit,
    private val onIp: (packet: ByteArray, offset: Int, length: Int) -> Unit,
    private val random: (Int) -> ByteArray = { ByteArray(it).also(SecureRandom()::nextBytes) },
) {
    enum class Phase(val label: String) {
        CONNECT("Membuka jalur"),
        LINK("Menyetel sambungan"),
        AUTH("Masuk ke server"),
        NETWORK("Meminta alamat IP"),
        READY("Terhubung"),
        CLOSED("Terputus"),
    }

    @Volatile
    var phase = Phase.CONNECT
        private set

    private var bindingRequest: ByteArray? = null
    private var keys = ByteArray(32)
    private var nextId = 1

    private var linkAcked = false
    private var peerLinkAcked = false
    private var authProtocol = 0
    private var mru = MRU
    private var magic = random(4)
    private var linkOptions =
        mutableListOf(option16(Ppp.OPT_MRU, MRU), Ppp.Option(Ppp.OPT_MAGIC, magic))

    private var authSent = false
    private var authenticated = false
    private var expectedProof: String? = null

    private var ip = ByteArray(4)
    private var dns1: ByteArray? = ByteArray(4)
    private var dns2: ByteArray? = ByteArray(4)
    private var ipAcked = false
    private var peerIpAcked = false
    private var networkTries = 0

    fun start() = send(SstpCodec.connectRequest())

    fun keepAlive() = send(SstpCodec.control(SstpCodec.ECHO_REQUEST))

    fun close() {
        if (phase == Phase.CLOSED) return
        phase = Phase.CLOSED
        runCatching { send(SstpCodec.control(SstpCodec.DISCONNECT)) }
    }

    /** Mengulang permintaan yang belum dijawab. Dipanggil tiap beberapa detik sebelum terhubung. */
    fun retry() {
        when (phase) {
            Phase.LINK -> if (!linkAcked) requestLink()
            Phase.NETWORK -> if (!ipAcked) requestNetwork()
            else -> Unit
        }
    }

    fun sendIp(packet: ByteArray, offset: Int, length: Int) =
        send(SstpCodec.data(Ppp.IP, packet, offset, length))

    /** [b] berisi satu paket SSTP lengkap sepanjang [length]. */
    fun onPacket(b: ByteArray, length: Int) {
        if (SstpCodec.isControl(b)) return onControl(b, length)
        var at = SstpCodec.HEADER
        if (length >= at + 2 && b.u8(at) == 0xFF && b.u8(at + 1) == 0x03) at += 2
        if (length < at + 1) return
        // Nomor protokol boleh dipadatkan satu byte bila byte pertamanya ganjil.
        val protocol: Int
        if (b.u8(at) and 1 == 1) {
            protocol = b.u8(at)
            at += 1
        } else {
            if (length < at + 2) return
            protocol = b.u16(at)
            at += 2
        }
        if (protocol == Ppp.IP) {
            if (phase == Phase.READY) onIp(b, at, length - at)
            return
        }
        when (protocol) {
            Ppp.LCP -> Ppp.read(b, at, length)?.let(::onLink)
            Ppp.PAP -> Ppp.read(b, at, length)?.let(::onPap)
            Ppp.CHAP -> Ppp.read(b, at, length)?.let(::onChap)
            Ppp.IPCP -> Ppp.read(b, at, length)?.let(::onNetwork)
            else -> rejectProtocol(protocol, b, at, length)
        }
    }

    private fun onControl(b: ByteArray, length: Int) {
        val c = SstpCodec.readControl(b, length) ?: return
        when (c.type) {
            SstpCodec.CONNECT_ACK -> {
                val request = c.attributes[SstpCodec.ATTR_BINDING_REQUEST]
                if (request == null || request.size < 36)
                    throw VpnException("Jawaban server tidak lengkap")
                bindingRequest = request
                phase = Phase.LINK
                requestLink()
            }
            SstpCodec.CONNECT_NAK -> throw VpnException("Server menolak sambungan")
            SstpCodec.ECHO_REQUEST -> send(SstpCodec.control(SstpCodec.ECHO_RESPONSE))
            SstpCodec.DISCONNECT -> {
                runCatching { send(SstpCodec.control(SstpCodec.DISCONNECT_ACK)) }
                fail("Server memutus sambungan")
            }
            SstpCodec.ABORT -> fail("Server membatalkan sambungan")
        }
    }

    private fun fail(message: String): Nothing {
        phase = Phase.CLOSED
        throw VpnException(message)
    }

    // LCP

    private fun requestLink() = ppp(Ppp.LCP, Ppp.CONFIGURE_REQUEST, id(), Ppp.pack(linkOptions))

    private fun onLink(f: Ppp.Frame) {
        when (f.code) {
            Ppp.CONFIGURE_REQUEST -> answerLink(f)
            Ppp.CONFIGURE_ACK -> {
                linkAcked = true
                linkReady()
            }
            Ppp.CONFIGURE_NAK -> {
                Ppp.options(f.body).forEach { o ->
                    linkOptions.replaceAll { mine -> if (mine.type == o.type) o else mine }
                }
                requestLink()
            }
            Ppp.CONFIGURE_REJECT -> {
                val types = Ppp.options(f.body).map { it.type }.toSet()
                linkOptions.removeAll { it.type in types }
                requestLink()
            }
            Ppp.TERMINATE_REQUEST -> {
                ppp(Ppp.LCP, Ppp.TERMINATE_ACK, f.id, f.body)
                fail(if (authenticated) "Server mengakhiri sesi" else "Server menolak masuk")
            }
            Ppp.ECHO_REQUEST -> {
                val mine = if (linkOptions.any { it.type == Ppp.OPT_MAGIC }) magic else ByteArray(4)
                ppp(Ppp.LCP, Ppp.ECHO_REPLY, f.id, mine + f.body.drop(4).toByteArray())
            }
        }
    }

    private fun answerLink(f: Ppp.Frame) {
        val rejected = mutableListOf<Ppp.Option>()
        val corrected = mutableListOf<Ppp.Option>()
        var auth = 0
        Ppp.options(f.body).forEach { o ->
            when (o.type) {
                Ppp.OPT_MRU ->
                    if (o.value.size == 2) mru = minOf(MRU, o.value.u16(0)) else rejected += o
                Ppp.OPT_MAGIC -> Unit
                Ppp.OPT_AUTH -> {
                    val protocol = if (o.value.size >= 2) o.value.u16(0) else 0
                    val msChap2 = protocol == Ppp.CHAP && o.value.size == 3 && o.value.u8(2) == 0x81
                    if (protocol == Ppp.PAP || msChap2) auth = protocol
                    else corrected += Ppp.Option(Ppp.OPT_AUTH, MS_CHAP_V2)
                }
                else -> rejected += o
            }
        }
        when {
            rejected.isNotEmpty() -> ppp(Ppp.LCP, Ppp.CONFIGURE_REJECT, f.id, Ppp.pack(rejected))
            corrected.isNotEmpty() -> ppp(Ppp.LCP, Ppp.CONFIGURE_NAK, f.id, Ppp.pack(corrected))
            else -> {
                authProtocol = auth
                ppp(Ppp.LCP, Ppp.CONFIGURE_ACK, f.id, f.body)
                peerLinkAcked = true
                linkReady()
            }
        }
    }

    private fun linkReady() {
        if (!linkAcked || !peerLinkAcked || phase != Phase.LINK) return
        phase = Phase.AUTH
        when (authProtocol) {
            Ppp.PAP -> {
                val u = user.toByteArray()
                val p = password.toByteArray()
                authSent = true
                ppp(Ppp.PAP, 1, id(), Bytes().u8(u.size).raw(u).u8(p.size).raw(p).done())
            }
            // Untuk CHAP, server yang mengirim tantangan lebih dulu.
            Ppp.CHAP -> Unit
            else -> authDone()
        }
    }

    private fun rejectProtocol(protocol: Int, b: ByteArray, at: Int, length: Int) {
        if (phase == Phase.CONNECT || phase == Phase.LINK) return
        val body = Bytes().u16(protocol).raw(b.copyOfRange(at, length)).done()
        ppp(Ppp.LCP, Ppp.PROTOCOL_REJECT, id(), body)
    }

    // Autentikasi

    private fun onPap(f: Ppp.Frame) {
        if (!authSent) return
        when (f.code) {
            2 -> authDone()
            3 -> fail("Nama pengguna atau sandi ditolak")
        }
    }

    private fun onChap(f: Ppp.Frame) {
        when (f.code) {
            1 -> {
                if (f.body.size < 17 || f.body.u8(0) != 16)
                    throw VpnException("Tantangan masuk tidak sah")
                val challenge = f.body.copyOfRange(1, 17)
                val peer = random(16)
                val response = MsChap.ntResponse(challenge, peer, user, password)
                val master = MsChap.masterKey(password, response)
                keys = MsChap.clientSendKey(master) + MsChap.clientReceiveKey(master)
                expectedProof =
                    MsChap.authenticatorResponse(password, response, peer, challenge, user)
                val value = peer + ByteArray(8) + response + byteArrayOf(0)
                ppp(
                    Ppp.CHAP,
                    2,
                    f.id,
                    Bytes().u8(value.size).raw(value).raw(user.toByteArray()).done(),
                )
            }
            3 -> {
                val proof = expectedProof ?: return
                if (!String(f.body, Charsets.US_ASCII).uppercase().startsWith(proof))
                    fail("Server tidak bisa membuktikan identitasnya")
                authDone()
            }
            4 -> fail("Nama pengguna atau sandi ditolak")
        }
    }

    private fun authDone() {
        if (authenticated) return
        authenticated = true
        send(SstpCodec.connected(bindingRequest!!, certificate, keys))
        phase = Phase.NETWORK
        requestNetwork()
        networkReady()
    }

    // IPCP

    private fun requestNetwork() {
        if (++networkTries > 12) fail("Server tidak memberi alamat IP")
        val options = buildList {
            add(Ppp.Option(Ppp.OPT_IP, ip))
            dns1?.let { add(Ppp.Option(Ppp.OPT_DNS1, it)) }
            dns2?.let { add(Ppp.Option(Ppp.OPT_DNS2, it)) }
        }
        ppp(Ppp.IPCP, Ppp.CONFIGURE_REQUEST, id(), Ppp.pack(options))
    }

    private fun onNetwork(f: Ppp.Frame) {
        when (f.code) {
            Ppp.CONFIGURE_REQUEST -> {
                val rejected = Ppp.options(f.body).filter { it.type != Ppp.OPT_IP }
                if (rejected.isNotEmpty())
                    ppp(Ppp.IPCP, Ppp.CONFIGURE_REJECT, f.id, Ppp.pack(rejected))
                else {
                    ppp(Ppp.IPCP, Ppp.CONFIGURE_ACK, f.id, f.body)
                    peerIpAcked = true
                    networkReady()
                }
            }
            Ppp.CONFIGURE_ACK -> {
                ipAcked = true
                networkReady()
            }
            Ppp.CONFIGURE_NAK -> {
                Ppp.options(f.body)
                    .filter { it.value.size == 4 }
                    .forEach {
                        when (it.type) {
                            Ppp.OPT_IP -> ip = it.value
                            Ppp.OPT_DNS1 -> dns1 = it.value
                            Ppp.OPT_DNS2 -> dns2 = it.value
                        }
                    }
                requestNetwork()
            }
            Ppp.CONFIGURE_REJECT -> {
                Ppp.options(f.body).forEach {
                    when (it.type) {
                        Ppp.OPT_DNS1 -> dns1 = null
                        Ppp.OPT_DNS2 -> dns2 = null
                        Ppp.OPT_IP -> fail("Server tidak memberi alamat IP")
                    }
                }
                requestNetwork()
            }
            Ppp.TERMINATE_REQUEST -> {
                ppp(Ppp.IPCP, Ppp.TERMINATE_ACK, f.id)
                fail("Server mengakhiri sesi")
            }
        }
    }

    private fun networkReady() {
        if (phase != Phase.NETWORK || !ipAcked || !peerIpAcked) return
        if (ip.all { it.toInt() == 0 }) fail("Server tidak memberi alamat IP")
        phase = Phase.READY
        val dns = listOfNotNull(dns1, dns2).filter { d -> d.any { it.toInt() != 0 } }.map(::text)
        onReady(TunnelConfig(text(ip), dns.distinct(), mru))
    }

    private fun ppp(protocol: Int, code: Int, id: Int, body: ByteArray = ByteArray(0)) =
        send(SstpCodec.data(protocol, Ppp.frame(code, id, body)))

    private fun id(): Int = nextId.also { nextId = if (it == 255) 1 else it + 1 }

    private fun text(b: ByteArray) = b.joinToString(".") { (it.toInt() and 0xFF).toString() }

    companion object {
        const val MRU = 1400
        private val MS_CHAP_V2 = byteArrayOf(0xC2.toByte(), 0x23, 0x81.toByte())

        private fun option16(type: Int, v: Int) =
            Ppp.Option(type, byteArrayOf((v ushr 8).toByte(), v.toByte()))
    }
}
