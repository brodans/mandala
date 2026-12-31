package com.mandala.net.service

import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import android.system.StructPollfd
import android.util.Log
import androidx.core.content.ContextCompat
import com.mandala.core.text.Formats
import com.mandala.core.vpn.SstpSession
import com.mandala.core.vpn.SstpTunnel
import com.mandala.core.vpn.TunnelConfig
import com.mandala.core.vpn.VpnServer
import com.mandala.net.Graph
import com.mandala.net.data.EventKind
import com.mandala.net.data.Traffic
import com.mandala.net.data.WireGuardProfile
import com.mandala.net.graph
import com.mandala.net.platform.Notifications
import com.mandala.net.platform.Special
import com.mandala.net.ui.Screen
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import java.io.FileOutputStream
import kotlin.concurrent.thread
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class VpnStatus(val label: String) {
    OFF("Tidak terhubung"),
    CONNECTING("Menghubungkan"),
    ON("Terhubung"),
    RECONNECTING("Menyambung ulang"),
    BLOCKING("Terputus, internet ditahan"),
}

data class VpnView(
    val status: VpnStatus = VpnStatus.OFF,
    val step: String = "",
    val server: VpnServer? = null,
    val profile: String? = null,
    val since: Long = 0,
    val received: Long = 0,
    val sent: Long = 0,
    val rate: Traffic = Traffic(),
    val address: String? = null,
    val problem: String? = null,
) {
    val busy: Boolean
        get() = status == VpnStatus.CONNECTING || status == VpnStatus.RECONNECTING

    val active: Boolean
        get() = status != VpnStatus.OFF

    val title: String
        get() = server?.let { "${it.flag} ${it.countryName}" } ?: profile ?: "Otomatis"
}

/**
 * Pintu tunggal untuk VPN. Android hanya mengizinkan satu VPN, jadi firewall dijeda selama ini
 * menyala.
 */
class VpnControl(private val graph: Graph) {
    private val context = graph.context
    private val state = MutableStateFlow(VpnView())
    val flow: StateFlow<VpnView> = state.asStateFlow()

    private val wireGuard by lazy { GoBackend(context) }
    private var wgJob: Job? = null
    private var searching: Job? = null

    private val wgTunnel =
        object : Tunnel {
            override fun getName() = "mandala"

            override fun onStateChange(newState: Tunnel.State) {
                if (newState == Tunnel.State.DOWN && state.value.profile != null) wgStopped()
            }
        }

    internal fun update(change: (VpnView) -> VpnView) = state.update(change)

    /** Pemanggil sudah memastikan izin VPN lewat VpnService.prepare. */
    fun connect(server: VpnServer?) {
        if (state.value.busy || !ready()) return
        if (state.value.profile != null) disconnect()
        searching?.cancel()
        searching =
            graph.scope.launch {
                graph.firewall.suspendForVpn()
                state.value =
                    VpnView(
                        VpnStatus.CONNECTING,
                        if (server == null) "Mencari server tercepat" else "Membuka jalur",
                        server,
                    )
                graph.vpnCatalog.ensure()
                startService(server)
            }
    }

    /** Android hanya melindungi jalur milik aplikasi yang terakhir disiapkan sebagai VPN. */
    private fun ready(): Boolean {
        if (Special.vpnReady(context)) return true
        state.update {
            it.copy(problem = "Izin VPN belum diberikan. Buka Mandala lalu sambungkan.")
        }
        return false
    }

    private fun startService(server: VpnServer?) {
        graph.settings.vpnServer.value = server
        ContextCompat.startForegroundService(
            context,
            Intent(context, TunnelService::class.java).setAction(TunnelService.CONNECT),
        )
    }

    fun connect(profile: WireGuardProfile) {
        if (state.value.busy || !ready()) return
        if (state.value.server != null) disconnect()
        graph.settings.wireGuardActive.value = profile.name
        wgJob?.cancel()
        wgJob =
            graph.scope.launch(Dispatchers.IO) {
                graph.firewall.suspendForVpn()
                state.value =
                    VpnView(VpnStatus.CONNECTING, "Membuka WireGuard", profile = profile.name)
                try {
                    val config = Config.parse(profile.config.byteInputStream())
                    wireGuard.setState(wgTunnel, Tunnel.State.UP, config)
                    state.update {
                        it.copy(
                            status = VpnStatus.ON,
                            step = "",
                            since = System.currentTimeMillis(),
                        )
                    }
                    graph.log(EventKind.VPN, "WireGuard terhubung", profile.name)
                    watchWireGuard()
                } catch (e: Exception) {
                    if (e is kotlinx.coroutines.CancellationException) throw e
                    val message = e.message ?: "Konfigurasi WireGuard tidak bisa dipakai"
                    graph.log(EventKind.VPN, "WireGuard gagal", message, problem = true)
                    state.value = VpnView(problem = message)
                    graph.firewall.resumeAfterVpn()
                }
            }
    }

    private suspend fun watchWireGuard() {
        while (graph.scope.isActive && state.value.profile != null) {
            val s = wireGuard.getStatistics(wgTunnel)
            state.update { v ->
                v.copy(
                    received = s.totalRx(),
                    sent = s.totalTx(),
                    rate =
                        Traffic(
                            (s.totalRx() - v.received).coerceAtLeast(0),
                            (s.totalTx() - v.sent).coerceAtLeast(0),
                        ),
                )
            }
            Notifications.show(context, Notifications.ID_VPN, notification(context, state.value))
            delay(1_000)
        }
    }

    private fun wgStopped() {
        Notifications.cancel(context, Notifications.ID_VPN)
        state.value = VpnView()
        graph.firewall.resumeAfterVpn()
    }

    fun disconnect() {
        searching?.cancel()
        val profile = state.value.profile
        if (profile != null) {
            wgJob?.cancel()
            graph.scope.launch(Dispatchers.IO) {
                runCatching { wireGuard.setState(wgTunnel, Tunnel.State.DOWN, null) }
                graph.log(EventKind.VPN, "WireGuard diputus", profile)
                if (state.value.profile != null) wgStopped()
            }
            return
        }
        val running = TunnelService.current
        if (running != null) running.shutdown()
        else {
            state.value = VpnView()
            graph.firewall.resumeAfterVpn()
        }
    }

    /** Dipakai widget dan ubin: memakai pilihan terakhir. */
    fun toggle() {
        if (state.value.active) disconnect()
        else {
            val profile =
                graph.settings.wireGuard.value.firstOrNull {
                    it.name == graph.settings.wireGuardActive.value
                }
            if (profile != null) connect(profile) else connect(graph.settings.vpnServer.value)
        }
    }

    companion object {
        fun notification(context: Context, v: VpnView) =
            Notifications.ongoing(context, Notifications.VPN, Screen.VPN)
                .setContentTitle(
                    if (v.status == VpnStatus.ON) "VPN terhubung · ${v.title}"
                    else "VPN · ${v.status.label}"
                )
                .setContentText(
                    when (v.status) {
                        VpnStatus.ON ->
                            "↓ ${Formats.bytesPerSecond(v.rate.down)}  ↑ ${Formats.bytesPerSecond(v.rate.up)}  ·  total ${Formats.bytes(v.received + v.sent)}"
                        else -> v.step.ifBlank { v.title }
                    }
                )
                .apply {
                    if (v.since > 0) setWhen(v.since).setShowWhen(true).setUsesChronometer(true)
                }
                .addAction(
                    0,
                    "Putuskan",
                    Notifications.service(
                        context,
                        TunnelService::class.java,
                        TunnelService.DISCONNECT,
                        41,
                    ),
                )
                .build()
    }
}

/** VPN SSTP. Terowongan dan antarmuka jaringan hidup di satu thread kerja. */
class TunnelService : VpnService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var worker: Job? = null
    private var meter: Job? = null
    @Volatile private var tunnel: SstpTunnel? = null
    @Volatile private var tun: ParcelFileDescriptor? = null
    @Volatile private var stopping = false
    @Volatile private var underlying: Network? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    override fun onCreate() {
        super.onCreate()
        current = this
        watchNetwork()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val type =
            if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED
            else 0
        val ok =
            Notifications.startForeground(
                this,
                Notifications.ID_VPN,
                VpnControl.notification(this, graph.vpn.flow.value),
                type,
            )
        if (intent?.action == DISCONNECT) {
            graph.vpn.disconnect()
            if (worker == null) stopSelf()
            return START_NOT_STICKY
        }
        if (!ok && Build.VERSION.SDK_INT >= 34)
            Log.w("Mandala", "VPN berjalan tanpa layanan latar depan")
        // Tanpa action kita berarti Android menyalakan VPN Selalu Aktif.
        stopping = false
        worker?.cancel()
        tunnel?.close()
        worker = scope.launch { session(graph.settings.vpnServer.value) }
        startMeter()
        return START_STICKY
    }

    override fun onRevoke() {
        graph.log(EventKind.VPN, "VPN diambil alih aplikasi lain", problem = true)
        shutdown()
    }

    override fun onDestroy() {
        scope.cancel()
        tunnel?.close()
        closeTun()
        networkCallback?.let {
            runCatching {
                getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(it)
            }
        }
        if (current === this) current = null
        super.onDestroy()
    }

    fun shutdown() {
        if (stopping) return
        stopping = true
        val server = graph.vpn.flow.value.server
        worker?.cancel()
        meter?.cancel()
        // Paket penutup dikirim lewat jaringan, jadi tidak boleh di main thread.
        thread(name = "vpn-tutup") {
            tunnel?.close()
            closeTun()
            graph.log(EventKind.VPN, "VPN diputus", server?.countryName.orEmpty())
            graph.vpn.update {
                VpnView(problem = it.problem.takeIf { _ -> it.status != VpnStatus.ON })
            }
            graph.firewall.resumeAfterVpn()
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
    }

    private suspend fun session(chosen: VpnServer?) {
        prepare(this)
        graph.vpnCatalog.ensure()
        var failures = 0
        val queue = ArrayDeque<VpnServer>()
        while (scope.isActive && !stopping) {
            if (queue.isEmpty()) queue += if (chosen != null) listOf(chosen) else fastest()
            val server = queue.removeFirstOrNull()
            if (server == null) {
                giveUp("Tidak ada server yang menjawab. Periksa internet Anda.")
                return
            }
            val connected = withContext(Dispatchers.IO) { attempt(server) }
            if (stopping) return
            failures = if (connected) 0 else failures + 1
            if (!connected) graph.vpnCatalog.markDead(server)
            val limit = if (chosen != null) RETRIES else MAX_SERVERS
            if (failures >= limit || (connected && !graph.settings.vpnReconnect.value)) {
                giveUp(graph.vpn.flow.value.problem ?: "Server terputus")
                return
            }
            if (connected)
                graph.log(
                    EventKind.VPN,
                    "VPN terputus, menyambung ulang",
                    server.countryName,
                    problem = true,
                )
            graph.vpn.update {
                it.copy(
                    status =
                        if (connected || tun != null) VpnStatus.RECONNECTING
                        else VpnStatus.CONNECTING,
                    since = 0,
                )
            }
            // Server otomatis langsung pindah ke berikutnya; server pilihan diberi jeda.
            if (chosen != null) delay(1_000L * failures.coerceIn(1, 5))
        }
    }

    /**
     * Menguji beberapa server terbaik sekaligus, lalu mengurutkan dari yang paling cepat menjawab.
     */
    private suspend fun fastest(): List<VpnServer> {
        graph.vpn.update { it.copy(step = "Mencari server tercepat") }
        val known = graph.vpnCatalog.list.value
        val candidates =
            known.servers.filter { known.latency[it.id] != -1L }.ifEmpty { known.servers }.take(24)
        val times = graph.vpnCatalog.test(candidates)
        return candidates
            .filter { (times[it.id] ?: -1) > 0 }
            .sortedBy { times.getValue(it.id) / (1 + it.speedMbps.coerceAtMost(500.0) / 250) }
    }

    /** Mengembalikan true bila sempat terhubung. Memblokir sampai terputus. */
    private fun attempt(server: VpnServer): Boolean {
        graph.vpn.update { it.copy(server = server, step = "Membuka jalur") }
        val t =
            SstpTunnel(server.endpoint, protect = ::protect) { phase ->
                if (phase != SstpSession.Phase.READY)
                    graph.vpn.update { it.copy(step = phase.label) }
            }
        tunnel = t
        var connected = false
        try {
            val config = t.connect()
            val old = tun
            val fd = establish(config, server) ?: throw IllegalStateException("Izin VPN dicabut")
            tun = fd
            // Antarmuka lama ditutup setelah yang baru siap supaya tidak ada paket lolos.
            old?.let { runCatching { it.close() } }
            connected = true
            underlying = physical()
            graph.vpn.update {
                it.copy(
                    status = VpnStatus.ON,
                    step = "",
                    since = System.currentTimeMillis(),
                    address = config.address,
                    problem = null,
                    received = 0,
                    sent = 0,
                )
            }
            graph.log(EventKind.VPN, "VPN terhubung", "${server.countryName} · ${server.ip}")
            thread(name = "vpn-kirim") { upstream(fd, t) }
            FileOutputStream(fd.fileDescriptor).let { out ->
                t.run { packet, at, n ->
                    try {
                        out.write(packet, at, n)
                    } catch (e: java.io.IOException) {
                        // Antrean kernel penuh: paket ini dibuang seperti pada jaringan biasa.
                        if ((e.cause as? ErrnoException)?.errno != OsConstants.EAGAIN) throw e
                    }
                }
            }
        } catch (e: Exception) {
            Log.w("Mandala", "VPN ${server.id}: ${e.message}")
            if (!stopping) graph.vpn.update { it.copy(problem = e.message) }
            return connected
        } finally {
            t.close()
            if (!graph.settings.vpnKillSwitch.value) closeTun()
        }
    }

    /** Membaca paket dari aplikasi dan mengirimnya ke server. */
    private fun upstream(fd: ParcelFileDescriptor, t: SstpTunnel) {
        val buffer = ByteArray(32 * 1024)
        val poll =
            StructPollfd().apply {
                this.fd = fd.fileDescriptor
                events = OsConstants.POLLIN.toShort()
            }
        try {
            while (!stopping && tun === fd && tunnel === t) {
                if (Os.poll(arrayOf(poll), 1_000) <= 0) continue
                val n =
                    try {
                        Os.read(fd.fileDescriptor, buffer, 0, buffer.size)
                    } catch (e: ErrnoException) {
                        if (e.errno == OsConstants.EAGAIN || e.errno == OsConstants.EINTR) continue
                        throw e
                    }
                // Hanya IPv4 yang dilayani server.
                if (n > 0 && buffer[0].toInt() ushr 4 and 0xF == 4) t.sendIp(buffer, n)
            }
        } catch (e: Exception) {
            Log.w("Mandala", "Pengirim VPN berhenti: ${e.message}")
            t.close()
        }
    }

    private fun establish(config: TunnelConfig, server: VpnServer): ParcelFileDescriptor? {
        val b =
            Builder()
                .setSession("Mandala · ${server.countryName}")
                .setMtu(config.mtu)
                .addAddress(config.address, 32)
                .setConfigureIntent(Notifications.open(this, Screen.VPN))
        val dns = config.dns.ifEmpty { listOf("1.1.1.1", "8.8.8.8") }
        dns.forEach { b.addDnsServer(it) }
        if (graph.settings.vpnLocalNetwork.value) {
            PUBLIC_ROUTES.forEach { (ip, prefix) -> b.addRoute(ip, prefix) }
            dns.forEach { b.addRoute(it, 32) }
        } else b.addRoute("0.0.0.0", 0)
        graph.settings.vpnBypass.value.forEach { p ->
            runCatching { b.addDisallowedApplication(p) }
        }
        if (Build.VERSION.SDK_INT >= 29) b.setMetered(false)
        return b.establish()
    }

    private fun giveUp(message: String) {
        graph.log(EventKind.VPN, "VPN gagal", message, problem = true)
        if (tun != null && graph.settings.vpnKillSwitch.value) {
            graph.vpn.update {
                it.copy(
                    status = VpnStatus.BLOCKING,
                    step = "Putuskan VPN untuk membuka internet",
                    problem = message,
                    since = 0,
                )
            }
            Notifications.show(
                this,
                Notifications.ID_VPN,
                VpnControl.notification(this, graph.vpn.flow.value),
            )
        } else {
            graph.vpn.update { it.copy(problem = message) }
            shutdown()
        }
    }

    private fun closeTun() {
        val fd = tun
        tun = null
        runCatching { fd?.close() }
    }

    private fun startMeter() {
        meter?.cancel()
        meter = scope.launch {
            while (isActive) {
                val t = tunnel
                if (t != null)
                    graph.vpn.update { v ->
                        if (v.status != VpnStatus.ON) v.copy(rate = Traffic())
                        else {
                            val rx = t.received.get()
                            val tx = t.sent.get()
                            v.copy(
                                received = rx,
                                sent = tx,
                                rate =
                                    Traffic(
                                        (rx - v.received).coerceAtLeast(0),
                                        (tx - v.sent).coerceAtLeast(0),
                                    ),
                            )
                        }
                    }
                Notifications.show(
                    this@TunnelService,
                    Notifications.ID_VPN,
                    VpnControl.notification(this@TunnelService, graph.vpn.flow.value),
                )
                delay(1_000)
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun physical(): Network? {
        val m = getSystemService(ConnectivityManager::class.java)
        return m.allNetworks.firstOrNull { n ->
            m.getNetworkCapabilities(n)?.let {
                it.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN) &&
                    it.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            } == true
        }
    }

    /** Begitu jaringan yang dipakai hilang, terowongan ditutup supaya langsung disambung ulang. */
    private fun watchNetwork() {
        val request =
            NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
                .build()
        val callback =
            object : ConnectivityManager.NetworkCallback() {
                override fun onLost(network: Network) {
                    if (network == underlying && graph.vpn.flow.value.status == VpnStatus.ON)
                        thread { tunnel?.close() }
                }
            }
        networkCallback = callback
        runCatching {
            getSystemService(ConnectivityManager::class.java)
                .registerNetworkCallback(request, callback)
        }
    }

    companion object {
        const val CONNECT = "com.mandala.net.VPN_SAMBUNG"
        const val DISCONNECT = "com.mandala.net.VPN_PUTUS"
        private const val RETRIES = 4
        private const val MAX_SERVERS = 8

        @Volatile
        var current: TunnelService? = null
            private set

        /** Seluruh IPv4 kecuali 10/8, 172.16/12, 192.168/16, dan multicast. */
        val PUBLIC_ROUTES =
            listOf(
                "0.0.0.0" to 5,
                "8.0.0.0" to 7,
                "11.0.0.0" to 8,
                "12.0.0.0" to 6,
                "16.0.0.0" to 4,
                "32.0.0.0" to 3,
                "64.0.0.0" to 2,
                "128.0.0.0" to 3,
                "160.0.0.0" to 5,
                "168.0.0.0" to 6,
                "172.0.0.0" to 12,
                "172.32.0.0" to 11,
                "172.64.0.0" to 10,
                "172.128.0.0" to 9,
                "173.0.0.0" to 8,
                "174.0.0.0" to 7,
                "176.0.0.0" to 4,
                "192.0.0.0" to 9,
                "192.128.0.0" to 11,
                "192.160.0.0" to 13,
                "192.169.0.0" to 16,
                "192.170.0.0" to 15,
                "192.172.0.0" to 14,
                "192.176.0.0" to 12,
                "192.192.0.0" to 10,
                "193.0.0.0" to 8,
                "194.0.0.0" to 7,
                "196.0.0.0" to 6,
                "200.0.0.0" to 5,
                "208.0.0.0" to 4,
            )
    }
}
