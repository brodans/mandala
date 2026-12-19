package com.mandala.net

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.Build
import android.provider.Settings
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.net.Inet4Address
import java.net.NetworkInterface
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class WifiWidgetProvider : AppWidgetProvider() {

    data class WidgetConfig(
        val title: String,
        val showTitle: Boolean,
        val showStatus: Boolean,
        val showSignal: Boolean,
        val showIp: Boolean,
        val showExtra: Boolean,
        val showBand: Boolean,
        val showChannel: Boolean,
        val showLinkSpeed: Boolean,
        val showBssid: Boolean,
        val showSecurity: Boolean,
        val showUpdated: Boolean,
        val showButtons: Boolean,
        val refreshMin: Int
    )

    companion object {
        const val ACTION_REFRESH_WIFI = "com.mandala.net.widget.REFRESH_WIFI"
        const val PREFS = "mandala_wifi_widget"
        private const val REFRESH_REQUEST_CODE = 8842
        private val ALLOWED_REFRESH = intArrayOf(0, 15, 30, 60, 180, 360)

        fun updateAll(context: Context) {
            val mgr = AppWidgetManager.getInstance(context) ?: return
            val ids = mgr.getAppWidgetIds(ComponentName(context, WifiWidgetProvider::class.java))
            if (ids.isEmpty()) return
            val intent = Intent(context, WifiWidgetProvider::class.java).apply {
                action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
            }
            context.sendBroadcast(intent)
        }

        fun readConfig(context: Context): WidgetConfig {
            val p = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val rawRefresh = p.getInt("refreshMin", 30)
            val refresh = if (ALLOWED_REFRESH.contains(rawRefresh)) rawRefresh else 30
            val rawTitle = p.getString("title", "Mandala Jaringan")?.replace(Regex("\\s+"), " ")?.trim().orEmpty()
            return WidgetConfig(
                title = (rawTitle.ifBlank { "Mandala Jaringan" }).take(40),
                showTitle = p.getBoolean("showTitle", true),
                showStatus = p.getBoolean("showStatus", true),
                showSignal = p.getBoolean("showSignal", true),
                showIp = p.getBoolean("showIp", true),
                showExtra = p.getBoolean("showExtra", true),
                showBand = p.getBoolean("showBand", true),
                showChannel = p.getBoolean("showChannel", true),
                showLinkSpeed = p.getBoolean("showLinkSpeed", true),
                showBssid = p.getBoolean("showBssid", false),
                showSecurity = p.getBoolean("showSecurity", true),
                showUpdated = p.getBoolean("showUpdated", false),
                showButtons = p.getBoolean("showButtons", true),
                refreshMin = refresh
            )
        }

        fun getConfigJson(context: Context): String {
            val c = readConfig(context)
            val o = JSONObject()
            o.put("title", c.title)
            o.put("showTitle", c.showTitle)
            o.put("showStatus", c.showStatus)
            o.put("showSignal", c.showSignal)
            o.put("showIp", c.showIp)
            o.put("showExtra", c.showExtra)
            o.put("showBand", c.showBand)
            o.put("showChannel", c.showChannel)
            o.put("showLinkSpeed", c.showLinkSpeed)
            o.put("showBssid", c.showBssid)
            o.put("showSecurity", c.showSecurity)
            o.put("showUpdated", c.showUpdated)
            o.put("showButtons", c.showButtons)
            o.put("refreshMin", c.refreshMin)
            return o.toString()
        }

        fun saveConfig(context: Context, json: String): Boolean {
            return try {
                val o = JSONObject(json)
                val current = readConfig(context)
                val title = o.optString("title", current.title).replace(Regex("\\s+"), " ").trim().take(40).ifBlank { "Mandala Jaringan" }
                val reqRefresh = o.optInt("refreshMin", current.refreshMin)
                val refresh = ALLOWED_REFRESH.minByOrNull { kotlin.math.abs(it - reqRefresh) } ?: 30
                val p = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                p.edit()
                    .putString("title", title)
                    .putBoolean("showTitle", o.optBoolean("showTitle", current.showTitle))
                    .putBoolean("showStatus", o.optBoolean("showStatus", current.showStatus))
                    .putBoolean("showSignal", o.optBoolean("showSignal", current.showSignal))
                    .putBoolean("showIp", o.optBoolean("showIp", current.showIp))
                    .putBoolean("showExtra", o.optBoolean("showExtra", current.showExtra))
                    .putBoolean("showBand", o.optBoolean("showBand", current.showBand))
                    .putBoolean("showChannel", o.optBoolean("showChannel", current.showChannel))
                    .putBoolean("showLinkSpeed", o.optBoolean("showLinkSpeed", current.showLinkSpeed))
                    .putBoolean("showBssid", o.optBoolean("showBssid", current.showBssid))
                    .putBoolean("showSecurity", o.optBoolean("showSecurity", current.showSecurity))
                    .putBoolean("showUpdated", o.optBoolean("showUpdated", current.showUpdated))
                    .putBoolean("showButtons", o.optBoolean("showButtons", current.showButtons))
                    .putInt("refreshMin", refresh)
                    .apply()
                scheduleRefresh(context, refresh)
                updateAll(context)
                true
            } catch (_: Throwable) { false }
        }

        fun scheduleRefresh(context: Context, minutes: Int) {
            try {
                val am = context.applicationContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
                val intent = Intent(context.applicationContext, WifiWidgetProvider::class.java).apply { action = ACTION_REFRESH_WIFI }
                val pi = PendingIntent.getBroadcast(
                    context.applicationContext,
                    REFRESH_REQUEST_CODE,
                    intent,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                )
                am.cancel(pi)
                if (minutes <= 0) return
                val triggerAt = System.currentTimeMillis() + minutes * 60_000L
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
            } catch (_: Throwable) {}
        }

        fun refreshNow(context: Context) {
            updateAll(context)
            scheduleRefresh(context, readConfig(context).refreshMin)
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) updateWidget(context, appWidgetManager, id)
        scheduleRefresh(context, readConfig(context).refreshMin)
    }

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        scheduleRefresh(context, readConfig(context).refreshMin)
    }

    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        scheduleRefresh(context, 0)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val action = intent.action ?: return
        if (
            action == ACTION_REFRESH_WIFI ||
            action == "android.net.wifi.WIFI_STATE_CHANGED" ||
            action == "android.net.conn.CONNECTIVITY_CHANGE" ||
            action == "android.net.wifi.STATE_CHANGE"
        ) {
            val mgr = AppWidgetManager.getInstance(context) ?: return
            val ids = mgr.getAppWidgetIds(ComponentName(context, WifiWidgetProvider::class.java))
            for (id in ids) updateWidget(context, mgr, id)
            if (action == ACTION_REFRESH_WIFI) scheduleRefresh(context, readConfig(context).refreshMin)
        }
    }

    private fun updateWidget(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int) {
        val views = RemoteViews(context.packageName, R.layout.widget_wifi_info)
        val info = readWifiInfo(context)
        val cfg = readConfig(context)

        views.setViewVisibility(R.id.widget_wifi_title, if (cfg.showTitle) View.VISIBLE else View.GONE)
        views.setViewVisibility(R.id.widget_wifi_status, if (cfg.showStatus) View.VISIBLE else View.GONE)
        views.setViewVisibility(R.id.widget_wifi_signal, if (cfg.showSignal) View.VISIBLE else View.GONE)
        views.setViewVisibility(R.id.widget_wifi_ip, if (cfg.showIp) View.VISIBLE else View.GONE)
        views.setViewVisibility(R.id.widget_wifi_extra, if (cfg.showExtra) View.VISIBLE else View.GONE)
        views.setViewVisibility(R.id.widget_wifi_actions, if (cfg.showButtons) View.VISIBLE else View.GONE)

        val extraParts = ArrayList<String>()
        if (cfg.showBand && info.band != "-") extraParts.add(info.band)
        if (cfg.showChannel && info.channel > 0) extraParts.add("CH ${info.channel}")
        if (cfg.showLinkSpeed && info.link != "-") extraParts.add(info.link)
        if (cfg.showSecurity && info.security != "-") extraParts.add(info.security)
        if (cfg.showBssid && info.bssid != "-") extraParts.add(info.bssid)
        if (cfg.showUpdated) {
            try { extraParts.add(SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())) } catch (_: Throwable) {}
        }
        val extraText = extraParts.joinToString(" • ")

        views.setTextViewText(R.id.widget_wifi_title, cfg.title)
        views.setTextViewText(R.id.widget_wifi_ssid, info.ssid)
        views.setTextViewText(R.id.widget_wifi_signal, info.signal)
        views.setTextViewText(R.id.widget_wifi_ip, info.ip)
        views.setTextViewText(R.id.widget_wifi_extra, extraText)
        views.setTextViewText(R.id.widget_wifi_status, info.status)
        views.setTextColor(R.id.widget_wifi_status, info.statusColor)

        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("tab_to_open", 0)
        }
        val openPi = PendingIntent.getActivity(context, appWidgetId + 2100, openIntent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        views.setOnClickPendingIntent(R.id.widget_wifi_root, openPi)

        val refreshIntent = Intent(context, WifiWidgetProvider::class.java).apply { action = ACTION_REFRESH_WIFI }
        val refreshPi = PendingIntent.getBroadcast(context, appWidgetId + 2200, refreshIntent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        views.setOnClickPendingIntent(R.id.widget_wifi_refresh, refreshPi)

        val settingsIntent = Intent(Settings.ACTION_WIRELESS_SETTINGS).apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
        val settingsPi = PendingIntent.getActivity(context, appWidgetId + 2300, settingsIntent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        views.setOnClickPendingIntent(R.id.widget_wifi_open_settings, settingsPi)

        appWidgetManager.updateAppWidget(appWidgetId, views)
    }

    private data class WifiInfo(
        val ssid: String,
        val signal: String,
        val ip: String,
        val extra: String,
        val status: String,
        val statusColor: Int,
        val band: String,
        val channel: Int,
        val link: String,
        val security: String,
        val bssid: String
    )

    private fun readWifiInfo(context: Context): WifiInfo {
        return try {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? android.telephony.TelephonyManager
            val network = cm?.activeNetwork
            val caps = cm?.getNetworkCapabilities(network)
            val isWifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
            val isCellular = caps?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true
            val isEthernet = caps?.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) == true
            val wifiInfo = wm?.connectionInfo
            val wifiEnabled = wm?.isWifiEnabled == true

            if (isWifi && wifiInfo != null) {
                val rawSsid = wifiInfo.ssid?.trim('"') ?: ""
                val ssid = when {
                    rawSsid.isBlank() || rawSsid == "<unknown ssid>" -> "Wi-Fi Terhubung"
                    else -> rawSsid
                }
                val rssi = wifiInfo.rssi
                val level = WifiManager.calculateSignalLevel(rssi, 5)
                val pct = ((level / 4f) * 100f).toInt().coerceIn(0, 100)
                val link = if (wifiInfo.linkSpeed > 0) "${wifiInfo.linkSpeed} Mbps" else "-"
                val freq = wifiInfo.frequency
                val band = when {
                    freq in 2400..2500 -> "2.4 GHz"
                    freq in 4900..5900 -> "5 GHz"
                    freq >= 5925 -> "6 GHz"
                    freq > 0 -> "${freq} MHz"
                    else -> "-"
                }
                val channel = freqToChannel(freq)
                val ip = ipString(wifiInfo.ipAddress) ?: localIpv4() ?: "-"
                val bssid = wifiInfo.bssid?.takeIf { it.isNotBlank() && it != "02:00:00:00:00:00" } ?: "-"
                val security = readSecurity(context, wifiInfo.bssid)
                val extra = "$band${if (channel > 0) " • CH $channel" else ""} • $link • $security • $bssid"
                val signal = "$rssi dBm • $pct%"
                return WifiInfo(ssid, signal, "IP: $ip", extra, "WIFI", 0xFF22C55E.toInt(), band, channel, link, security, bssid)
            }

            if (isCellular) {
                val carrier = tm?.networkOperatorName?.trim()?.takeIf { it.isNotBlank() } ?: "Data Seluler"
                val ip = localIpv4() ?: "-"
                val type = mobileTypeName(tm)
                val signal = if (type != "-") type else "Data seluler aktif"
                val extra = listOf(type, "IP $ip").filter { it.isNotBlank() && it != "-" && it != "IP -" }.joinToString(" • ").ifBlank { "Koneksi seluler aktif" }
                return WifiInfo(carrier, signal, "IP: $ip", extra, "MOBILE", 0xFF38BDF8.toInt(), "-", 0, "-", "-", "-")
            }

            if (isEthernet) {
                val ip = localIpv4() ?: "-"
                return WifiInfo("Ethernet", "Koneksi kabel aktif", "IP: $ip", "Ethernet • $ip", "LAN", 0xFF22C55E.toInt(), "-", 0, "-", "-", "-")
            }

            if (!wifiEnabled) {
                return WifiInfo("Tidak Terhubung", "Wi-Fi mati • data seluler tidak aktif", "IP: -", "Nyalakan Wi-Fi atau data seluler", "OFF", 0xFF94A3B8.toInt(), "-", 0, "-", "-", "-")
            }

            WifiInfo("Tidak Terhubung", "Tidak ada jaringan aktif", "IP: -", "Buka pengaturan jaringan", "DISCONNECTED", 0xFFF59E0B.toInt(), "-", 0, "-", "-", "-")
        } catch (_: Throwable) {
            WifiInfo("Jaringan", "-", "IP: -", "Tidak bisa membaca data jaringan", "ERROR", 0xFFEF4444.toInt(), "-", 0, "-", "-", "-")
        }
    }

    private fun mobileTypeName(tm: android.telephony.TelephonyManager?): String {
        if (tm == null) return "-"
        return try {
            val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) tm.dataNetworkType else @Suppress("DEPRECATION") tm.networkType
            when (type) {
                android.telephony.TelephonyManager.NETWORK_TYPE_NR -> "5G NR"
                android.telephony.TelephonyManager.NETWORK_TYPE_LTE -> "4G LTE"
                android.telephony.TelephonyManager.NETWORK_TYPE_HSPAP,
                android.telephony.TelephonyManager.NETWORK_TYPE_HSPA,
                android.telephony.TelephonyManager.NETWORK_TYPE_HSDPA,
                android.telephony.TelephonyManager.NETWORK_TYPE_HSUPA,
                android.telephony.TelephonyManager.NETWORK_TYPE_UMTS -> "3G/HSPA"
                android.telephony.TelephonyManager.NETWORK_TYPE_EDGE,
                android.telephony.TelephonyManager.NETWORK_TYPE_GPRS,
                android.telephony.TelephonyManager.NETWORK_TYPE_CDMA,
                android.telephony.TelephonyManager.NETWORK_TYPE_1xRTT,
                android.telephony.TelephonyManager.NETWORK_TYPE_IDEN -> "2G"
                else -> "Data Seluler"
            }
        } catch (_: Throwable) { "Data Seluler" }
    }

    private fun readSecurity(context: Context, bssid: String?): String {
        if (bssid.isNullOrBlank()) return "-"
        return try {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return "-"
            @Suppress("DEPRECATION")
            val hit = wm.scanResults?.firstOrNull { it.BSSID != null && it.BSSID.equals(bssid, ignoreCase = true) }
            securityFromCapabilities(hit?.capabilities)
        } catch (_: Throwable) { "-" }
    }

    private fun securityFromCapabilities(caps: String?): String {
        val c = (caps ?: "").uppercase(Locale.US)
        if (c.isBlank()) return "-"
        return when {
            c.contains("SAE") || c.contains("WPA3") -> if (c.contains("WPA2") || c.contains("RSN")) "WPA2/WPA3" else "WPA3"
            c.contains("WPA2") || c.contains("RSN") -> "WPA2"
            c.contains("WPA") -> "WPA"
            c.contains("WEP") -> "WEP"
            else -> "Open"
        }
    }

    private fun ipString(ip: Int): String? {
        if (ip == 0) return null
        return try {
            val bytes = byteArrayOf(
                (ip and 0xff).toByte(),
                (ip shr 8 and 0xff).toByte(),
                (ip shr 16 and 0xff).toByte(),
                (ip shr 24 and 0xff).toByte()
            )
            java.net.InetAddress.getByAddress(bytes).hostAddress
        } catch (_: Throwable) { null }
    }

    private fun localIpv4(): String? {
        return try {
            NetworkInterface.getNetworkInterfaces().toList().flatMap { it.inetAddresses.toList() }
                .firstOrNull { !it.isLoopbackAddress && it is Inet4Address }?.hostAddress
        } catch (_: Throwable) { null }
    }

    private fun freqToChannel(freq: Int): Int {
        if (freq == 2484) return 14
        if (freq in 2412..2484) return (freq - 2412) / 5 + 1
        if (freq in 5000..5900) return (freq - 5000) / 5
        if (freq >= 5925) return (freq - 5950) / 5 + 1
        return 0
    }
}
