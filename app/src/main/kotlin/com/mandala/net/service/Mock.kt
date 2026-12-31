package com.mandala.net.service

import android.annotation.SuppressLint
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Criteria
import android.location.Location
import android.location.LocationManager
import android.location.provider.ProviderProperties
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationServices
import com.mandala.core.geo.Geo
import com.mandala.core.geo.GeoPoint
import com.mandala.core.geo.Jitter
import com.mandala.core.geo.RouteEnd
import com.mandala.core.geo.RouteWalker
import com.mandala.core.geo.SpeedRamp
import com.mandala.core.geo.Stick
import com.mandala.core.text.Formats
import com.mandala.net.Graph
import com.mandala.net.data.EventKind
import com.mandala.net.graph
import com.mandala.net.platform.Notifications
import com.mandala.net.platform.Overlay
import com.mandala.net.platform.Special
import com.mandala.net.ui.Screen
import com.mandala.net.ui.location.JoystickBubble
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class MockView(
    val running: Boolean = false,
    val point: GeoPoint? = null,
    val bearing: Double = 0.0,
    /** Kecepatan saat ini dalam meter per detik. */
    val speed: Double = 0.0,
    val route: List<GeoPoint> = emptyList(),
    val passed: List<GeoPoint> = emptyList(),
    val progress: Double = 0.0,
    val routeMeters: Double = 0.0,
    val paused: Boolean = false,
    val arrived: Boolean = false,
    val traveled: Double = 0.0,
    val problem: String? = null,
) {
    val kmh: Double
        get() = speed * 3.6

    val onRoute: Boolean
        get() = route.isNotEmpty()

    /** Perkiraan sisa waktu dalam detik. */
    fun remainingSeconds(kmh: Int): Long =
        (routeMeters * (1 - progress) / (kmh.coerceAtLeast(1) / 3.6)).toLong()
}

/** Penggerak lokasi. Satu putaran tiap 200 ms menghitung posisi lalu mengirimnya ke Android. */
class MockControl(private val graph: Graph) {
    private val context = graph.context
    private val manager = context.getSystemService(LocationManager::class.java)
    private val fused by lazy { LocationServices.getFusedLocationProviderClient(context) }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val state = MutableStateFlow(MockView())
    val flow: StateFlow<MockView> = state.asStateFlow()

    @Volatile var stick: Stick = Stick.Center
    @Volatile private var walker: RouteWalker? = null
    private var job: Job? = null

    /** Alasan simulasi belum bisa dipakai, atau null bila siap. */
    fun blocker(): String? =
        if (Special.canMock(context)) null
        else "Pilih Mandala sebagai aplikasi lokasi simulasi di Opsi Pengembang."

    fun start(at: GeoPoint): String? {
        blocker()?.let {
            return it
        }
        state.update { MockView(running = true, point = at) }
        walker = null
        begin()
        return null
    }

    fun follow(path: List<GeoPoint>): String? {
        blocker()?.let {
            return it
        }
        val w = runCatching {
            RouteWalker(path, end())
        }
            .getOrElse {
                return it.message
            }
        walker = w
        state.value =
            MockView(running = true, point = path.first(), route = w.points, routeMeters = w.length)
        begin()
        return null
    }

    private fun end() =
        RouteEnd.entries.firstOrNull { it.name == graph.settings.routeEnd.value } ?: RouteEnd.STOP

    private fun begin() {
        if (job?.isActive == true) return
        val problem = attach()
        if (problem != null) {
            state.value = MockView(problem = problem)
            return
        }
        ContextCompat.startForegroundService(context, Intent(context, MockService::class.java))
        graph.log(
            EventKind.LOCATION,
            "Lokasi simulasi menyala",
            state.value.point?.let { Formats.coordinate(it.lat, it.lng) }.orEmpty(),
        )
        job = scope.launch { loop() }
    }

    fun jump(to: GeoPoint) {
        if (!state.value.running) return
        clearRoute()
        state.update { it.copy(point = to) }
    }

    fun pause(on: Boolean) = state.update { it.copy(paused = on) }

    fun seek(fraction: Double) {
        walker?.let { w ->
            w.seek(fraction)
            state.update { it.copy(arrived = false) }
        }
    }

    fun clearRoute() {
        walker = null
        state.update {
            it.copy(
                route = emptyList(),
                passed = emptyList(),
                progress = 0.0,
                paused = false,
                arrived = false,
            )
        }
    }

    fun stop() {
        if (!state.value.running) return
        job?.cancel()
        job = null
        stick = Stick.Center
        walker = null
        state.value.point?.let { graph.settings.lastPoint.value = it }
        state.value = MockView()
        detach()
        graph.log(EventKind.LOCATION, "Lokasi simulasi mati")
    }

    private suspend fun loop() {
        val ramp = SpeedRamp()
        val jitter = Jitter(JITTER_METERS)
        var last = SystemClock.elapsedRealtimeNanos()
        while (scope.isActive && state.value.running) {
            val now = SystemClock.elapsedRealtimeNanos()
            val seconds = ((now - last) / 1e9).coerceIn(0.0, 2.0)
            last = now
            val v = state.value
            val from = v.point ?: return
            val target = graph.settings.speedKmh.value / 3.6
            val w = walker
            val tilt = stick
            val next =
                if (w != null && tilt.idle) {
                    w.end = end()
                    val speed = ramp.toward(if (v.paused || v.arrived) 0.0 else target, seconds)
                    val fix = w.advance(speed * seconds)
                    v.copy(
                        point = fix.point,
                        bearing = fix.bearing,
                        speed = if (fix.finished) 0.0 else speed,
                        progress = w.progress,
                        passed = w.passed(),
                        arrived = fix.finished,
                        traveled = v.traveled + speed * seconds,
                    )
                } else {
                    // Tuas mengambil alih; rute dilanjutkan dari titiknya setelah tuas dilepas.
                    val speed = ramp.toward(if (tilt.idle) 0.0 else target * tilt.strength, seconds)
                    val bearing = if (tilt.idle) v.bearing else tilt.bearing
                    v.copy(
                        point = Geo.move(from, bearing, speed * seconds),
                        bearing = bearing,
                        speed = speed,
                        traveled = v.traveled + speed * seconds,
                    )
                }
            if (next.arrived && !v.arrived) {
                graph.log(EventKind.LOCATION, "Tiba di tujuan", Formats.meters(next.routeMeters))
                Notifications.alert(
                    context,
                    ARRIVED_ID,
                    "Tiba di tujuan",
                    "Rute ${Formats.meters(next.routeMeters)} selesai.",
                    Screen.LOCATION,
                )
            }
            // Perubahan dari pengguna di tengah putaran tidak boleh tertimpa.
            state.update { cur ->
                if (!cur.running || cur.point != v.point) cur
                else next.copy(paused = cur.paused, route = cur.route)
            }
            val problem =
                push(
                    if (graph.settings.jitter.value) jitter.apply(next.point!!) else next.point!!,
                    next,
                )
            if (problem != null) {
                stop()
                state.value = MockView(problem = problem)
                return
            }
            delay(STEP_MS)
        }
    }

    private val providers: List<String> =
        listOfNotNull(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            if (Build.VERSION.SDK_INT >= 31) LocationManager.FUSED_PROVIDER else null,
        )

    /** Mendaftarkan penyedia tiruan. Mengembalikan pesan bila ditolak. */
    @SuppressLint("MissingPermission")
    private fun attach(): String? {
        try {
            providers.forEach { p ->
                runCatching { manager.removeTestProvider(p) }
                if (Build.VERSION.SDK_INT >= 31)
                    manager.addTestProvider(
                        p,
                        ProviderProperties.Builder()
                            .setHasAltitudeSupport(true)
                            .setHasSpeedSupport(true)
                            .setHasBearingSupport(true)
                            .setPowerUsage(ProviderProperties.POWER_USAGE_LOW)
                            .setAccuracy(ProviderProperties.ACCURACY_FINE)
                            .build(),
                    )
                else
                    @Suppress("DEPRECATION")
                    manager.addTestProvider(
                        p,
                        false,
                        false,
                        false,
                        false,
                        true,
                        true,
                        true,
                        Criteria.POWER_LOW,
                        Criteria.ACCURACY_FINE,
                    )
                manager.setTestProviderEnabled(p, true)
            }
        } catch (_: SecurityException) {
            return "Mandala belum dipilih sebagai aplikasi lokasi simulasi"
        } catch (e: IllegalArgumentException) {
            return e.message ?: "Penyedia lokasi ditolak Android"
        }
        // Google Maps memakai penyedia gabungan milik Google Play.
        runCatching { fused.setMockMode(true) }
        return null
    }

    @SuppressLint("MissingPermission")
    private fun detach() {
        providers.forEach { runCatching { manager.removeTestProvider(it) } }
        runCatching { fused.setMockMode(false) }
    }

    @SuppressLint("MissingPermission")
    private fun push(p: GeoPoint, v: MockView): String? {
        fun fix(provider: String) =
            Location(provider).apply {
                latitude = p.lat
                longitude = p.lng
                altitude = graph.settings.altitude.value.toDouble()
                accuracy = 4f
                speed = v.speed.toFloat()
                if (v.speed > 0.2) bearing = v.bearing.toFloat()
                time = System.currentTimeMillis()
                elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
                verticalAccuracyMeters = 3f
                speedAccuracyMetersPerSecond = 0.3f
                bearingAccuracyDegrees = 5f
            }
        return try {
            providers.forEach { manager.setTestProviderLocation(it, fix(it)) }
            runCatching { fused.setMockLocation(fix(FUSED)) }
            null
        } catch (_: SecurityException) {
            "Izin lokasi simulasi dicabut"
        } catch (e: IllegalArgumentException) {
            e.message ?: "Penyedia lokasi hilang"
        }
    }

    companion object {
        private const val STEP_MS = 200L
        private const val JITTER_METERS = 1.2
        private const val ARRIVED_ID = 22
        private const val FUSED = "fused"
    }
}

/** Menjaga penggerak lokasi tetap hidup dan menampilkan joystick di atas aplikasi lain. */
class MockService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var overlay: Overlay

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        overlay = Overlay(this, "joystick")
        val type =
            if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
        val view = graph.mock.flow.value
        if (
            !Notifications.startForeground(
                this,
                Notifications.ID_LOCATION,
                notification(view),
                type,
            )
        ) {
            graph.mock.stop()
            stopSelf()
            return
        }
        scope.launch {
            combine(graph.settings.joystickOverlay.flow, appVisible) { want, visible ->
                    want && !visible
                }
                .collect { show ->
                    if (show) overlay.show { drag -> JoystickBubble(drag) } else overlay.hide()
                }
        }
        scope.launch {
            var last = 0L
            graph.mock.flow.collect { v ->
                val now = SystemClock.elapsedRealtime()
                if (!v.running) stopSelf()
                else if (now - last >= 1_000) {
                    last = now
                    Notifications.show(this@MockService, Notifications.ID_LOCATION, notification(v))
                }
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            STOP -> graph.mock.stop()
            PAUSE -> graph.mock.pause(!graph.mock.flow.value.paused)
        }
        if (!graph.mock.flow.value.running) stopSelf()
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        scope.cancel()
        overlay.hide()
        super.onDestroy()
    }

    private fun notification(v: MockView) =
        Notifications.ongoing(this, Notifications.LOCATION, Screen.LOCATION)
            .setContentTitle(
                when {
                    v.arrived -> "Lokasi simulasi · tiba di tujuan"
                    v.onRoute -> "Lokasi simulasi · ${Formats.percent(v.progress)} rute"
                    else -> "Lokasi simulasi menyala"
                }
            )
            .setContentText(
                listOfNotNull(
                        "${Formats.decimal(v.kmh, 0)} km/jam",
                        if (v.onRoute) "sisa ${Formats.meters(v.routeMeters * (1 - v.progress))}"
                        else v.point?.let { Formats.coordinate(it.lat, it.lng) },
                    )
                    .joinToString(" · ")
            )
            .apply {
                if (v.onRoute && !v.arrived) {
                    setProgress(100, (v.progress * 100).toInt(), false)
                    addAction(
                        0,
                        if (v.paused) "Lanjutkan" else "Jeda",
                        Notifications.service(this@MockService, MockService::class.java, PAUSE, 61),
                    )
                }
            }
            .addAction(
                0,
                "Hentikan",
                Notifications.service(this, MockService::class.java, STOP, 62),
            )
            .build()

    companion object {
        private const val STOP = "henti"
        private const val PAUSE = "jeda"

        /** Joystick mengambang disembunyikan selama Mandala sendiri terbuka. */
        val appVisible = MutableStateFlow(false)
    }
}
