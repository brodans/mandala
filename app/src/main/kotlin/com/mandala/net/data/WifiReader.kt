package com.mandala.net.data

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.wifi.ScanResult
import android.net.wifi.WifiInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.SystemClock
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import com.mandala.core.wifi.AccessPoint
import com.mandala.core.wifi.Elements
import com.mandala.core.wifi.RssiHistory
import com.mandala.core.wifi.Security
import com.mandala.core.wifi.WifiMath
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** Daftar pemilik awalan MAC dari registri IEEE. */
class OuiBook(private val context: Context) {
    private val table: Pair<IntArray, Array<String>> by lazy {
        val keys = ArrayList<Int>(42_000)
        val names = ArrayList<String>(42_000)
        context.assets.open("oui.tsv").bufferedReader().useLines { lines ->
            lines.forEach { line ->
                val tab = line.indexOf('\t')
                if (tab == 6) {
                    keys += line.substring(0, 6).toInt(16)
                    names += line.substring(7).intern()
                }
            }
        }
        keys.toIntArray() to names.toTypedArray()
    }

    fun vendor(mac: String): String? {
        val hex = mac.filter { it.isLetterOrDigit() }
        val key = hex.take(6).toIntOrNull(16) ?: return null
        // Bit kedua menandai alamat acak yang tidak terdaftar.
        if (key and 0x020000 != 0) return null
        val at = table.first.binarySearch(key)
        return if (at >= 0) table.second[at] else null
    }
}

data class WifiLink(
    val ssid: String,
    val bssid: String,
    val rssi: Int,
    val frequency: Int,
    val linkSpeed: Int?,
    val rxSpeed: Int?,
    val maxSpeed: Int?,
    val standard: String,
    val security: String?,
)

data class WifiSnapshot(
    val enabled: Boolean = false,
    val allowed: Boolean = false,
    val locationOn: Boolean = false,
    val link: WifiLink? = null,
    val points: List<AccessPoint> = emptyList(),
    val history: Map<String, List<Int?>> = emptyMap(),
    val linkHistory: List<Int?> = emptyList(),
    val scannedAt: Long = 0,
    /** Android menolak pindai baru karena terlalu sering diminta. */
    val throttled: Boolean = false,
)

class WifiReader(private val context: Context, scope: CoroutineScope, private val oui: OuiBook) {
    private val wifi = context.applicationContext.getSystemService(WifiManager::class.java)
    private val connectivity = context.getSystemService(ConnectivityManager::class.java)
    private val location = context.getSystemService(LocationManager::class.java)
    private val history = RssiHistory(HISTORY)
    private val linkHistory = ArrayDeque<Int?>()

    @Volatile private var info: WifiInfo? = null
    @Volatile private var throttled = false
    @Volatile private var lastScan = 0L

    val state: StateFlow<WifiSnapshot> = callbackFlow {
        val receiver =
            object : BroadcastReceiver() {
                override fun onReceive(c: Context, intent: Intent) {
                    if (intent.getBooleanExtra(WifiManager.EXTRA_RESULTS_UPDATED, false))
                        throttled = false
                    lastScan = System.currentTimeMillis()
                }
            }
        ContextCompat.registerReceiver(
            context,
            receiver,
            IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION),
            ContextCompat.RECEIVER_EXPORTED,
        )
        val callback = linkCallback()
        val request =
            NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build()
        runCatching { connectivity.registerNetworkCallback(request, callback) }
        val poll = launch {
            var round = 0
            while (true) {
                // Android membatasi empat pindai tiap dua menit.
                if (round % SCAN_EVERY == 0) scan()
                send(read(record = true))
                round++
                delay(POLL_MS)
            }
        }
        awaitClose {
            poll.cancel()
            context.unregisterReceiver(receiver)
            runCatching { connectivity.unregisterNetworkCallback(callback) }
            info = null
        }
    }
        .conflate()
        .flowOn(Dispatchers.IO)
        .stateIn(scope, SharingStarted.WhileSubscribed(4_000), WifiSnapshot())

    private fun linkCallback(): ConnectivityManager.NetworkCallback {
        fun take(caps: NetworkCapabilities) {
            if (Build.VERSION.SDK_INT >= 29) (caps.transportInfo as? WifiInfo)?.let { info = it }
        }
        return if (Build.VERSION.SDK_INT >= 31)
            object : ConnectivityManager.NetworkCallback(FLAG_INCLUDE_LOCATION_INFO) {
                override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) =
                    take(caps)

                override fun onLost(network: Network) {
                    info = null
                }
            }
        else
            object : ConnectivityManager.NetworkCallback() {
                override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) =
                    take(caps)

                override fun onLost(network: Network) {
                    info = null
                }
            }
    }

    /** Mengembalikan false bila Android menolak karena terlalu sering. */
    @Suppress("DEPRECATION")
    fun scan(): Boolean {
        val ok = runCatching { wifi.startScan() }.getOrDefault(false)
        throttled = !ok
        return ok
    }

    private fun allowed(): Boolean {
        fun has(p: String) =
            ContextCompat.checkSelfPermission(context, p) == PackageManager.PERMISSION_GRANTED
        return has(Manifest.permission.ACCESS_FINE_LOCATION)
    }

    @SuppressLint("MissingPermission")
    private fun read(record: Boolean): WifiSnapshot {
        val link = link()
        val points =
            if (allowed())
                runCatching { wifi.scanResults }
                    .getOrNull()
                    .orEmpty()
                    .map { point(it, link) }
                    .sortedWith(
                        compareByDescending<AccessPoint> { it.connected }
                            .thenByDescending { it.rssi }
                    )
            else emptyList()
        if (record) {
            history.add(points)
            linkHistory.addLast(link?.rssi)
            while (linkHistory.size > HISTORY) linkHistory.removeFirst()
        }
        return WifiSnapshot(
            enabled = wifi.isWifiEnabled,
            allowed = allowed(),
            locationOn = LocationManagerCompat.isLocationEnabled(location),
            link = link,
            points = points,
            history = history.all(),
            linkHistory = linkHistory.toList(),
            scannedAt = lastScan,
            throttled = throttled,
        )
    }

    @Suppress("DEPRECATION")
    private fun link(): WifiLink? {
        val i = info ?: runCatching { wifi.connectionInfo }.getOrNull() ?: return null
        if (i.networkId == -1 && i.bssid == null || i.rssi <= -127) return null
        val ssid =
            i.ssid
                .orEmpty()
                .removeSurrounding("\"")
                .takeUnless { it == WifiManager.UNKNOWN_SSID }
                .orEmpty()
        return WifiLink(
            ssid = ssid,
            bssid = i.bssid.orEmpty().takeUnless { it == "02:00:00:00:00:00" }.orEmpty(),
            rssi = i.rssi,
            frequency = i.frequency,
            linkSpeed = i.linkSpeed.takeIf { it > 0 },
            rxSpeed =
                if (Build.VERSION.SDK_INT >= 29) i.rxLinkSpeedMbps.takeIf { it > 0 } else null,
            maxSpeed =
                if (Build.VERSION.SDK_INT >= 30) i.maxSupportedTxLinkSpeedMbps.takeIf { it > 0 }
                else null,
            standard = if (Build.VERSION.SDK_INT >= 30) WifiMath.generation(i.wifiStandard) else "",
            security = if (Build.VERSION.SDK_INT >= 31) security(i.currentSecurityType) else null,
        )
    }

    private fun security(type: Int): String? =
        when (type) {
            WifiInfo.SECURITY_TYPE_OPEN -> "Terbuka"
            WifiInfo.SECURITY_TYPE_WEP -> "WEP"
            WifiInfo.SECURITY_TYPE_PSK -> "WPA/WPA2"
            WifiInfo.SECURITY_TYPE_SAE -> "WPA3"
            WifiInfo.SECURITY_TYPE_OWE -> "OWE"
            WifiInfo.SECURITY_TYPE_EAP,
            WifiInfo.SECURITY_TYPE_EAP_WPA3_ENTERPRISE -> "Enterprise"
            else -> null
        }

    private fun point(r: ScanResult, link: WifiLink?): AccessPoint {
        @Suppress("DEPRECATION")
        val ssid =
            (if (Build.VERSION.SDK_INT >= 33) r.wifiSsid?.toString()?.removeSurrounding("\"")
                else r.SSID)
                .orEmpty()
        val width =
            when (r.channelWidth) {
                ScanResult.CHANNEL_WIDTH_40MHZ -> 40
                ScanResult.CHANNEL_WIDTH_80MHZ,
                ScanResult.CHANNEL_WIDTH_80MHZ_PLUS_MHZ -> 80
                ScanResult.CHANNEL_WIDTH_160MHZ -> 160
                5 -> 320
                else -> 20
            }
        val info =
            if (Build.VERSION.SDK_INT >= 30)
                runCatching {
                        Elements.read(
                            r.informationElements.orEmpty().map { e ->
                                val b = e.bytes.duplicate()
                                e.id to ByteArray(b.remaining()).also(b::get)
                            }
                        )
                    }
                    .getOrDefault(Elements.Info())
            else Elements.Info()
        val caps = r.capabilities.orEmpty()
        val ageMs = SystemClock.elapsedRealtime() - r.timestamp / 1000
        return AccessPoint(
            ssid = ssid,
            bssid = r.BSSID.orEmpty(),
            rssi = r.level,
            frequency = r.frequency,
            widthMhz = width,
            center = r.centerFreq0.takeIf { it > 0 && width > 20 } ?: r.frequency,
            security = Security.parse(caps),
            wps = "WPS" in caps,
            standard = if (Build.VERSION.SDK_INT >= 30) WifiMath.generation(r.wifiStandard) else "",
            vendor = info.name ?: oui.vendor(r.BSSID.orEmpty()),
            connected = link != null && link.bssid.isNotEmpty() && link.bssid.equals(r.BSSID, true),
            stations = info.stations,
            utilization = info.utilization,
            country = info.country,
            capabilities = caps,
            seenAt = System.currentTimeMillis() - ageMs,
        )
    }

    companion object {
        const val HISTORY = 60
        const val POLL_MS = 3_000L
        private const val SCAN_EVERY = 11
    }
}
