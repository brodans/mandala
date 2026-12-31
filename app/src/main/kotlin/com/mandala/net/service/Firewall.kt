package com.mandala.net.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.PowerManager
import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import android.system.StructPollfd
import android.util.Log
import androidx.core.content.ContextCompat
import com.mandala.core.firewall.AppRule
import com.mandala.core.firewall.FirewallRules
import com.mandala.core.firewall.IpPacket
import com.mandala.core.firewall.Link
import com.mandala.core.firewall.PacketInfo
import com.mandala.core.text.Formats
import com.mandala.net.Graph
import com.mandala.net.data.BlockedTraffic
import com.mandala.net.data.EventKind
import com.mandala.net.graph
import com.mandala.net.platform.Notifications
import com.mandala.net.platform.Special
import com.mandala.net.ui.Screen
import java.net.InetSocketAddress
import java.util.concurrent.ConcurrentHashMap
import kotlin.concurrent.thread
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class AppBlocked(val packets: Int, val bytes: Long, val last: String, val at: Long)

data class FirewallView(
    val running: Boolean = false,
    /** Dijeda karena VPN sedang memakai satu-satunya jalur yang disediakan Android. */
    val pausedByVpn: Boolean = false,
    val blockedApps: Set<String> = emptySet(),
    val link: Link = Link.NONE,
    val lockdown: Boolean = false,
    val packets: Int = 0,
    val bytes: Long = 0,
    val perApp: Map<String, AppBlocked> = emptyMap(),
    val problem: String? = null,
)

class FirewallControl(private val graph: Graph) {
    private val context = graph.context
    private val state = MutableStateFlow(FirewallView())
    val flow: StateFlow<FirewallView> = state.asStateFlow()

    internal fun update(change: (FirewallView) -> FirewallView) = state.update(change)

    /** Pemanggil sudah memastikan izin VPN. */
    fun start() {
        graph.settings.firewallOn.value = true
        if (graph.vpn.flow.value.active) {
            state.update { it.copy(pausedByVpn = true) }
            return
        }
        launchService()
    }

    private fun launchService() {
        if (!Special.vpnReady(context)) {
            state.update { it.copy(problem = "Izin VPN belum diberikan") }
            return
        }
        runCatching {
            ContextCompat.startForegroundService(
                context,
                Intent(context, FirewallService::class.java),
            )
        }
            .onFailure { e -> state.update { it.copy(problem = e.message) } }
    }

    fun stop() {
        graph.settings.firewallOn.value = false
        FirewallService.current?.shutdown()
        state.value = FirewallView()
    }

    fun toggle() = if (graph.settings.firewallOn.value) stop() else start()

    internal fun suspendForVpn() {
        if (!graph.settings.firewallOn.value) return
        FirewallService.current?.shutdown()
        state.update { FirewallView(pausedByVpn = true) }
    }

    internal fun resumeAfterVpn() {
        if (!graph.settings.firewallOn.value) return
        state.update { it.copy(pausedByVpn = false) }
        launchService()
    }
}

/**
 * Menahan lalu lintas aplikasi terpilih. Aplikasi itu dialihkan ke antarmuka VPN lokal yang
 * membuang paketnya, sedangkan aplikasi lain tetap memakai jaringan biasa tanpa lewat sini.
 */
class FirewallService : VpnService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    @Volatile private var tun: ParcelFileDescriptor? = null
    @Volatile private var stopping = false
    private val screenOn = MutableStateFlow(true)
    private val pending = ConcurrentHashMap<Triple<String, String, String>, Pair<Int, Long>>()
    private var applied: Set<String>? = null

    private val receiver =
        object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                when (intent.action) {
                    Intent.ACTION_SCREEN_ON -> screenOn.value = true
                    Intent.ACTION_SCREEN_OFF -> screenOn.value = false
                    Intent.ACTION_PACKAGE_ADDED -> {
                        val name = intent.data?.schemeSpecificPart ?: return
                        if (!intent.getBooleanExtra(Intent.EXTRA_REPLACING, false)) added(name)
                    }
                }
            }
        }

    override fun onCreate() {
        super.onCreate()
        current = this
        screenOn.value = getSystemService(PowerManager::class.java).isInteractive
        val screen =
            IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_ON)
                addAction(Intent.ACTION_SCREEN_OFF)
            }
        val packages = IntentFilter(Intent.ACTION_PACKAGE_ADDED).apply { addDataScheme("package") }
        ContextCompat.registerReceiver(this, receiver, screen, ContextCompat.RECEIVER_EXPORTED)
        ContextCompat.registerReceiver(this, receiver, packages, ContextCompat.RECEIVER_EXPORTED)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val type =
            if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED
            else 0
        Notifications.startForeground(
            this,
            Notifications.ID_FIREWALL,
            notification(graph.firewall.flow.value),
            type,
        )
        when (intent?.action) {
            STOP -> {
                graph.firewall.stop()
                stopSelf()
                return START_NOT_STICKY
            }
            LOCK -> graph.settings.firewallLockdown.value = !graph.settings.firewallLockdown.value
        }
        if (!graph.settings.firewallOn.value) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (!graph.firewall.flow.value.running) begin()
        return START_STICKY
    }

    private fun begin() {
        graph.firewall.update { FirewallView(running = true) }
        graph.log(EventKind.FIREWALL, "Firewall menyala", graph.settings.currentProfile.name)
        val s = graph.settings
        scope.launch {
            combine(
                    combine(
                        s.firewallProfiles.flow,
                        s.firewallProfile.flow,
                        s.firewallLockdown.flow,
                    ) { _, _, lock ->
                        lock
                    },
                    graph.network.state,
                    screenOn,
                    graph.apps.all,
                ) { lock, _, screen, apps ->
                    val link = graph.network.underlying()
                    val names = apps.orEmpty().map { it.packageName }
                    Triple(
                        link,
                        lock,
                        FirewallRules.blocked(
                            s.currentProfile,
                            link,
                            names,
                            packageName,
                            lock,
                            screen,
                        ),
                    )
                }
                .collectLatest { (link, lock, blocked) ->
                    delay(150)
                    apply(blocked)
                    graph.firewall.update {
                        it.copy(link = link, lockdown = lock, blockedApps = blocked)
                    }
                    notifyState()
                }
        }
        scope.launch {
            while (isActive) {
                delay(FLUSH_MS)
                flush()
            }
        }
    }

    /**
     * Daftar kosong berarti tanpa antarmuka, karena VPN tanpa daftar akan menangkap semua aplikasi.
     */
    @Synchronized
    private fun apply(blocked: Set<String>) {
        if (blocked == applied || stopping) return
        val old = tun
        if (blocked.isEmpty()) {
            tun = null
            runCatching { old?.close() }
            applied = blocked
            return
        }
        val b =
            Builder()
                .setSession("Mandala Firewall")
                .addAddress(ADDRESS4, 32)
                .addAddress(ADDRESS6, 128)
                .addRoute("0.0.0.0", 0)
                .addRoute("::", 0)
                .addDnsServer(DNS)
                .setMtu(1500)
                .setConfigureIntent(Notifications.open(this, Screen.FIREWALL))
        if (Build.VERSION.SDK_INT >= 29) b.setMetered(false)
        val added = blocked.count { runCatching { b.addAllowedApplication(it) }.isSuccess }
        val fd = if (added == 0) null else runCatching { b.establish() }.getOrNull()
        if (fd == null) {
            graph.firewall.update {
                it.copy(problem = "Android menolak menyalakan firewall. Buka lagi izinnya.")
            }
            return
        }
        tun = fd
        applied = blocked
        runCatching { old?.close() }
        graph.firewall.update { it.copy(problem = null) }
        thread(name = "firewall") { drain(fd) }
    }

    private fun drain(fd: ParcelFileDescriptor) {
        val buffer = ByteArray(32 * 1024)
        val poll =
            StructPollfd().apply {
                this.fd = fd.fileDescriptor
                events = OsConstants.POLLIN.toShort()
            }
        try {
            while (!stopping && tun === fd) {
                if (Os.poll(arrayOf(poll), 1_000) <= 0) continue
                val n =
                    try {
                        Os.read(fd.fileDescriptor, buffer, 0, buffer.size)
                    } catch (e: ErrnoException) {
                        if (e.errno == OsConstants.EAGAIN || e.errno == OsConstants.EINTR) continue
                        throw e
                    }
                if (n > 0) IpPacket.read(buffer, n)?.let(::count)
            }
        } catch (e: Exception) {
            Log.i("Mandala", "Pembaca firewall berhenti: ${e.message}")
        }
    }

    private val owners = ConcurrentHashMap<String, String>()

    private fun owner(p: PacketInfo): String {
        if (p.dnsQuery != null || p.destination == DNS) return NAMES
        if (
            Build.VERSION.SDK_INT < 29 ||
                (p.protocol != PacketInfo.TCP && p.protocol != PacketInfo.UDP)
        )
            return UNKNOWN
        val key = "${p.protocol}/${p.sourcePort}/${p.destination}/${p.destinationPort}"
        owners[key]?.let {
            return it
        }
        val uid = runCatching {
            getSystemService(ConnectivityManager::class.java)
                .getConnectionOwnerUid(
                    p.protocol,
                    InetSocketAddress(p.source, p.sourcePort),
                    InetSocketAddress(p.destination, p.destinationPort),
                )
        }
            .getOrDefault(-1)
        val name = graph.apps.packageOf(uid) ?: UNKNOWN
        if (owners.size > 2_000) owners.clear()
        if (name != UNKNOWN) owners[key] = name
        return name
    }

    private fun count(p: PacketInfo) {
        if (p.version == 6 && p.destination.startsWith("ff")) return
        val app = owner(p)
        val target =
            p.dnsQuery
                ?: if (p.destinationPort > 0) "${p.destination}:${p.destinationPort}"
                else p.destination
        pending.merge(
            Triple(app, target, if (p.dnsQuery != null) "DNS" else p.protocolName),
            1 to p.size.toLong(),
        ) { a, b ->
            a.first + b.first to a.second + b.second
        }
        val now = System.currentTimeMillis()
        graph.firewall.update { v ->
            val old = v.perApp[app]
            val next = AppBlocked((old?.packets ?: 0) + 1, (old?.bytes ?: 0) + p.size, target, now)
            v.copy(
                packets = v.packets + 1,
                bytes = v.bytes + p.size,
                perApp = v.perApp + (app to next),
            )
        }
    }

    private fun flush() {
        val batch = pending.keys.toList().mapNotNull { k -> pending.remove(k)?.let { k to it } }
        batch
            .sortedByDescending { it.second.first }
            .take(25)
            .forEach { (k, n) ->
                graph.blockedTraffic.add(
                    BlockedTraffic(k.first, k.second, k.third, n.first, n.second)
                )
            }
        if (batch.isNotEmpty()) notifyState()
    }

    private fun added(name: String) {
        val profile = graph.settings.currentProfile
        if (!profile.blockNew || profile.allowOnly || name in profile.rules) return
        graph.settings.changeProfile {
            it.copy(rules = it.rules + (name to AppRule(wifi = true, mobile = true)))
        }
        val label = graph.apps.label(name)
        graph.log(EventKind.FIREWALL, "Aplikasi baru diblokir", label)
        Notifications.alert(
            this,
            2000 + name.hashCode() % 500,
            "$label diblokir",
            "Aplikasi baru ini belum boleh memakai internet. Ketuk untuk mengubahnya.",
            Screen.FIREWALL,
        )
    }

    private fun notifyState() {
        if (!stopping)
            Notifications.show(
                this,
                Notifications.ID_FIREWALL,
                notification(graph.firewall.flow.value),
            )
    }

    private fun notification(v: FirewallView) =
        Notifications.ongoing(this, Notifications.FIREWALL, Screen.FIREWALL)
            .setContentTitle(
                if (v.lockdown) "Firewall · internet dikunci"
                else "Firewall · ${v.blockedApps.size} aplikasi diblokir"
            )
            .setContentText(
                if (v.packets == 0) "Belum ada lalu lintas yang ditahan"
                else
                    "${Formats.whole(v.packets.toLong())} paket ditahan · ${Formats.bytes(v.bytes)}"
            )
            .addAction(
                0,
                if (v.lockdown) "Buka kunci" else "Kunci semua",
                Notifications.service(this, FirewallService::class.java, LOCK, 51),
            )
            .addAction(
                0,
                "Matikan",
                Notifications.service(this, FirewallService::class.java, STOP, 52),
            )
            .build()

    override fun onRevoke() {
        graph.log(EventKind.FIREWALL, "Firewall diambil alih VPN lain", problem = true)
        graph.settings.firewallOn.value = false
        shutdown()
        graph.firewall.update {
            FirewallView(problem = "VPN lain mengambil alih, jadi firewall berhenti.")
        }
    }

    fun shutdown() {
        if (stopping) return
        stopping = true
        flush()
        val fd = tun
        tun = null
        runCatching { fd?.close() }
        scope.cancel()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
        if (current === this) current = null
    }

    override fun onDestroy() {
        shutdown()
        runCatching { unregisterReceiver(receiver) }
        super.onDestroy()
    }

    companion object {
        const val STOP = "com.mandala.net.FIREWALL_HENTI"
        const val LOCK = "com.mandala.net.FIREWALL_KUNCI"
        const val UNKNOWN = "?"
        const val NAMES = "dns"
        private const val ADDRESS4 = "10.111.222.1"
        private const val ADDRESS6 = "fd00:6d61:6e64::1"
        private const val DNS = "10.111.222.2"
        private const val FLUSH_MS = 15_000L

        @Volatile
        var current: FirewallService? = null
            private set
    }
}
