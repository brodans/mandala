package com.mandala.net.data

import com.mandala.core.firewall.Link
import com.mandala.core.speed.Latency
import com.mandala.core.speed.Ndt7
import com.mandala.core.speed.SpeedMeter
import com.mandala.core.speed.SpeedResult
import com.mandala.core.speed.SpeedServer
import com.mandala.net.Graph
import java.io.IOException
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URI
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString

enum class SpeedPhase(val label: String) {
    IDLE("Siap"),
    FINDING("Mencari server terdekat"),
    PING("Mengukur ping"),
    DOWNLOAD("Mengukur unduhan"),
    UPLOAD("Mengukur unggahan"),
    DONE("Selesai"),
    FAILED("Gagal"),
}

data class SpeedState(
    val phase: SpeedPhase = SpeedPhase.IDLE,
    val servers: List<SpeedServer> = emptyList(),
    val server: SpeedServer? = null,
    val liveMbps: Double = 0.0,
    val progress: Float = 0f,
    val pingMs: Double? = null,
    val jitterMs: Double? = null,
    val lossPercent: Double? = null,
    val loadedPingMs: Double? = null,
    val downloadMbps: Double? = null,
    val uploadMbps: Double? = null,
    val downloadTrace: List<Float> = emptyList(),
    val uploadTrace: List<Float> = emptyList(),
    val result: SpeedResult? = null,
    val problem: String? = null,
) {
    val running: Boolean
        get() =
            phase in
                listOf(SpeedPhase.FINDING, SpeedPhase.PING, SpeedPhase.DOWNLOAD, SpeedPhase.UPLOAD)
}

/** Tes kecepatan NDT7 dari M-Lab, mesin yang sama dengan tes kecepatan Google. */
class SpeedTester(private val graph: Graph) {
    private val state = MutableStateFlow(SpeedState())
    val flow: StateFlow<SpeedState> = state.asStateFlow()
    private var job: Job? = null

    /** Klien khusus: tanpa batas waktu baca dan tanpa kompresi yang mengacaukan hitungan. */
    private val client: OkHttpClient by lazy {
        graph.http
            .newBuilder()
            .readTimeout(20, TimeUnit.SECONDS)
            .pingInterval(0, TimeUnit.SECONDS)
            .minWebSocketMessageToCompress(Long.MAX_VALUE)
            .build()
    }

    fun start(chosenHost: String? = null) {
        if (state.value.running) return
        job = graph.scope.launch { run(chosenHost) }
    }

    fun stop() {
        job?.cancel()
        state.update { SpeedState(servers = it.servers) }
    }

    private suspend fun run(chosenHost: String?) {
        state.value = SpeedState(SpeedPhase.FINDING)
        try {
            val servers = locate()
            val server = servers.firstOrNull { it.host == chosenHost } ?: servers.first()
            state.update { it.copy(phase = SpeedPhase.PING, servers = servers, server = server) }

            val pings = ping(server)
            val idle = Latency.median(pings)
            state.update { it.copy(pingMs = idle, jitterMs = Latency.jitter(pings), progress = 0f) }

            val down = download(server)
            state.update {
                it.copy(
                    downloadMbps = down.mbps,
                    liveMbps = 0.0,
                    progress = 0f,
                    lossPercent = down.loss,
                )
            }
            delay(400)
            val up = upload(server)

            val loaded = Latency.median(down.pings + up.pings)
            val result =
                SpeedResult(
                    at = System.currentTimeMillis(),
                    downloadMbps = down.mbps,
                    uploadMbps = up.mbps,
                    pingMs = idle ?: down.minRtt,
                    jitterMs = state.value.jitterMs,
                    lossPercent = down.loss,
                    loadedPingMs = loaded,
                    server = "${server.place} · ${server.provider}",
                    network = networkName(),
                    bytes = down.bytes + up.bytes,
                )
            state.update {
                it.copy(
                    phase = SpeedPhase.DONE,
                    liveMbps = 0.0,
                    progress = 1f,
                    uploadMbps = up.mbps,
                    pingMs = result.pingMs,
                    loadedPingMs = loaded,
                    result = result,
                )
            }
            graph.speeds.add(result, result.at)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val message = (e as? IOException)?.message ?: "Tes tidak bisa diselesaikan"
            state.update { it.copy(phase = SpeedPhase.FAILED, liveMbps = 0.0, problem = message) }
            graph.log(EventKind.NETWORK, "Tes kecepatan gagal", message, problem = true)
        }
    }

    private fun networkName(): String {
        val net = graph.network.read()
        val name =
            when (net.link) {
                Link.WIFI -> "Wi-Fi"
                Link.MOBILE ->
                    graph.signal.read().main?.let { "${it.operator} ${it.networkLabel}".trim() }
                        ?: net.label
                else -> net.label
            }
        return if (net.vpn) "$name lewat VPN" else name
    }

    private suspend fun locate(): List<SpeedServer> =
        withContext(Dispatchers.IO) {
            val body =
                try {
                    graph.http.newCall(Request.Builder().url(Ndt7.LOCATE).build()).execute().use { r
                        ->
                        when {
                            r.code == 429 ->
                                throw IOException(
                                    "Terlalu sering dites. Coba lagi beberapa menit lagi."
                                )
                            !r.isSuccessful ->
                                throw IOException("Pencari server menolak (${r.code})")
                            else -> r.body.string()
                        }
                    }
                } catch (e: java.net.UnknownHostException) {
                    throw IOException("Tidak ada koneksi internet", e)
                } catch (e: java.net.SocketTimeoutException) {
                    throw IOException("Pencari server tidak menjawab", e)
                }
            Ndt7.servers(body).ifEmpty { throw IOException("Tidak ada server yang tersedia") }
        }

    /** Satu perjalanan bolak-balik TCP, lebih jujur daripada permintaan HTTP penuh. */
    private fun handshake(address: InetSocketAddress): Double? = runCatching {
        Socket().use { s ->
            s.tcpNoDelay = true
            val t = System.nanoTime()
            s.connect(address, 2_000)
            (System.nanoTime() - t) / 1e6
        }
    }
        .getOrNull()

    private suspend fun address(server: SpeedServer): InetSocketAddress =
        withContext(Dispatchers.IO) {
            try {
                InetSocketAddress(InetAddress.getByName(URI(server.downloadUrl).host), 443)
            } catch (e: java.net.UnknownHostException) {
                throw IOException("Nama server tidak ditemukan", e)
            }
        }

    private suspend fun ping(server: SpeedServer): List<Double> {
        val target = address(server)
        val out = mutableListOf<Double>()
        repeat(PINGS) { i ->
            withContext(Dispatchers.IO) { handshake(target) }?.let(out::add)
            state.update {
                it.copy(
                    pingMs = Latency.median(out),
                    jitterMs = Latency.jitter(out),
                    progress = (i + 1f) / PINGS,
                )
            }
            delay(60)
        }
        if (out.isEmpty()) throw IOException("Server tidak menjawab ping")
        return out
    }

    private data class Leg(
        val mbps: Double,
        val bytes: Long,
        val pings: List<Double>,
        val loss: Double? = null,
        val minRtt: Double? = null,
    )

    private suspend fun download(server: SpeedServer): Leg {
        state.update { it.copy(phase = SpeedPhase.DOWNLOAD) }
        val bytes = AtomicLong()
        val last = AtomicReference<Ndt7.TcpInfo?>()
        val done = CompletableDeferred<Unit>()
        val opened = CompletableDeferred<Unit>()
        val socket =
            client.newWebSocket(
                request(server.downloadUrl),
                object : WebSocketListener() {
                    override fun onOpen(webSocket: WebSocket, response: Response) {
                        opened.complete(Unit)
                    }

                    override fun onMessage(webSocket: WebSocket, bytesIn: ByteString) {
                        bytes.addAndGet(bytesIn.size.toLong())
                    }

                    override fun onMessage(webSocket: WebSocket, text: String) {
                        bytes.addAndGet(text.length.toLong())
                        Ndt7.measurement(text)?.tcp?.let(last::set)
                    }

                    override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                        webSocket.close(1000, null)
                        done.complete(Unit)
                    }

                    override fun onFailure(
                        webSocket: WebSocket,
                        t: Throwable,
                        response: Response?,
                    ) {
                        fail(t, opened, done)
                    }
                },
            )
        return try {
            opened.await()
            val pings = mutableListOf<Double>()
            val meter =
                measure(server, done, pings, { bytes.get() }) { mbps, f, trace ->
                    state.update { it.copy(liveMbps = mbps, progress = f, downloadTrace = trace) }
                }
            if (meter.bytes == 0L) throw IOException("Server tidak mengirim data")
            val tcp = last.get()
            Leg(
                meter.result,
                meter.bytes,
                pings,
                tcp?.lossPercent,
                tcp?.minRttMicros?.takeIf { it > 0 }?.div(1000.0),
            )
        } finally {
            socket.cancel()
        }
    }

    private suspend fun upload(server: SpeedServer): Leg = coroutineScope {
        state.update { it.copy(phase = SpeedPhase.UPLOAD) }
        val queued = AtomicLong()
        val done = CompletableDeferred<Unit>()
        val opened = CompletableDeferred<Unit>()
        val socket =
            client.newWebSocket(
                request(server.uploadUrl),
                object : WebSocketListener() {
                    override fun onOpen(webSocket: WebSocket, response: Response) {
                        opened.complete(Unit)
                    }

                    override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                        webSocket.close(1000, null)
                        done.complete(Unit)
                    }

                    override fun onFailure(
                        webSocket: WebSocket,
                        t: Throwable,
                        response: Response?,
                    ) {
                        // Server boleh menutup jalur begitu waktunya habis.
                        fail(t, opened, done)
                    }
                },
            )
        try {
            opened.await()
            val pump = launch(Dispatchers.IO) { pump(socket, queued, done) }
            val pings = mutableListOf<Double>()
            val meter =
                measure(
                    server,
                    done,
                    pings,
                    { (queued.get() - socket.queueSize()).coerceAtLeast(0) },
                ) { mbps, f, trace ->
                    state.update { it.copy(liveMbps = mbps, progress = f, uploadTrace = trace) }
                }
            pump.cancel()
            if (meter.bytes == 0L) throw IOException("Server tidak menerima data")
            Leg(meter.result, meter.bytes, pings)
        } finally {
            socket.cancel()
        }
    }

    /** Mengirim data acak dan menjaga antrean tetap pendek supaya hitungan mendekati kenyataan. */
    private suspend fun CoroutineScope.pump(
        socket: WebSocket,
        queued: AtomicLong,
        done: CompletableDeferred<Unit>,
    ) {
        val seed = ByteArray(1 shl 20).also(java.util.Random(System.nanoTime())::nextBytes)
        var size = 1 shl 13
        var message = seed.toByteString(0, size)
        while (isActive && !done.isCompleted) {
            if (socket.queueSize() < maxOf(size * 4L, 1L shl 18)) {
                if (!socket.send(message)) return
                queued.addAndGet(size.toLong())
                val next = Ndt7.nextMessageSize(size, queued.get())
                if (next != size) {
                    size = next
                    message = seed.toByteString(0, size)
                }
            } else delay(2)
        }
    }

    private suspend fun measure(
        server: SpeedServer,
        done: CompletableDeferred<Unit>,
        pings: MutableList<Double>,
        count: () -> Long,
        report: (Double, Float, List<Float>) -> Unit,
    ): SpeedMeter = coroutineScope {
        val target = address(server)
        val probe =
            launch(Dispatchers.IO) {
                delay(1_500)
                while (isActive) {
                    handshake(target)?.let { synchronized(pings) { pings += it } }
                    delay(500)
                }
            }
        val meter = SpeedMeter()
        val trace = mutableListOf<Float>()
        val start = System.nanoTime()
        fun elapsed() = (System.nanoTime() - start) / 1_000_000
        while (!done.isCompleted && elapsed() < Ndt7.DURATION_MS) {
            meter.add(elapsed(), count())
            val live = meter.live
            if (trace.size < elapsed() / TRACE_MS) trace += live.toFloat()
            report(live, elapsed().toFloat() / Ndt7.DURATION_MS, trace.toList())
            delay(100)
        }
        meter.add(elapsed(), count())
        probe.cancel()
        meter
    }

    private fun request(url: String) =
        Request.Builder().url(url).header("Sec-WebSocket-Protocol", Ndt7.SUBPROTOCOL).build()

    private fun fail(
        t: Throwable,
        opened: CompletableDeferred<Unit>,
        done: CompletableDeferred<Unit>,
    ) {
        opened.completeExceptionally(IOException("Sambungan ke server tes terputus", t))
        done.complete(Unit)
    }

    companion object {
        private const val PINGS = 12
        private const val TRACE_MS = 200L
    }
}
