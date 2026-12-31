package com.mandala.core.vpn

import java.io.DataInputStream
import java.io.EOFException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketException
import java.net.SocketTimeoutException
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.UUID
import java.util.concurrent.atomic.AtomicLong
import javax.net.ssl.SNIHostName
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLException
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509TrustManager

data class SstpEndpoint(
    val host: String,
    val port: Int = 443,
    val name: String = host,
    val user: String = "vpn",
    val password: String = "vpn",
)

/**
 * Sambungan SSTP lengkap di atas TLS.
 *
 * Server relawan memakai sertifikat yang tidak bisa diperiksa, sehingga identitas server tidak
 * dijamin. Lalu lintas HTTPS di dalam terowongan tetap terlindungi oleh sertifikat situsnya.
 *
 * @param protect dipanggil sebelum soket tersambung agar tidak masuk ke terowongannya sendiri
 */
class SstpTunnel(
    private val endpoint: SstpEndpoint,
    private val protect: (Socket) -> Boolean = { true },
    private val onPhase: (SstpSession.Phase) -> Unit = {},
) {
    val received = AtomicLong()
    val sent = AtomicLong()

    @Volatile private var socket: SSLSocket? = null
    @Volatile private var closed = false
    @Volatile private var lastHeard = 0L
    private lateinit var session: SstpSession
    private lateinit var input: DataInputStream
    private lateinit var output: OutputStream
    private var ready: TunnelConfig? = null
    private var sink: (ByteArray, Int, Int) -> Unit = { _, _, _ -> }
    private val buffer = ByteArray(4096)

    /** Memblokir sampai server memberi alamat IP. */
    fun connect(timeoutMs: Int = 15_000): TunnelConfig {
        val deadline = System.nanoTime() + timeoutMs * 1_000_000L
        try {
            onPhase(SstpSession.Phase.CONNECT)
            val tls = open(endpoint, protect, timeoutMs.coerceAtMost(8_000))
            socket = tls
            if (closed) throw VpnException("Dibatalkan")
            output = tls.outputStream
            input = DataInputStream(tls.inputStream.buffered(64 * 1024))
            handshake(input, output, endpoint)

            session =
                SstpSession(
                    user = endpoint.user,
                    password = endpoint.password,
                    certificate = tls.session.peerCertificates.first().encoded,
                    send = ::write,
                    onReady = { ready = it },
                    onIp = { b, at, n ->
                        received.addAndGet(n.toLong())
                        sink(b, at, n)
                    },
                )
            session.start()
            tls.soTimeout = 2_500
            var phase = session.phase
            while (ready == null) {
                if (closed) throw VpnException("Dibatalkan")
                if (System.nanoTime() > deadline) throw VpnException("Server terlalu lama menjawab")
                try {
                    readOne()
                } catch (_: SocketTimeoutException) {
                    session.retry()
                }
                if (session.phase != phase) {
                    phase = session.phase
                    onPhase(phase)
                }
            }
            return ready!!
        } catch (e: Exception) {
            close()
            throw translate(e)
        }
    }

    /**
     * Memindahkan paket dari server ke [sink] sampai terputus. Selalu berakhir dengan exception.
     */
    fun run(sink: (packet: ByteArray, offset: Int, length: Int) -> Unit): Nothing {
        this.sink = sink
        val tls = socket ?: throw VpnException("Belum terhubung")
        tls.soTimeout = KEEP_ALIVE_MS
        lastHeard = System.nanoTime()
        try {
            while (true) {
                try {
                    readOne()
                    lastHeard = System.nanoTime()
                } catch (e: SocketTimeoutException) {
                    if ((System.nanoTime() - lastHeard) / 1_000_000 > KEEP_ALIVE_MS * 3L)
                        throw VpnException("Server tidak menjawab", e)
                    session.keepAlive()
                }
            }
        } catch (e: Exception) {
            val wasClosed = closed
            close()
            throw if (wasClosed) VpnException("Diputuskan") else translate(e)
        }
    }

    fun sendIp(packet: ByteArray, length: Int) {
        session.sendIp(packet, 0, length)
        sent.addAndGet(length.toLong())
    }

    fun close() {
        if (closed && socket == null) return
        closed = true
        val s = socket
        socket = null
        if (s != null) {
            if (this::session.isInitialized) runCatching { session.close() }
            runCatching { s.close() }
        }
    }

    private fun write(packet: ByteArray) {
        synchronized(output) {
            output.write(packet)
            output.flush()
        }
    }

    private var filled = 0

    /**
     * Posisi baca disimpan di [filled] supaya paket yang terpotong oleh batas waktu dilanjutkan,
     * bukan dibaca ulang dari tengah.
     */
    private fun readOne() {
        fill(SstpCodec.HEADER)
        if (buffer.u8(0) != SstpCodec.VERSION) throw VpnException("Data dari server rusak")
        val length = SstpCodec.length(buffer)
        if (length < SstpCodec.HEADER) throw VpnException("Data dari server rusak")
        fill(length)
        filled = 0
        session.onPacket(buffer, length)
    }

    private fun fill(target: Int) {
        while (filled < target) {
            val n = input.read(buffer, filled, target - filled)
            if (n < 0) throw EOFException()
            filled += n
        }
    }

    companion object {
        private const val KEEP_ALIVE_MS = 20_000
        private const val PATH = "/sra_{BA195980-CD49-458b-9E23-C84EE0ADCD75}/"

        /** Waktu buka jalur dalam milidetik, atau null bila server tidak melayani SSTP. */
        fun probe(
            endpoint: SstpEndpoint,
            timeoutMs: Int,
            protect: (Socket) -> Boolean = { true },
        ): Long? = runCatching {
            val start = System.nanoTime()
            open(endpoint, protect, timeoutMs).use { tls ->
                handshake(tls.inputStream, tls.outputStream, endpoint)
            }
            (System.nanoTime() - start) / 1_000_000
        }
            .getOrNull()

        private fun open(e: SstpEndpoint, protect: (Socket) -> Boolean, timeoutMs: Int): SSLSocket {
            val plain = Socket()
            try {
                // Android baru memberi nomor berkas setelah soket diikat.
                plain.bind(null)
                if (!protect(plain)) throw VpnException("Android menolak melindungi jalur VPN")
                plain.tcpNoDelay = true
                plain.connect(InetSocketAddress(e.host, e.port), timeoutMs)
                plain.soTimeout = timeoutMs
                val tls =
                    context.socketFactory.createSocket(plain, e.name, e.port, true) as SSLSocket
                if (e.name.any { it.isLetter() })
                    runCatching {
                        tls.sslParameters =
                            tls.sslParameters.apply { serverNames = listOf(SNIHostName(e.name)) }
                    }
                tls.startHandshake()
                return tls
            } catch (x: Exception) {
                runCatching { plain.close() }
                throw x
            }
        }

        private fun handshake(input: InputStream, output: OutputStream, e: SstpEndpoint) {
            val id = UUID.randomUUID().toString().uppercase()
            val request =
                "SSTP_DUPLEX_POST $PATH HTTP/1.1\r\n" +
                    "Host: ${e.name}\r\n" +
                    "SSTPCORRELATIONID: {$id}\r\n" +
                    "Content-Length: 18446744073709551615\r\n\r\n"
            output.write(request.toByteArray(Charsets.US_ASCII))
            output.flush()
            val head = StringBuilder()
            while (!head.endsWith("\r\n\r\n")) {
                val c = input.read()
                if (c < 0) throw EOFException()
                head.append(c.toChar())
                if (head.length > 8_192) throw VpnException("Server ini bukan server SSTP")
            }
            val status = head.lineSequence().first().split(' ').getOrNull(1)
            if (status != "200") throw VpnException("Server ini tidak melayani SSTP")
        }

        fun translate(e: Exception): VpnException =
            when (e) {
                is VpnException -> e
                is SocketTimeoutException -> VpnException("Server tidak menjawab", e)
                is EOFException -> VpnException("Server menutup sambungan", e)
                is SSLException -> VpnException("Jalur aman gagal dibuat", e)
                is SocketException -> VpnException("Server tidak bisa dijangkau", e)
                else -> VpnException(e.message ?: "Sambungan gagal", e)
            }

        private val context: SSLContext by lazy {
            SSLContext.getInstance("TLS").apply { init(null, arrayOf(AcceptAny), SecureRandom()) }
        }

        @Suppress("CustomX509TrustManager", "TrustAllX509TrustManager")
        private object AcceptAny : X509TrustManager {
            override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) =
                Unit

            override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) =
                Unit

            override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
        }
    }
}
