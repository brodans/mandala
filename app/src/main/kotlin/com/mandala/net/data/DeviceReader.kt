package com.mandala.net.data

import android.app.ActivityManager
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.Sensor
import android.hardware.SensorManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.hardware.display.DisplayManager
import android.opengl.EGL14
import android.opengl.GLES20
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.os.StatFs
import android.os.SystemClock
import android.util.DisplayMetrics
import android.view.Display
import com.mandala.core.device.SocCatalog
import com.mandala.core.text.Formats
import java.io.File
import kotlin.math.hypot
import kotlin.math.roundToInt

data class CoreClock(val index: Int, val khz: Long?, val maxKhz: Long?, val minKhz: Long?)

data class Battery(
    val percent: Int,
    val charging: Boolean,
    val source: String,
    val health: String,
    val celsius: Double?,
    val volts: Double?,
    val milliamps: Int?,
    val capacityMah: Int?,
    val cycles: Int?,
    val technology: String?,
)

data class DeviceLive(
    val cores: List<CoreClock>,
    val ramUsed: Long,
    val ramTotal: Long,
    val battery: Battery,
    val thermal: String?,
    val uptimeSeconds: Long,
    val zones: List<Pair<String, Double>>,
)

data class DeviceFacts(
    val groups: List<Pair<String, List<Pair<String, String?>>>>,
    val sensors: List<SensorFact>,
)

data class SensorFact(val name: String, val vendor: String, val type: String, val milliamps: Float)

/** Membaca perangkat apa adanya. Nilai yang ditutup Android dilaporkan null, tidak dikira-kira. */
class DeviceReader(private val context: Context) {
    private val activity = context.getSystemService(ActivityManager::class.java)
    private val coreCount = Runtime.getRuntime().availableProcessors()

    val socName: String by lazy {
        val candidates =
            listOfNotNull(
                if (Build.VERSION.SDK_INT >= 31) Build.SOC_MODEL else null,
                property("ro.soc.model"),
                property("ro.board.platform"),
                Build.HARDWARE,
                Build.BOARD,
            )
        candidates.firstNotNullOfOrNull(SocCatalog::name)
            ?: candidates.firstOrNull { it.isNotBlank() && it != Build.UNKNOWN }
            ?: "Tidak dikenal"
    }

    fun live(): DeviceLive {
        val memory = ActivityManager.MemoryInfo().also(activity::getMemoryInfo)
        return DeviceLive(
            cores =
                List(coreCount) { i ->
                    CoreClock(
                        i,
                        freq(i, "scaling_cur_freq"),
                        freq(i, "cpuinfo_max_freq"),
                        freq(i, "cpuinfo_min_freq"),
                    )
                },
            ramUsed = memory.totalMem - memory.availMem,
            ramTotal = memory.totalMem,
            battery = battery(),
            thermal = thermal(),
            uptimeSeconds = SystemClock.elapsedRealtime() / 1000,
            zones = zones(),
        )
    }

    private fun freq(core: Int, file: String): Long? =
        read("/sys/devices/system/cpu/cpu$core/cpufreq/$file")?.toLongOrNull()?.takeIf {
            it >= 10_000
        }

    private fun read(path: String): String? = runCatching {
        File(path).readText().trim()
    }
        .getOrNull()
        ?.ifBlank { null }

    private fun property(key: String): String? = runCatching {
        val p = ProcessBuilder("getprop", key).start()
        p.inputStream.bufferedReader().use { it.readText().trim() }
    }
        .getOrNull()
        ?.ifBlank { null }

    private fun battery(): Battery {
        val i =
            context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: Intent()
        val manager = context.getSystemService(BatteryManager::class.java)
        val percent =
            i.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) * 100 /
                i.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
        val status = i.getIntExtra(BatteryManager.EXTRA_STATUS, 0)
        val current = manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW)
        val counter = manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER)
        return Battery(
            percent = percent,
            charging =
                status == BatteryManager.BATTERY_STATUS_CHARGING ||
                    status == BatteryManager.BATTERY_STATUS_FULL,
            source =
                when (i.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0)) {
                    BatteryManager.BATTERY_PLUGGED_AC -> "Pengisi daya"
                    BatteryManager.BATTERY_PLUGGED_USB -> "USB"
                    BatteryManager.BATTERY_PLUGGED_WIRELESS -> "Nirkabel"
                    else -> "Baterai"
                },
            health =
                when (i.getIntExtra(BatteryManager.EXTRA_HEALTH, 0)) {
                    BatteryManager.BATTERY_HEALTH_GOOD -> "Baik"
                    BatteryManager.BATTERY_HEALTH_OVERHEAT -> "Terlalu panas"
                    BatteryManager.BATTERY_HEALTH_COLD -> "Terlalu dingin"
                    BatteryManager.BATTERY_HEALTH_DEAD -> "Rusak"
                    BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE -> "Tegangan berlebih"
                    else -> "Tidak dilaporkan"
                },
            celsius =
                i.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE)
                    .takeIf { it != Int.MIN_VALUE }
                    ?.div(10.0),
            volts =
                i.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0)
                    .takeIf { it > 0 }
                    ?.let { if (it > 100) it / 1000.0 else it.toDouble() },
            // Sebagian pabrikan memakai miliampere, sebagian mikroampere.
            milliamps =
                current
                    .takeIf { it != Int.MIN_VALUE && it != 0 }
                    ?.let { if (kotlin.math.abs(it) > 20_000) it / 1000 else it },
            capacityMah =
                if (counter > 0 && percent > 0)
                    (counter / 10.0 / percent).roundToInt().takeIf { it in 500..30_000 }
                else null,
            cycles =
                if (Build.VERSION.SDK_INT >= 34)
                    i.getIntExtra(BatteryManager.EXTRA_CYCLE_COUNT, -1).takeIf { it > 0 }
                else null,
            technology = i.getStringExtra(BatteryManager.EXTRA_TECHNOLOGY)?.ifBlank { null },
        )
    }

    private fun thermal(): String? =
        if (Build.VERSION.SDK_INT < 29) null
        else
            when (context.getSystemService(PowerManager::class.java).currentThermalStatus) {
                PowerManager.THERMAL_STATUS_NONE -> "Normal"
                PowerManager.THERMAL_STATUS_LIGHT -> "Mulai hangat"
                PowerManager.THERMAL_STATUS_MODERATE -> "Hangat, performa sedikit dibatasi"
                PowerManager.THERMAL_STATUS_SEVERE -> "Panas, performa dibatasi"
                else -> "Sangat panas"
            }

    /** Banyak HP menutup sensor ini; daftar kosong berarti tidak bisa dibaca. */
    private fun zones(): List<Pair<String, Double>> =
        File("/sys/class/thermal")
            .listFiles { f -> f.name.startsWith("thermal_zone") }
            .orEmpty()
            .mapNotNull { dir ->
                val name = read("$dir/type") ?: return@mapNotNull null
                val raw = read("$dir/temp")?.toDoubleOrNull() ?: return@mapNotNull null
                val celsius = if (raw > 1000) raw / 1000 else raw
                if (celsius in 1.0..130.0) name to celsius else null
            }
            .sortedByDescending { it.second }

    fun facts(): DeviceFacts {
        val storage = StatFs(Environment.getDataDirectory().path)
        val sensors =
            context.getSystemService(SensorManager::class.java).getSensorList(Sensor.TYPE_ALL)
        val (vendor, renderer, gles) = gpu()
        return DeviceFacts(
            groups =
                listOf(
                    "Perangkat" to
                        listOf(
                            "Merek" to Build.MANUFACTURER.replaceFirstChar { it.uppercase() },
                            "Model" to Build.MODEL,
                            "Kode" to Build.DEVICE,
                            "Papan" to Build.BOARD,
                        ),
                    "Prosesor" to
                        listOf(
                            "Chip" to socName,
                            "Pembuat" to
                                if (Build.VERSION.SDK_INT >= 31)
                                    Build.SOC_MANUFACTURER.takeIf { it != Build.UNKNOWN }
                                else null,
                            "Inti" to "$coreCount inti",
                            "Susunan inti" to read("/proc/cpuinfo")?.let(SocCatalog::coreSummary),
                            "Arsitektur" to Build.SUPPORTED_ABIS.firstOrNull(),
                            "Kecepatan tertinggi" to
                                (0 until coreCount)
                                    .mapNotNull { freq(it, "cpuinfo_max_freq") }
                                    .maxOrNull()
                                    ?.let(Formats::hertz),
                            "Pengatur" to
                                read("/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor"),
                        ),
                    "Grafis" to
                        listOf(
                            "GPU" to renderer,
                            "Pembuat" to vendor,
                            "OpenGL ES" to gles,
                            "Vulkan" to vulkan(),
                        ),
                    "Memori" to
                        listOf(
                            "RAM" to
                                Formats.bytes(
                                    ActivityManager.MemoryInfo()
                                        .also(activity::getMemoryInfo)
                                        .totalMem
                                ),
                            "Penyimpanan" to Formats.bytes(storage.totalBytes),
                            "Tersisa" to Formats.bytes(storage.availableBytes),
                        ),
                    "Layar" to display(),
                    "Kamera" to cameras(),
                    "Sistem" to
                        listOf(
                            "Android" to "${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})",
                            "Patch keamanan" to Build.VERSION.SECURITY_PATCH,
                            "Nomor build" to Build.DISPLAY,
                            "Kernel" to System.getProperty("os.version"),
                            "Layanan Google Play" to
                                runCatching {
                                    context.packageManager
                                        .getPackageInfo("com.google.android.gms", 0)
                                        .versionName
                                }
                                    .getOrNull(),
                        ),
                    "Keamanan" to
                        listOf(
                            "Enkripsi" to encryption(),
                            "Tanda root" to if (rooted()) "Ditemukan" else "Tidak ditemukan",
                            "Opsi pengembang" to
                                if (com.mandala.net.platform.Special.developerOptionsOn(context))
                                    "Menyala"
                                else "Mati",
                            "Bootloader" to Build.BOOTLOADER.takeIf { it != Build.UNKNOWN },
                        ),
                ),
            sensors =
                sensors.map {
                    SensorFact(
                        it.name,
                        it.vendor,
                        it.stringType.substringAfterLast('.').replace('_', ' '),
                        it.power,
                    )
                },
        )
    }

    private fun encryption(): String =
        when (context.getSystemService(DevicePolicyManager::class.java).storageEncryptionStatus) {
            DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE,
            DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE_PER_USER,
            DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE_DEFAULT_KEY -> "Aktif"
            DevicePolicyManager.ENCRYPTION_STATUS_INACTIVE -> "Tidak aktif"
            else -> "Tidak didukung"
        }

    private fun rooted(): Boolean =
        listOf(
                "/system/bin/su",
                "/system/xbin/su",
                "/sbin/su",
                "/su/bin/su",
                "/system/app/Superuser.apk",
                "/data/adb/magisk",
            )
            .any { File(it).exists() } || Build.TAGS.orEmpty().contains("test-keys")

    private fun display(): List<Pair<String, String?>> {
        val d =
            context.getSystemService(DisplayManager::class.java).getDisplay(Display.DEFAULT_DISPLAY)
                ?: return emptyList()
        @Suppress("DEPRECATION") val m = DisplayMetrics().also(d::getRealMetrics)
        val inches = hypot(m.widthPixels / m.xdpi, m.heightPixels / m.ydpi).toDouble()
        val rates = d.supportedModes.map { it.refreshRate.roundToInt() }.distinct().sorted()
        return listOf(
            "Resolusi" to "${m.widthPixels} × ${m.heightPixels}",
            "Ukuran" to "${Formats.decimal(inches, 1)} inci",
            "Kerapatan" to "${m.densityDpi} dpi",
            "Kecepatan segar" to
                "${d.refreshRate.roundToInt()} Hz (mendukung ${rates.joinToString("/")} Hz)",
            "HDR" to if (d.isHdr) "Didukung" else "Tidak didukung",
        )
    }

    private fun cameras(): List<Pair<String, String?>> = runCatching {
        val manager = context.getSystemService(CameraManager::class.java)
        manager.cameraIdList.map { id ->
            val c = manager.getCameraCharacteristics(id)
            val side =
                when (c.get(CameraCharacteristics.LENS_FACING)) {
                    CameraCharacteristics.LENS_FACING_FRONT -> "Depan"
                    CameraCharacteristics.LENS_FACING_BACK -> "Belakang"
                    else -> "Luar"
                }
            val px = c.get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE)
            val f = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_APERTURES)?.firstOrNull()
            "$side $id" to
                listOfNotNull(
                        px?.let { "${Formats.decimal(it.width * it.height / 1e6, 1)} MP" },
                        f?.let { "f/${Formats.decimal(it.toDouble(), 1)}" },
                    )
                    .joinToString(", ")
                    .ifBlank { null }
        }
    }
        .getOrDefault(emptyList())

    private fun vulkan(): String? {
        val v =
            context.packageManager.systemAvailableFeatures
                .firstOrNull { it.name == "android.hardware.vulkan.version" }
                ?.version ?: return null
        return "${v ushr 22}.${v ushr 12 and 0x3FF}"
    }

    /** Membuka konteks OpenGL kecil di luar layar hanya untuk menanyakan nama GPU. */
    private fun gpu(): Triple<String?, String?, String?> = runCatching {
        val display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
        EGL14.eglInitialize(display, IntArray(1), 0, IntArray(1), 0)
        val configs = arrayOfNulls<android.opengl.EGLConfig>(1)
        val want =
            intArrayOf(
                EGL14.EGL_RENDERABLE_TYPE,
                EGL14.EGL_OPENGL_ES2_BIT,
                EGL14.EGL_SURFACE_TYPE,
                EGL14.EGL_PBUFFER_BIT,
                EGL14.EGL_NONE,
            )
        EGL14.eglChooseConfig(display, want, 0, configs, 0, 1, IntArray(1), 0)
        val ctx =
            EGL14.eglCreateContext(
                display,
                configs[0],
                EGL14.EGL_NO_CONTEXT,
                intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE),
                0,
            )
        val surface =
            EGL14.eglCreatePbufferSurface(
                display,
                configs[0],
                intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE),
                0,
            )
        EGL14.eglMakeCurrent(display, surface, surface, ctx)
        try {
            Triple(
                GLES20.glGetString(GLES20.GL_VENDOR),
                GLES20.glGetString(GLES20.GL_RENDERER),
                GLES20.glGetString(GLES20.GL_VERSION)
                    ?.removePrefix("OpenGL ES ")
                    ?.substringBefore(' '),
            )
        } finally {
            EGL14.eglMakeCurrent(
                display,
                EGL14.EGL_NO_SURFACE,
                EGL14.EGL_NO_SURFACE,
                EGL14.EGL_NO_CONTEXT,
            )
            EGL14.eglDestroySurface(display, surface)
            EGL14.eglDestroyContext(display, ctx)
        }
    }
        .getOrDefault(Triple(null, null, null))

    fun report(): String = buildString {
        append("Laporan perangkat Mandala\n")
        facts().groups.forEach { (title, rows) ->
            append("\n$title\n")
            rows.forEach { (k, v) -> append("  $k: ${v ?: "Tidak tersedia"}\n") }
        }
    }
}
