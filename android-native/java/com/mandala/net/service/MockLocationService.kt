@file:Suppress("DEPRECATION", "MissingPermission")
package com.mandala.net.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import com.mandala.net.MainActivity
import com.mandala.net.R
import org.json.JSONArray
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import kotlin.math.*

object MockLocationState {
    @Volatile var isRunning: Boolean = false
    @Volatile var latitude: Double = -6.175392
    @Volatile var longitude: Double = 106.827153
    @Volatile var speedKmh: Double = 40.0
    @Volatile var bearing: Float = 0f
    @Volatile var error: String? = null
}

class MockLocationService : Service() {

    private val CHANNEL_ID = "mandala_mock_location"
    private val NOTIF_ID = 20260

    private var scheduler: ScheduledExecutorService? = null
    private var route: List<Pair<Double, Double>> = emptyList()
    private var segIndex: Int = 0
    private var segProgress: Double = 0.0
    private var loopRoute: Boolean = true
    private var lastTickMs: Long = 0L
    private var wakeLock: android.os.PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action ?: ACTION_START
        when (action) {
            ACTION_STOP -> {
                stopMock()
                return START_NOT_STICKY
            }
            ACTION_UPDATE -> {
                val lat = intent?.getDoubleExtra(EXTRA_LAT, MockLocationState.latitude) ?: MockLocationState.latitude
                val lng = intent?.getDoubleExtra(EXTRA_LNG, MockLocationState.longitude) ?: MockLocationState.longitude
                val spd = intent?.getDoubleExtra(EXTRA_SPEED, MockLocationState.speedKmh) ?: MockLocationState.speedKmh
                val brg = intent?.getFloatExtra(EXTRA_BEARING, MockLocationState.bearing) ?: MockLocationState.bearing
                MockLocationState.latitude = lat
                MockLocationState.longitude = lng
                MockLocationState.speedKmh = spd
                MockLocationState.bearing = brg
                // single-point update: clear route to hold position
                route = emptyList()
                ensureRunning()
                publishLocation(lat, lng, spd, brg)
                updateNotification("Mock aktif: ${fmt(lat)}, ${fmt(lng)}")
                return START_STICKY
            }
            ACTION_SET_ROUTE -> {
                val routeJson = intent?.getStringExtra(EXTRA_ROUTE_JSON)
                val spd = intent?.getDoubleExtra(EXTRA_SPEED, MockLocationState.speedKmh) ?: MockLocationState.speedKmh
                val loop = intent?.getBooleanExtra(EXTRA_LOOP, true) ?: true
                if (!routeJson.isNullOrBlank()) {
                    val newRoute = parseRoute(routeJson)
                    val sameRoute = route.isNotEmpty() && newRoute.size == route.size && newRoute.first() == route.first() && newRoute.last() == route.last()
                    route = newRoute
                    MockLocationState.speedKmh = spd
                    loopRoute = loop
                    if (!sameRoute) {
                        segIndex = 0
                        segProgress = 0.0
                        if (route.isNotEmpty()) {
                            MockLocationState.latitude = route[0].first
                            MockLocationState.longitude = route[0].second
                        }
                    }
                }
                ensureRunning()
                return START_STICKY
            }
            else -> { // ACTION_START
                val lat = intent?.getDoubleExtra(EXTRA_LAT, MockLocationState.latitude) ?: MockLocationState.latitude
                val lng = intent?.getDoubleExtra(EXTRA_LNG, MockLocationState.longitude) ?: MockLocationState.longitude
                val spd = intent?.getDoubleExtra(EXTRA_SPEED, MockLocationState.speedKmh) ?: MockLocationState.speedKmh
                MockLocationState.latitude = lat
                MockLocationState.longitude = lng
                MockLocationState.speedKmh = spd
                // Preserve existing route on restarts/re-delivery; only clear when explicitly starting fresh.
                if (!MockLocationState.isRunning) route = emptyList()
                ensureRunning()
                return START_STICKY
            }
        }
    }

    private fun ensureRunning() {
        if (!MockLocationState.isRunning) {
            MockLocationState.isRunning = true
            MockLocationState.error = null
            acquireWakeLock()
            setupMockProviders()
            startForegroundNotif()
            startLoop()
        } else {
            // already running; just refresh notif
            updateNotification("Mock aktif")
        }
    }

    private fun startForegroundNotif() {
        val notif = buildNotification("Mock location aktif")
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(
                    NOTIF_ID,
                    notif,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION or
                        android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                )
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIF_ID,
                    notif,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
                )
            } else {
                startForeground(NOTIF_ID, notif)
            }
        } catch (e: Exception) {
            try {
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.notify(NOTIF_ID, notif)
            } catch (_: Exception) {}
        }
    }

    private fun startLoop() {
        scheduler?.shutdownNow()
        scheduler = Executors.newSingleThreadScheduledExecutor()
        lastTickMs = SystemClock.elapsedRealtime()
        scheduler?.scheduleAtFixedRate({
            try { tick() } catch (e: Exception) { Log.e(TAG, "tick error", e) }
        }, 0, 1000, TimeUnit.MILLISECONDS)
    }

    private fun tick() {
        val now = SystemClock.elapsedRealtime()
        val dtSec = ((now - lastTickMs).coerceAtLeast(200).coerceAtMost(2000)) / 1000.0
        lastTickMs = now

        if (route.size < 2) {
            // stationary mock
            publishLocation(MockLocationState.latitude, MockLocationState.longitude, 0.0, MockLocationState.bearing)
            updateNotification("Mock aktif (diam): ${fmt(MockLocationState.latitude)}, ${fmt(MockLocationState.longitude)}")
            return
        }

        var remaining = (MockLocationState.speedKmh / 3.6) * dtSec
        var idx = segIndex
        var prog = segProgress

        while (remaining > 0 && idx < route.size - 1) {
            val a = route[idx]; val b = route[idx + 1]
            val segDist = max(0.5, haversine(a.first, a.second, b.first, b.second))
            val distOnSeg = (1.0 - prog) * segDist
            if (remaining < distOnSeg) {
                prog += remaining / segDist
                remaining = 0.0
            } else {
                remaining -= distOnSeg
                idx += 1
                prog = 0.0
            }
        }

        if (idx >= route.size - 1) {
            val last = route.last()
            MockLocationState.latitude = last.first
            MockLocationState.longitude = last.second
            publishLocation(last.first, last.second, 0.0, MockLocationState.bearing)
            if (loopRoute) {
                segIndex = 0; segProgress = 0.0
            } else {
                segIndex = route.size - 1; segProgress = 0.0
                updateNotification("Mock selesai (ujung rute)")
            }
            return
        }

        segIndex = idx
        segProgress = prog
        val a = route[idx]; val b = route[idx + 1]
        val lat = a.first + (b.first - a.first) * prog
        val lng = a.second + (b.second - a.second) * prog
        val brg = bearingDeg(a.first, a.second, b.first, b.second)
        MockLocationState.latitude = lat
        MockLocationState.longitude = lng
        MockLocationState.bearing = brg
        publishLocation(lat, lng, MockLocationState.speedKmh, brg)
        updateNotification("Mock bergerak: ${fmt(lat)}, ${fmt(lng)} • ${MockLocationState.speedKmh.toInt()} km/h")
    }

    private fun publishLocation(lat: Double, lng: Double, speedKmh: Double, bearingDeg: Float) {
        val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, "fused")
        for (provider in providers) {
            try {
                val loc = Location(provider)
                loc.latitude = lat
                loc.longitude = lng
                loc.altitude = 12.0
                loc.time = System.currentTimeMillis()
                loc.elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
                loc.accuracy = 3f
                loc.speed = (speedKmh / 3.6).toFloat()
                loc.bearing = bearingDeg
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    loc.bearingAccuracyDegrees = 5f
                    loc.verticalAccuracyMeters = 3f
                    loc.speedAccuracyMetersPerSecond = 0.5f
                }
                try { Location::class.java.getDeclaredField("mIsFromMockProvider").apply { isAccessible = true; setBoolean(loc, true) } } catch (_: Exception) {}
                try { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) loc.isMock = true } catch (_: Exception) {}
                lm.setTestProviderLocation(provider, loc)
            } catch (e: Exception) {
                // provider may not exist; ignore
            }
        }
    }

    private fun setupMockProviders() {
        setupProvider(LocationManager.GPS_PROVIDER)
        setupProvider(LocationManager.NETWORK_PROVIDER)
        setupProvider("fused")
    }

    private fun setupProvider(provider: String) {
        val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        try {
            try { lm.removeTestProvider(provider) } catch (_: Exception) {}
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                lm.addTestProvider(
                    provider,
                    false, false, false, false,
                    true, true, true,
                    android.location.provider.ProviderProperties.POWER_USAGE_LOW,
                    android.location.provider.ProviderProperties.ACCURACY_FINE
                )
            } else {
                @Suppress("DEPRECATION")
                lm.addTestProvider(
                    provider,
                    false, false, false, false,
                    true, true, true,
                    android.location.Criteria.POWER_LOW,
                    android.location.Criteria.ACCURACY_FINE
                )
            }
            lm.setTestProviderEnabled(provider, true)
            MockLocationState.error = null
        } catch (se: SecurityException) {
            MockLocationState.error = "Izin mock location ditolak. Pilih Mandala Net sebagai Mock location app di Developer Options."
            Log.e(TAG, "SecurityException: ${se.message}")
        } catch (e: Exception) {
            Log.e(TAG, "setupProvider $provider failed: ${e.message}")
        }
    }

    private fun disableProviders() {
        val lm = getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return
        for (provider in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, "fused")) {
            try { lm.setTestProviderEnabled(provider, false) } catch (_: Exception) {}
            try { lm.removeTestProvider(provider) } catch (_: Exception) {}
        }
    }

    private fun stopMock() {
        MockLocationState.isRunning = false
        try { scheduler?.shutdownNow() } catch (_: Exception) {}
        scheduler = null
        disableProviders()
        releaseWakeLock()
        try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) {}
        stopSelf()
        updateNotification("Mock location dihentikan")
    }

    private fun buildNotification(text: String): Notification {
        val openIntent = Intent(this, MainActivity::class.java)
        val pi = PendingIntent.getActivity(this, 10, openIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        val stopIntent = Intent(this, MockLocationService::class.java).apply { action = ACTION_STOP }
        val stopPi = PendingIntent.getService(this, 11, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Mandala Mock Location")
            .setContentText(text)
            .setSmallIcon(R.drawable.ic_notif_mandala)
            .setContentIntent(pi)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopPi)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build()
    }

    private fun updateNotification(text: String) {
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIF_ID, buildNotification(text))
        } catch (_: Exception) {}
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(CHANNEL_ID, "Mock Location", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Notifikasi saat mock location aktif"
                setShowBadge(false)
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(ch)
        }
    }

    private fun acquireWakeLock() {
        try {
            if (wakeLock == null) {
                val pm = getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
                wakeLock = pm.newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "mandala:mocklocation").apply {
                    setReferenceCounted(false)
                    acquire(4 * 60 * 60 * 1000L)
                }
            }
        } catch (_: Exception) {}
    }

    private fun releaseWakeLock() {
        try { wakeLock?.let { if (it.isHeld) it.release() } } catch (_: Exception) {}
        wakeLock = null
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Keep mock location running when the app is swiped away from recents.
        try {
            val restart = Intent(applicationContext, MockLocationService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_LAT, MockLocationState.latitude)
                putExtra(EXTRA_LNG, MockLocationState.longitude)
                putExtra(EXTRA_SPEED, MockLocationState.speedKmh)
                putExtra(EXTRA_BEARING, MockLocationState.bearing)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                applicationContext.startForegroundService(restart)
            } else {
                applicationContext.startService(restart)
            }
        } catch (_: Exception) {}
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        // Only fully stop when explicitly stopped (isRunning already false) or system destroys.
        // If still marked running, try to keep state; stopMock() handles cleanup.
        val shouldStop = !MockLocationState.isRunning
        if (shouldStop) {
            try { scheduler?.shutdownNow() } catch (_: Exception) {}
            scheduler = null
            disableProviders()
            releaseWakeLock()
        } else {
            // unexpected destroy while running - attempt restart via alarm-like restart intent
            try {
                val restart = Intent(applicationContext, MockLocationService::class.java).apply {
                    action = ACTION_START
                    putExtra(EXTRA_LAT, MockLocationState.latitude)
                    putExtra(EXTRA_LNG, MockLocationState.longitude)
                    putExtra(EXTRA_SPEED, MockLocationState.speedKmh)
                    putExtra(EXTRA_BEARING, MockLocationState.bearing)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) applicationContext.startForegroundService(restart) else applicationContext.startService(restart)
            } catch (_: Exception) {}
        }
        super.onDestroy()
    }

    private fun parseRoute(json: String): List<Pair<Double, Double>> {
        val out = mutableListOf<Pair<Double, Double>>()
        try {
            val arr = JSONArray(json)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                out.add(Pair(o.getDouble("lat"), o.getDouble("lng")))
            }
        } catch (e: Exception) { Log.e(TAG, "parseRoute error", e) }
        return out
    }

    private fun haversine(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val R = 6371000.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2).pow(2.0) + cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2).pow(2.0)
        return 2 * R * asin(min(1.0, sqrt(a)))
    }
    private fun bearingDeg(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Float {
        val y = sin(Math.toRadians(lon2 - lon1)) * cos(Math.toRadians(lat2))
        val x = cos(Math.toRadians(lat1)) * sin(Math.toRadians(lat2)) - sin(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * cos(Math.toRadians(lon2 - lon1))
        return (((Math.toDegrees(atan2(y, x)) + 360) % 360).toFloat())
    }
    private fun fmt(v: Double): String = String.format("%.5f", v)

    companion object {
        const val TAG = "MockLocationService"
        const val ACTION_START = "com.mandala.net.mock.START"
        const val ACTION_STOP = "com.mandala.net.mock.STOP"
        const val ACTION_UPDATE = "com.mandala.net.mock.UPDATE"
        const val ACTION_SET_ROUTE = "com.mandala.net.mock.SET_ROUTE"
        const val EXTRA_LAT = "lat"
        const val EXTRA_LNG = "lng"
        const val EXTRA_SPEED = "speed"
        const val EXTRA_BEARING = "bearing"
        const val EXTRA_ROUTE_JSON = "route_json"
        const val EXTRA_LOOP = "loop"
    }
}
