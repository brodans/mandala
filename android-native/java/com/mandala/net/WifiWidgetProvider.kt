package com.mandala.net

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
import android.widget.RemoteViews
import java.net.Inet4Address
import java.net.NetworkInterface

class WifiWidgetProvider : AppWidgetProvider() {

    companion object {
        const val ACTION_REFRESH_WIFI = "com.mandala.net.widget.REFRESH_WIFI"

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
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) updateWidget(context, appWidgetManager, id)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val action = intent.action ?: return
        if (
            action == ACTION_REFRESH_WIFI ||
            action == AppWidgetManager.ACTION_APPWIDGET_UPDATE ||
            action == "android.net.wifi.WIFI_STATE_CHANGED" ||
            action == "android.net.conn.CONNECTIVITY_CHANGE" ||
            action == "android.net.wifi.STATE_CHANGE"
        ) {
            val mgr = AppWidgetManager.getInstance(context) ?: return
            val ids = mgr.getAppWidgetIds(ComponentName(context, WifiWidgetProvider::class.java))
            for (id in ids) updateWidget(context, mgr, id)
        }
    }

    private fun updateWidget(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int) {
        val views = RemoteViews(context.packageName, R.layout.widget_wifi_info)
        val info = readWifiInfo(context)

        views.setTextViewText(R.id.widget_wifi_ssid, info.ssid)
        views.setTextViewText(R.id.widget_wifi_signal, info.signal)
        views.setTextViewText(R.id.widget_wifi_ip, info.ip)
        views.setTextViewText(R.id.widget_wifi_extra, info.extra)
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

        val wifiSettingsIntent = Intent(Settings.ACTION_WIFI_SETTINGS).apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
        val wifiPi = PendingIntent.getActivity(context, appWidgetId + 2300, wifiSettingsIntent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        views.setOnClickPendingIntent(R.id.widget_wifi_open_settings, wifiPi)

        appWidgetManager.updateAppWidget(appWidgetId, views)
    }

    private data class WifiInfo(
        val ssid: String,
        val signal: String,
        val ip: String,
        val extra: String,
        val status: String,
        val statusColor: Int
    )

    private fun readWifiInfo(context: Context): WifiInfo {
        return try {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            val network = cm?.activeNetwork
            val caps = cm?.getNetworkCapabilities(network)
            val isWifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
            val wifiInfo = wm?.connectionInfo
            val enabled = wm?.isWifiEnabled == true

            if (!enabled) {
                return WifiInfo("Wi-Fi Mati", "- dBm", "IP: -", "Nyalakan Wi-Fi untuk melihat detail", "OFF", 0xFF94A3B8.toInt())
            }
            if (!isWifi || wifiInfo == null) {
                return WifiInfo("Tidak Terhubung", "- dBm", "IP: -", "Tap untuk membuka Wi-Fi", "DISCONNECTED", 0xFFF59E0B.toInt())
            }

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
            val extra = "$band${if (channel > 0) " • CH $channel" else ""} • $link • $bssid"
            val signal = "$rssi dBm • $pct%"

            WifiInfo(ssid, signal, "IP: $ip", extra, "CONNECTED", 0xFF22C55E.toInt())
        } catch (_: Throwable) {
            WifiInfo("Wi-Fi", "- dBm", "IP: -", "Tidak bisa membaca data Wi-Fi", "ERROR", 0xFFEF4444.toInt())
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
