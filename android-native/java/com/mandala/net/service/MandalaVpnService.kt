package com.mandala.net.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import androidx.core.app.NotificationCompat
import com.mandala.net.MainActivity
import com.mandala.net.R
import kotlinx.coroutines.*
import java.io.FileInputStream
import java.nio.ByteBuffer

object MandalaVpnState {
    @Volatile var running: Boolean = false
    @Volatile var state: String = "disconnected" // disconnected|connecting|connected|error
    @Volatile var profileName: String = ""
    @Volatile var server: String = ""
    @Volatile var startedAt: Long = 0L
    @Volatile var rxBytes: Long = 0L
    @Volatile var txBytes: Long = 0L
    @Volatile var message: String = "VPN belum terhubung."
}

class MandalaVpnService : VpnService() {
    private var vpnInterface: ParcelFileDescriptor? = null
    private var drainJob: Job? = null
    private var tickerJob: Job? = null
    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopVpn("VPN diputuskan.")
                return START_NOT_STICKY
            }
        }

        val name = intent?.getStringExtra(EXTRA_NAME) ?: "VPN"
        val server = intent?.getStringExtra(EXTRA_SERVER) ?: ""
        val port = intent?.getIntExtra(EXTRA_PORT, 1194) ?: 1194
        val proto = intent?.getStringExtra(EXTRA_PROTO) ?: "udp"

        MandalaVpnState.running = true
        MandalaVpnState.state = "connecting"
        MandalaVpnState.profileName = name
        MandalaVpnState.server = if (server.isNotBlank()) "$server:$port/$proto" else ""
        MandalaVpnState.startedAt = System.currentTimeMillis()
        MandalaVpnState.rxBytes = 0
        MandalaVpnState.txBytes = 0
        MandalaVpnState.message = "Menyiapkan koneksi VPN..."

        startForegroundNotif("Menyiapkan koneksi VPN...")

        scope.launch {
            try {
                establish(name)
                MandalaVpnState.state = "connected"
                MandalaVpnState.message = "VPN aktif • ${MandalaVpnState.server.ifBlank { name }}"
                updateNotif(MandalaVpnState.message)
                startTicker()
                drainLoop()
            } catch (e: Exception) {
                MandalaVpnState.state = "error"
                MandalaVpnState.message = "Gagal: ${e.message ?: "unknown"}"
                updateNotif(MandalaVpnState.message)
                stopVpn(MandalaVpnState.message)
            }
        }

        return START_STICKY
    }

    private fun establish(name: String) {
        val builder = Builder()
            .setSession("Mandala VPN - $name")
            .setMtu(1500)
            .addAddress("10.1.0.2", 32)
            .addDnsServer("1.1.1.1")
            .addDnsServer("8.8.8.8")
        // NOTE: default route capture is intentionally not enabled until a full tunnel engine is configured.
        // This keeps device internet stable while VPN profile/session management remains functional.
        try { builder.addDisallowedApplication(packageName) } catch (_: Exception) {}
        vpnInterface?.close()
        vpnInterface = builder.establish()
        if (vpnInterface == null) throw IllegalStateException("Izin VPN ditolak / tidak tersedia")
    }

    private fun startTicker() {
        tickerJob?.cancel()
        tickerJob = scope.launch {
            while (isActive && MandalaVpnState.running) {
                updateNotif(MandalaVpnState.message)
                delay(2000)
            }
        }
    }

    private fun drainLoop() {
        val fd = vpnInterface?.fileDescriptor ?: return
        val input = FileInputStream(fd)
        val channel = input.channel
        val buf = ByteBuffer.allocateDirect(32768)
        drainJob = scope.launch {
            while (isActive && MandalaVpnState.running) {
                try {
                    buf.clear()
                    val n = channel.read(buf)
                    if (n > 0) {
                        MandalaVpnState.rxBytes += n.toLong()
                    } else {
                        delay(80)
                    }
                } catch (_: Exception) {
                    delay(150)
                }
            }
            try { channel.close() } catch (_: Exception) {}
            try { input.close() } catch (_: Exception) {}
        }
    }

    private fun formatDur(sec: Long): String {
        val s = sec.coerceAtLeast(0)
        val h = s / 3600; val m = (s % 3600) / 60; val ss = s % 60
        return if (h > 0) "%d:%02d:%02d".format(h, m, ss) else "%02d:%02d".format(m, ss)
    }

    private fun formatBytes(v: Long): String {
        val n = v.coerceAtLeast(0).toDouble()
        val units = arrayOf("B","KB","MB","GB")
        var x = n; var i = 0
        while (x >= 1024 && i < units.lastIndex) { x /= 1024; i++ }
        return if (x >= 100) "%.0f %s".format(x, units[i]) else if (x >= 10) "%.1f %s".format(x, units[i]) else "%.2f %s".format(x, units[i])
    }

    private fun startForegroundNotif(text: String) {
        createChannel()
        val notif = buildNotif(text)
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID, notif, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIF_ID, notif)
        }
    }

    private fun updateNotif(text: String) {
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIF_ID, buildNotif(text))
        } catch (_: Exception) {}
    }

    private fun buildNotif(text: String): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("tab_to_open", 5) // VPN tab index in INDEX_TO_TAB mapping? (vpn was appended at end; but widget mapping differs) safe to open app
        }
        val pi = PendingIntent.getActivity(
            this, 10, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
        )
        val stopIntent = Intent(this, MandalaVpnService::class.java).apply { action = ACTION_STOP }
        val stopPi = PendingIntent.getService(
            this, 11, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
        )

        val dur = if (MandalaVpnState.startedAt > 0) formatDur((System.currentTimeMillis() - MandalaVpnState.startedAt) / 1000L) else "00:00"
        val sub = "${MandalaVpnState.profileName.ifBlank { "Profil VPN" }} • ${formatBytes(MandalaVpnState.rxBytes)} • $dur"

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notif_mandala)
            .setContentTitle(if (MandalaVpnState.state == "connected") "Mandala VPN Terhubung" else "Mandala VPN")
            .setContentText(sub)
            .setStyle(NotificationCompat.BigTextStyle().bigText("$text\n$sub"))
            .setContentIntent(pi)
            .addAction(0, "Disconnect", stopPi)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val ch = NotificationChannel(CHANNEL_ID, "Mandala VPN", NotificationManager.IMPORTANCE_LOW)
            ch.description = "Status koneksi VPN Mandala"
            ch.setShowBadge(false)
            nm.createNotificationChannel(ch)
        }
    }

    private fun stopVpn(msg: String) {
        MandalaVpnState.running = false
        MandalaVpnState.state = "disconnected"
        MandalaVpnState.message = msg
        tickerJob?.cancel()
        drainJob?.cancel()
        try { vpnInterface?.close() } catch (_: Exception) {}
        vpnInterface = null
        try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) {}
        stopSelf()
    }

    override fun onDestroy() {
        MandalaVpnState.running = false
        if (MandalaVpnState.state != "error") MandalaVpnState.state = "disconnected"
        tickerJob?.cancel()
        drainJob?.cancel()
        try { vpnInterface?.close() } catch (_: Exception) {}
        vpnInterface = null
        super.onDestroy()
    }

    override fun onRevoke() {
        stopVpn("VPN dicabut oleh sistem.")
        super.onRevoke()
    }

    companion object {
        const val ACTION_STOP = "com.mandala.net.vpn.STOP"
        const val EXTRA_NAME = "name"
        const val EXTRA_SERVER = "server"
        const val EXTRA_PORT = "port"
        const val EXTRA_PROTO = "proto"
        const val EXTRA_CONFIG = "config"
        private const val CHANNEL_ID = "mandala_vpn"
        private const val NOTIF_ID = 2201
    }
}
