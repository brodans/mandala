package com.mandala.net

import android.Manifest
import android.app.Activity
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.ContactsContract
import android.provider.Settings
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import com.mandala.net.service.MandalaVpnService
import com.mandala.net.service.MandalaVpnState

class MandalaBridge(private val activity: Activity) {
    private val settings = SettingsHelper(activity)
    private val signalMonitor = SignalStrengthMonitor(activity)

    @Volatile
    @JvmField
    var pendingTab: Int = -1

    init {
        try { signalMonitor.startMonitoring() } catch (_: Exception) {}
    }

    fun onDestroy() {
        try { signalMonitor.stopMonitoring() } catch (_: Exception) {}
    }

    @JavascriptInterface
    fun getPlatform(): String = "android"

    @JavascriptInterface
    fun getPendingTab(): Int {
        val t = pendingTab
        pendingTab = -1
        return t
    }

    @JavascriptInterface
    fun isAmoledTheme(): Boolean = settings.isAmoledTheme

    @JavascriptInterface
    fun setAmoledTheme(enabled: Boolean) {
        settings.isAmoledTheme = enabled
    }

    @JavascriptInterface
    fun setSystemBarTheme(dark: Boolean) {
        runUi {
            try {
                val bg = if (dark) android.graphics.Color.parseColor("#0A0F1A") else android.graphics.Color.parseColor("#F8FAFC")
                activity.window.statusBarColor = bg
                activity.window.navigationBarColor = bg
                val controller = androidx.core.view.WindowCompat.getInsetsController(activity.window, activity.window.decorView)
                controller.isAppearanceLightStatusBars = !dark
                controller.isAppearanceLightNavigationBars = !dark
            } catch (_: Exception) {}
        }
    }

    private fun isEmulatorDevice(): Boolean {
        val fingerprint = Build.FINGERPRINT ?: ""
        val model = Build.MODEL ?: ""
        val product = Build.PRODUCT ?: ""
        val brand = Build.BRAND ?: ""
        val device = Build.DEVICE ?: ""
        val manufacturer = Build.MANUFACTURER ?: ""
        return (fingerprint.startsWith("generic")
                || fingerprint.startsWith("unknown")
                || model.contains("google_sdk")
                || model.contains("Emulator")
                || model.contains("Android SDK built for x86")
                || product.contains("sdk_gphone")
                || product.contains("emulator")
                || product.contains("simulator")
                || (brand.startsWith("generic") && device.startsWith("generic"))
                || manufacturer.contains("Genymotion"))
    }

    @JavascriptInterface
    fun openDeveloperOptions() {
        runUi { openDeveloperSettingsCompat() }
    }

    @JavascriptInterface
    fun openLocationSettings() {
        runUi {
            try { activity.startActivity(android.content.Intent(android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS)) } catch (_: Exception) {}
        }
    }

    private fun openDeveloperSettingsCompat() {
        val extrasBundle = android.os.Bundle().apply {
            putString(":settings:fragment_args_key", "mock_location_app")
            putString(":settings:show_fragment_args", "mock_location_app")
            putString("extra_fragment_key", "mock_location_app")
            putString("show_fragment_args_key", "mock_location_app")
            putString("android:view_id", "mock_location_app")
        }

        val devIntent = Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtras(extrasBundle)
            putExtra(":settings:show_fragment_args", extrasBundle)
            putExtra(":settings:fragment_args_key", "mock_location_app")
            putExtra(":settings:show_fragment_args_key", "mock_location_app")
            putExtra("extra_fragment_key", "mock_location_app")
            putExtra("show_fragment_args_key", "mock_location_app")
            putExtra("android:view_id", "mock_location_app")
            putExtra("android:view_id_resource_name", "mock_location_app")
        }

        val intentsToTry = listOf(
            devIntent,
            Intent().apply {
                setClassName("com.android.settings", "com.android.settings.Settings\$DevelopmentSettingsDashboardActivity")
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtras(extrasBundle)
                putExtra(":settings:show_fragment_args", extrasBundle)
                putExtra(":settings:fragment_args_key", "mock_location_app")
                putExtra("show_fragment_args_key", "mock_location_app")
            },
            Intent().apply {
                setClassName("com.android.settings", "com.android.settings.Settings\$DevelopmentSettingsActivity")
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtras(extrasBundle)
            },
            Intent().apply {
                setClassName("com.android.settings", "com.android.settings.DevelopmentSettings")
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtras(extrasBundle)
            },
            Intent(Settings.ACTION_DEVICE_INFO_SETTINGS).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            Intent(Settings.ACTION_SETTINGS).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
        )

        val isEmu = isEmulatorDevice()
        val deviceTypeLabel = if (isEmu) "Emulator" else "HP Asli (${Build.MANUFACTURER} ${Build.MODEL})"
        var launched = false
        for ((index, intentToTry) in intentsToTry.withIndex()) {
            try {
                activity.startActivity(intentToTry)
                launched = true
                val toastMsg = when {
                    index < 4 -> if (isEmu)
                        "Terdeteksi $deviceTypeLabel. Membuka Opsi Developer & mencoba scroll ke 'Pilih aplikasi lokasi palsu'."
                    else
                        "Terdeteksi $deviceTypeLabel. Membuka Opsi Developer. Cari/pilih 'Aplikasi lokasi palsu' lalu pilih Mandala Net."
                    index == 4 -> "Opsi Developer belum aktif. Ketuk 'Nomor Build' 7x di Info Perangkat."
                    else -> "Buka Pengaturan lalu cari 'Opsi Developer / Opsi Pengembang'."
                }
                android.widget.Toast.makeText(activity, toastMsg, android.widget.Toast.LENGTH_LONG).show()
                break
            } catch (_: Exception) { }
        }
        if (!launched) {
            android.widget.Toast.makeText(activity, "Gagal membuka Pengaturan otomatis. Buka manual: Opsi Developer > Pilih aplikasi lokasi palsu.", android.widget.Toast.LENGTH_LONG).show()
        }
    }


    @JavascriptInterface
    fun refreshSignal() {
        try { signalMonitor.stopMonitoring() } catch (_: Exception) {}
        try { signalMonitor.startMonitoring() } catch (_: Exception) {}
    }

    @JavascriptInterface
    fun getSignalInfo(): String {
        return try {
            val s = signalMonitor.signalFlow.value
            val o = JSONObject()
            o.put("dbm", s.dbm)
            o.put("asu", s.asu)
            o.put("qualityPercent", s.qualityPercent)
            o.put("levelDescription", s.levelDescription)
            o.put("networkType", s.networkType)
            o.put("carrierName", s.carrierName)
            o.put("isWifiConnected", s.isWifiConnected)
            o.put("wifiSsid", s.wifiSsid)
            o.put("wifiBssid", s.wifiBssid)
            o.put("wifiDbm", s.wifiDbm)
            o.put("wifiLinkSpeed", s.wifiLinkSpeed)
            o.put("wifiFrequency", s.wifiFrequency)
            o.put("wifiChannel", s.wifiChannel)
            o.put("wifiIp", s.wifiIp)
            o.put("wifiMac", s.wifiMac)
            o.put("sim1Carrier", s.sim1Carrier)
            o.put("sim1Dbm", s.sim1Dbm)
            o.put("sim1NetworkType", s.sim1NetworkType)
            o.put("sim1Band", s.sim1Band)
            o.put("sim1FreqRange", s.sim1FreqRange)
            o.put("sim1Cid", s.sim1Cid)
            o.put("sim1Pci", s.sim1Pci)
            o.put("sim1Enb", s.sim1Enb)
            o.put("sim1LacTac", s.sim1LacTac)
            o.put("sim1Mcc", s.sim1Mcc)
            o.put("sim1Mnc", s.sim1Mnc)
            o.put("sim1Arfcn", s.sim1Arfcn)
            o.put("sim2Carrier", s.sim2Carrier)
            o.put("sim2Dbm", s.sim2Dbm)
            o.put("sim2NetworkType", s.sim2NetworkType)
            o.put("sim2Band", s.sim2Band)
            o.put("sim2FreqRange", s.sim2FreqRange)
            o.put("sim2Cid", s.sim2Cid)
            o.put("sim2Pci", s.sim2Pci)
            o.put("sim2Enb", s.sim2Enb)
            o.put("sim2LacTac", s.sim2LacTac)
            o.put("sim2Mcc", s.sim2Mcc)
            o.put("sim2Mnc", s.sim2Mnc)
            o.put("sim2Arfcn", s.sim2Arfcn)
            o.put("isDualSim", s.isDualSim)
            o.put("activeSimSlot", s.activeSimSlot)
            o.put("cellHistory", JSONArray(s.cellHistory))
            o.put("wifiHistory", JSONArray(s.wifiHistory))
            val towers = JSONArray()
            s.towers.forEach { t ->
                val to = JSONObject()
                to.put("type", t.type); to.put("cid", t.cid); to.put("lacTac", t.lacTac)
                to.put("pci", t.pci); to.put("dbm", t.dbm); to.put("isServing", t.isServing)
                towers.put(to)
            }
            o.put("towers", towers)
            o.toString()
        } catch (e: Exception) { "{\"error\":\"${e.message}\"}" }
    }

    @JavascriptInterface
    fun getInstalledApps(): String {
        return try {
            val pm = activity.packageManager
            val apps = pm.getInstalledApplications(PackageManager.GET_META_DATA)
            val wifiBlocked = settings.getBlockedAppsWifi()
            val cellBlocked = settings.getBlockedAppsCellular()
            val arr = JSONArray()
            apps.filter { pm.getLaunchIntentForPackage(it.packageName) != null || (it.flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM) == 0 }
                .sortedBy { pm.getApplicationLabel(it).toString().lowercase() }
                .take(400)
                .forEach { app ->
                    val o = JSONObject()
                    o.put("name", pm.getApplicationLabel(app).toString())
                    o.put("packageName", app.packageName)
                    o.put("isSystem", (app.flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0)
                    o.put("isBlockedWifi", wifiBlocked.contains(app.packageName))
                    o.put("isBlockedCellular", cellBlocked.contains(app.packageName))
                    arr.put(o)
                }
            arr.toString()
        } catch (_: Exception) { "[]" }
    }

    @JavascriptInterface
    fun getAppIcon(packageName: String): String {
        return try {
            val pm = activity.packageManager
            val drawable = pm.getApplicationIcon(packageName)
            val size = 96
            val bitmap = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888)
            val canvas = android.graphics.Canvas(bitmap)
            drawable.setBounds(0, 0, size, size)
            drawable.draw(canvas)
            val out = java.io.ByteArrayOutputStream()
            bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 90, out)
            val b64 = android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP)
            bitmap.recycle()
            "data:image/png;base64,$b64"
        } catch (_: Exception) {
            ""
        }
    }

    @JavascriptInterface
    fun getDeviceSnapshot(): String {
        return try {
            val cpu = HardwareUtils.getCpuInfo()
            val gpu = HardwareUtils.getGpuInfo(activity)
            val dev = HardwareUtils.getDeviceInfo(activity)
            val sys = HardwareUtils.getSystemInfo(activity)
            val liveClocks = HardwareUtils.getLiveClockSpeeds(cpu.cores)

            val o = JSONObject()
            o.put("model", dev.model)
            o.put("brand", dev.brand)
            o.put("manufacturer", dev.manufacturer)
            o.put("device", Build.DEVICE)
            o.put("product", Build.PRODUCT)
            o.put("hardware", dev.hardware)
            o.put("board", dev.board)
            o.put("androidVersion", sys.androidVersion)
            o.put("sdkInt", sys.apiLevel)
            o.put("securityPatch", sys.securityPatch)
            o.put("buildId", sys.buildId)
            o.put("fingerprint", Build.FINGERPRINT)
            o.put("supportedAbis", JSONArray(cpu.supportedAbis))
            o.put("uptime", sys.uptime)
            o.put("kernelVersion", sys.kernelVersion)
            o.put("bootloader", sys.bootloader)
            o.put("javaVm", sys.javaVm)
            o.put("selinux", "Unknown")
            o.put("isRooted", sys.isRooted)
            o.put("screenResolution", dev.resolution)
            o.put("refreshRate", "-")
            o.put("density", dev.density)

            o.put("totalRam", dev.totalRam)
            o.put("usedRam", dev.usedRam)
            o.put("availRam", dev.availableRam)
            o.put("totalStorage", dev.totalStorage)
            o.put("usedStorage", dev.usedStorage)
            o.put("availStorage", dev.availableStorage)

            o.put("cpuModel", "${cpu.socVendor} ${cpu.socName}".trim())
            o.put("cpuVendor", cpu.socVendor)
            o.put("cpuArchitecture", cpu.architecture)
            o.put("cpuTopology", cpu.topology)
            o.put("cpuProcess", cpu.process)
            o.put("cpuRevision", cpu.revision)
            o.put("cpuMinFreq", cpu.minFrequency)
            o.put("cpuMaxFreq", cpu.maxFrequency)
            o.put("cpuGovernor", cpu.governor)
            o.put("cpuCores", cpu.cores)
            val freqs = JSONArray()
            for (i in 0 until cpu.cores) {
                freqs.put("Core $i: ${liveClocks[i] ?: "-"}")
            }
            o.put("cpuFreqs", freqs)

            o.put("gpuRenderer", gpu.renderer)
            o.put("gpuVendor", gpu.vendor)
            o.put("gpuLoad", gpu.load)

            // Battery via HardwareUtils
            val battIntent = activity.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val b = JSONObject()
            var battTemp = 30.0f
            if (battIntent != null) {
                val bi = HardwareUtils.getBatteryInfo(battIntent)
                battTemp = bi.temperature
                val pctVal = bi.level
                b.put("level", pctVal)
                b.put("temperature", bi.temperature.toDouble())
                b.put("voltage", bi.voltage)
                b.put("isCharging", bi.status.equals("Charging", true) || bi.status.equals("Full", true))
                b.put("status", bi.status)
                b.put("health", bi.health)
                b.put("technology", bi.technology)
                b.put("powerSource", bi.powerSource)
            } else {
                b.put("level", 0); b.put("temperature", 0); b.put("voltage", 0); b.put("isCharging", false)
                b.put("status", "Unknown"); b.put("health", "Unknown"); b.put("technology", "-"); b.put("powerSource", "-")
            }
            o.put("battery", b)

            // Sensors via HardwareUtils
            val sm = activity.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
            val sensorsArr = JSONArray()
            if (sm != null) {
                HardwareUtils.getSensorsList(sm).take(120).forEach { s ->
                    val so = JSONObject()
                    so.put("name", s.name)
                    so.put("type", "${s.power} mA")
                    so.put("vendor", s.vendor)
                    so.put("maxRange", 0)
                    so.put("resolution", 0)
                    sensorsArr.put(so)
                }
            }
            o.put("sensors", sensorsArr)

            // Thermal Zones via HardwareUtils
            val thermArr = JSONArray()
            HardwareUtils.getThermalZones(activity, battTemp).forEach { z ->
                val zo = JSONObject()
                zo.put("name", z.name)
                zo.put("temp", z.temp.toDouble())
                thermArr.put(zo)
            }
            o.put("thermalZones", thermArr)
            o.toString()
        } catch (_: Exception) { "{}" }
    }

    @JavascriptInterface
    fun openNetworkSettings() { runUi {
        val intents = listOf(
            Intent(Settings.ACTION_NETWORK_OPERATOR_SETTINGS),
            Intent(Settings.ACTION_DATA_ROAMING_SETTINGS),
            Intent(Settings.ACTION_WIRELESS_SETTINGS),
            Intent(Settings.ACTION_SETTINGS)
        )
        for (i in intents) {
            try { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); activity.startActivity(i); return@runUi } catch (_: Exception) {}
        }
    } }

    @JavascriptInterface
    fun openWifiSettings() { runUi { safeStart(Intent(Settings.ACTION_WIFI_SETTINGS)) } }

    private fun openWifiPanelInternal() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val panel = Intent(Settings.Panel.ACTION_WIFI)
                panel.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                activity.startActivity(panel)
                return
            }
        } catch (_: Exception) {}
        safeStart(Intent(Settings.ACTION_WIFI_SETTINGS))
    }

    @JavascriptInterface
    fun openWifiPanel() { runUi { openWifiPanelInternal() } }

    /**
     * Native Wi-Fi recovery/diagnostic snapshot (inspired by wifi.py recovery
     * helpers): adapter state, link properties, DNS/gateway, validation &
     * captive portal flags. Read-only and permission-gated by the OS.
     */
    @JavascriptInterface
    fun getWifiRecoveryInfo(): String {
        return try {
            val o = JSONObject()
            val wm = activity.applicationContext.getSystemService(Context.WIFI_SERVICE) as? android.net.wifi.WifiManager
            val cm = activity.applicationContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? android.net.ConnectivityManager

            val wifiEnabled = try { wm?.isWifiEnabled ?: false } catch (_: Exception) { false }
            o.put("wifiEnabled", wifiEnabled)

            val airplane = try {
                Settings.Global.getInt(activity.contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1
            } catch (_: Exception) { false }
            o.put("airplaneMode", airplane)

            val active = try { cm?.activeNetwork } catch (_: Exception) { null }
            val caps = if (active != null) try { cm?.getNetworkCapabilities(active) } catch (_: Exception) { null } else null
            val lp = if (active != null) try { cm?.getLinkProperties(active) } catch (_: Exception) { null } else null

            val connectedWifi = caps?.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) == true
            val connectedCell = caps?.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR) == true
            o.put("connectedWifi", connectedWifi)
            o.put("connectedCellular", connectedCell)
            o.put("internetCapable", caps?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET) == true)
            o.put("validated", caps?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true)
            val captive = try {
                caps?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL) == true
            } catch (_: Exception) { false }
            o.put("captivePortal", captive)
            o.put("metered", try { cm?.isActiveNetworkMetered ?: false } catch (_: Exception) { false })
            o.put("activeTransport", if (connectedWifi) "wifi" else if (connectedCell) "cellular" else if (active != null) "other" else "none")

            var ssid = ""
            var bssid = ""
            var rssi = -127
            var linkSpeed = 0
            var frequency = 0
            try {
                @Suppress("DEPRECATION")
                val info = wm?.connectionInfo
                if (info != null) {
                    @Suppress("DEPRECATION")
                    val rawSsid = info.ssid ?: ""
                    if (rawSsid != "<unknown ssid>") ssid = rawSsid.trim().trim('"')
                    @Suppress("DEPRECATION")
                    val rawBssid = info.bssid ?: ""
                    if (rawBssid != "02:00:00:00:00:00") bssid = rawBssid
                    rssi = info.rssi
                    linkSpeed = info.linkSpeed
                    frequency = info.frequency
                }
            } catch (_: Exception) {}
            o.put("ssid", ssid)
            o.put("bssid", bssid)
            o.put("rssi", rssi)
            o.put("linkSpeed", linkSpeed)
            o.put("frequency", frequency)
            o.put("channel", frequencyToChannel(frequency))

            val ips = JSONArray()
            var gateway = ""
            var iface = ""
            var domains = ""
            val dns = JSONArray()
            try {
                if (lp != null) {
                    iface = lp.interfaceName ?: ""
                    for (la in lp.linkAddresses) {
                        val addr = la.address?.hostAddress
                        if (!addr.isNullOrEmpty()) ips.put(addr)
                    }
                    for (r in lp.routes) {
                        if (r.isDefaultRoute) {
                            val gw = r.gateway?.hostAddress
                            if (!gw.isNullOrEmpty()) { gateway = gw; break }
                        }
                    }
                    for (d in lp.dnsServers) {
                        val host = d?.hostAddress
                        if (!host.isNullOrEmpty()) dns.put(host)
                    }
                    domains = lp.domains ?: ""
                }
            } catch (_: Exception) {}
            o.put("ipAddresses", ips)
            o.put("gateway", gateway)
            o.put("dnsServers", dns)
            o.put("interfaceName", iface)
            o.put("domains", domains)

            try {
                val tm = activity.applicationContext.getSystemService(Context.TELEPHONY_SERVICE) as? android.telephony.TelephonyManager
                var dataEnabled = false
                if (tm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    dataEnabled = try { tm.isDataEnabled } catch (_: Exception) { false }
                }
                o.put("mobileDataEnabled", dataEnabled)
            } catch (_: Exception) { o.put("mobileDataEnabled", false) }

            val fineLocation = try {
                activity.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            } catch (_: Exception) { false }
            o.put("locationPermission", fineLocation)
            o.put("sdkInt", Build.VERSION.SDK_INT)
            o.put("timestamp", System.currentTimeMillis())
            o.toString()
        } catch (e: Exception) {
            "{\"error\":${JSONObject.quote(e.message ?: "unknown")}}"
        }
    }

    @JavascriptInterface
    fun setWifiEnabled(enabled: Boolean): String {
        return try {
            val wm = activity.applicationContext.getSystemService(Context.WIFI_SERVICE) as? android.net.wifi.WifiManager
            if (wm == null) {
                "{\"ok\":false,\"message\":\"WifiManager tidak tersedia.\"}"
            } else {
                @Suppress("DEPRECATION")
                val current = try { wm.isWifiEnabled } catch (_: Exception) { false }
                if (current == enabled) {
                    val msg = if (enabled) "Wi-Fi sudah aktif." else "Wi-Fi sudah nonaktif."
                    "{\"ok\":true,\"message\":${JSONObject.quote(msg)}}"
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    // Android 10+ melarang aplikasi mengubah state Wi-Fi secara langsung.
                    runUi { openWifiPanelInternal() }
                    "{\"ok\":false,\"message\":\"Android 10+ membatasi toggle Wi-Fi dari aplikasi. Panel Wi-Fi sistem dibuka; ubah dari sana.\"}"
                } else {
                    @Suppress("DEPRECATION")
                    val changed = wm.setWifiEnabled(enabled)
                    val msg = if (changed) {
                        if (enabled) "Permintaan mengaktifkan Wi-Fi dikirim." else "Permintaan menonaktifkan Wi-Fi dikirim."
                    } else {
                        "Sistem menolak perubahan Wi-Fi. Coba melalui panel Wi-Fi."
                    }
                    "{\"ok\":$changed,\"message\":${JSONObject.quote(msg)}}"
                }
            }
        } catch (e: Exception) {
            "{\"ok\":false,\"message\":${JSONObject.quote(e.message ?: "Gagal mengubah state Wi-Fi.")}}"
        }
    }

    @JavascriptInterface
    fun reconnectWifi(): String {
        return try {
            val wm = activity.applicationContext.getSystemService(Context.WIFI_SERVICE) as? android.net.wifi.WifiManager
            if (wm == null) {
                "{\"ok\":false,\"message\":\"WifiManager tidak tersedia.\"}"
            } else {
                @Suppress("DEPRECATION")
                val ok = wm.reconnect()
                val msg = if (ok) "Permintaan sambung ulang Wi-Fi dikirim." else "Sistem menolak sambung ulang; coba panel Wi-Fi."
                "{\"ok\":$ok,\"message\":${JSONObject.quote(msg)}}"
            }
        } catch (e: Exception) {
            "{\"ok\":false,\"message\":${JSONObject.quote(e.message ?: "Gagal menyambung ulang Wi-Fi.")}}"
        }
    }

    @JavascriptInterface
    fun openRadioInfo() { runUi {
        val intents = listOf(
            Intent(Intent.ACTION_MAIN).setClassName("com.android.settings", "com.android.settings.RadioInfo"),
            Intent().setClassName("com.android.settings", "com.android.settings.RadioInfo"),
            Intent(Intent.ACTION_VIEW, Uri.parse("android_secret_code://4636")),
            Intent().setClassName("com.android.settings", "com.android.settings.Settings\$RadioInfoActivity"),
            Intent(Intent.ACTION_MAIN).setClassName("com.android.phone", "com.android.phone.settings.RadioInfo"),
            Intent().setClassName("com.android.settings", "com.android.settings.RadioInfoActivity"),
            Intent().setClassName("com.android.settings", "com.android.settings.Settings\$TestingSettingsActivity"),
            Intent(Intent.ACTION_MAIN).setClassName("com.android.settings", "com.android.settings.TestingSettings")
        )
        for (i in intents) { try { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); activity.startActivity(i); return@runUi } catch (_: Exception) {} }
        safeStart(Intent(Settings.ACTION_NETWORK_OPERATOR_SETTINGS))
    } }

    @JavascriptInterface
    fun requestPhonePermission() { runUi {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val perms = mutableListOf(
                Manifest.permission.READ_PHONE_STATE,
                Manifest.permission.CALL_PHONE,
                Manifest.permission.READ_CONTACTS
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                perms.add(Manifest.permission.READ_PHONE_NUMBERS)
                perms.add(Manifest.permission.ANSWER_PHONE_CALLS)
            }
            activity.requestPermissions(perms.toTypedArray(), 1001)
        }
    } }

    @JavascriptInterface
    fun requestLocationPermission() { runUi {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val perms = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
            if (Build.VERSION.SDK_INT >= 33) {
                try { perms.add(Manifest.permission.NEARBY_WIFI_DEVICES) } catch (_: Exception) {}
            }
            activity.requestPermissions(perms.toTypedArray(), 1002)
        }
    } }

    @JavascriptInterface
    fun requestNotificationPermission() { runUi {
        if (Build.VERSION.SDK_INT >= 33) {
            activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1003)
        }
    } }

    @JavascriptInterface
    fun hasPermission(perm: String): Boolean {
        return try { activity.checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED } catch (_: Exception) { true }
    }

    @JavascriptInterface
    fun canDrawOverlays(): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) Settings.canDrawOverlays(activity) else true
        } catch (_: Exception) { false }
    }

    @JavascriptInterface
    fun requestCallScreenRole() { runUi {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val rm = activity.getSystemService(RoleManager::class.java)
            if (rm != null && !rm.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) {
                activity.startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING), 2001)
            }
        }
    } }

    @JavascriptInterface
    fun isCallScreenRoleHeld(): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val rm = activity.getSystemService(RoleManager::class.java)
                rm?.isRoleHeld(RoleManager.ROLE_CALL_SCREENING) == true
            } else true
        } catch (_: Exception) { false }
    }

    @JavascriptInterface
    fun pickContact() { runUi {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
                activity.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
                activity.requestPermissions(arrayOf(Manifest.permission.READ_CONTACTS), 1004)
                return@runUi
            }
            val intent = Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
            activity.startActivityForResult(intent, 4001)
        } catch (_: Exception) {}
    } }

    @JavascriptInterface
    fun startFirewall() { runUi {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val prepare = android.net.VpnService.prepare(activity)
            if (prepare != null) { activity.startActivityForResult(prepare, 3001); return@runUi }
        }
        FirewallVpnService.startService(activity)
    } }

    @JavascriptInterface
    fun stopFirewall() { runUi { FirewallVpnService.stopService(activity) } }

    @JavascriptInterface
    fun isFirewallRunning(): Boolean = FirewallVpnService.isRunning || settings.isFirewallEnabled

    @JavascriptInterface
    fun setFirewallApps(wifiJson: String, cellJson: String) {
        try {
            val wifi = mutableSetOf<String>(); val cell = mutableSetOf<String>()
            val wa = JSONArray(wifiJson); for (i in 0 until wa.length()) wifi.add(wa.getString(i))
            val ca = JSONArray(cellJson); for (i in 0 until ca.length()) cell.add(ca.getString(i))
            settings.setBlockedAppsWifi(wifi); settings.setBlockedAppsCellular(cell)
            if (FirewallVpnService.isRunning) {
                FirewallVpnService.startService(activity)
            }
        } catch (_: Exception) {}
    }

    @JavascriptInterface
    fun setKillSwitch(enabled: Boolean) {
        settings.isGlobalKillSwitch = enabled
        if (FirewallVpnService.isRunning) {
            runUi { FirewallVpnService.startService(activity) }
        }
    }

    @JavascriptInterface
    fun startRedialer(number: String, delay: Int, ring: Int, max: Int) { runUi {
        val intent = Intent(activity, com.mandala.net.service.RedialerService::class.java).apply {
            action = "ACTION_START_REDIAL"
            putExtra("EXTRA_TARGET_NUMBER", number)
            putExtra("EXTRA_DELAY_SECONDS", delay)
            putExtra("EXTRA_RING_DURATION", ring)
            putExtra("EXTRA_MAX_RETRIES", max)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) activity.startForegroundService(intent) else activity.startService(intent)
    } }

    @JavascriptInterface
    fun toggleRedialerPause() { runUi {
        val intent = Intent(activity, com.mandala.net.service.RedialerService::class.java).apply { action = "ACTION_TOGGLE_PAUSE" }
        activity.startService(intent)
    } }

    @JavascriptInterface
    fun stopRedialer() { runUi {
        val intent = Intent(activity, com.mandala.net.service.RedialerService::class.java).apply { action = "ACTION_STOP_REDIAL" }
        activity.startService(intent)
    } }

    @JavascriptInterface
    fun getRedialerState(): String {
        return try {
            val s = com.mandala.net.service.RedialerService.serviceState.value
            val o = JSONObject()
            o.put("state", s.state.name)
            o.put("callCount", s.callCount)
            o.put("countdown", s.countdown)
            o.put("targetNumber", s.targetNumber)
            o.toString()
        } catch (_: Exception) { "{\"state\":\"IDLE\",\"callCount\":0,\"countdown\":0,\"targetNumber\":\"\"}" }
    }

    @JavascriptInterface
    fun getBlockedCalls(): String {
        return try {
            val arr = JSONArray()
            settings.getBlockedCalls().forEach { c ->
                val o = JSONObject()
                o.put("id", c.id); o.put("phoneNumber", c.phoneNumber); o.put("timestamp", c.timestamp); o.put("rxtype", c.rxtype)
                arr.put(o)
            }
            arr.toString()
        } catch (_: Exception) { "[]" }
    }

    @JavascriptInterface
    fun clearBlockedCalls() { settings.clearBlockedCalls() }

    @JavascriptInterface
    fun setCallBlocking(enabled: Boolean, mode: Int) { settings.isCallBlockingEnabled = enabled; settings.blockMode = mode }

    @JavascriptInterface
    fun openOverlaySettings() { runUi {
        try {
            val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${activity.packageName}"))
            activity.startActivity(intent)
        } catch (_: Exception) {}
    } }

    @JavascriptInterface
    fun openAppSettings() { runUi {
        safeStart(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${activity.packageName}")))
    } }

    @JavascriptInterface
    fun openBatterySettings() { runUi {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val pm = activity.getSystemService(Context.POWER_SERVICE) as? PowerManager
                if (pm != null && !pm.isIgnoringBatteryOptimizations(activity.packageName)) {
                    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${activity.packageName}"))
                    activity.startActivity(intent)
                    return@runUi
                }
            }
        } catch (_: Exception) {}
        safeStart(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
    } }

    @JavascriptInterface
    fun shareText(text: String) { runUi {
        try {
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, text)
            }
            activity.startActivity(Intent.createChooser(intent, "Bagikan"))
        } catch (_: Exception) {}
    } }

    @JavascriptInterface
    fun saveImageBase64(fileName: String, base64DataUrl: String): String {
        return try {
            val clean = base64DataUrl.substringAfter(",", base64DataUrl)
            val bytes = android.util.Base64.decode(clean, android.util.Base64.DEFAULT)
            val safeName = if (fileName.isNotBlank()) fileName else "mandala-photo-${System.currentTimeMillis()}.jpg"
            val mime = when {
                base64DataUrl.startsWith("data:image/png") -> "image/png"
                base64DataUrl.startsWith("data:image/webp") -> "image/webp"
                else -> "image/jpeg"
            }
            val resolver = activity.contentResolver
            val values = android.content.ContentValues().apply {
                put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, safeName)
                put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, "Pictures/Mandala")
                    put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1)
                }
            }
            val uri = resolver.insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                ?: return "{\"ok\":false,\"message\":\"Gagal membuat file media.\"}"
            resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: return "{\"ok\":false,\"message\":\"Gagal menulis file.\"}"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                values.clear()
                values.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
            }
            "{\"ok\":true,\"message\":\"Foto disimpan ke Galeri (Pictures/Mandala).\"}"
        } catch (e: Exception) {
            "{\"ok\":false,\"message\":${org.json.JSONObject.quote(e.message ?: "Gagal menyimpan foto.")}}"
        }
    }

    @JavascriptInterface
    fun getWifiWidgetConfig(): String {
        return try { WifiWidgetProvider.getConfigJson(activity) } catch (_: Throwable) { "{}" }
    }

    @JavascriptInterface
    fun setWifiWidgetConfig(json: String): Boolean {
        return try { WifiWidgetProvider.saveConfig(activity, json) } catch (_: Throwable) { false }
    }

    @JavascriptInterface
    fun refreshWifiWidget(): Boolean {
        return try { WifiWidgetProvider.refreshNow(activity); true } catch (_: Throwable) { false }
    }

    @JavascriptInterface
    fun getWifiScan(): String {
        return try {
            val wm = activity.applicationContext.getSystemService(Context.WIFI_SERVICE) as android.net.wifi.WifiManager
            try { @Suppress("DEPRECATION") wm.startScan() } catch (_: Exception) {}
            val scans = wm.scanResults ?: emptyList()
            val arr = JSONArray()
            scans.sortedByDescending { it.level }.take(60).forEach { r ->
                val o = JSONObject()
                o.put("ssid", r.SSID ?: "")
                o.put("bssid", r.BSSID ?: "")
                o.put("rssi", r.level)
                o.put("frequency", r.frequency)
                o.put("channel", frequencyToChannel(r.frequency))
                o.put("security", r.capabilities ?: "")
                arr.put(o)
            }
            arr.toString()
        } catch (_: Exception) { "[]" }
    }

    private fun frequencyToChannel(freq: Int): Int {
        if (freq == 2484) return 14
        if (freq in 2412..2484) return (freq - 2407) / 5
        if (freq in 5170..5825) return (freq - 5000) / 5
        if (freq in 5955..7115) return (freq - 5950) / 5
        return 0
    }

    @JavascriptInterface
    fun getNetworkMode(): String {
        return try {
            val resolver = activity.contentResolver
            val sb = StringBuilder()
            val names = listOf("preferred_network_mode","preferred_network_mode1","preferred_network_mode2")
            for (name in names) {
                val v = Settings.Global.getInt(resolver, name, Int.MIN_VALUE)
                if (v != Int.MIN_VALUE) {
                    if (sb.isNotEmpty()) sb.append("\n")
                    val label = if (name == "preferred_network_mode1") "SIM 1" else if (name == "preferred_network_mode2") "SIM 2" else "Sistem"
                    sb.append("• ").append(label).append(": ").append(mapNetworkMode(v))
                }
            }
            if (sb.isEmpty()) "Tidak dapat membaca (butuh izin/dukungan sistem)" else sb.toString()
        } catch (e: Exception) { "Error: ${e.message}" }
    }

    private fun mapNetworkMode(mode: Int): String = when (mode) {
        0 -> "WCDMA preferred"
        1 -> "GSM only (2G)"
        2 -> "WCDMA only (3G)"
        3 -> "GSM/WCDMA auto"
        9 -> "LTE/GSM/WCDMA"
        11 -> "LTE only (4G) - Kunci 4G"
        12 -> "LTE/WCDMA"
        22 -> "LTE/TD-SCDMA/GSM"
        25 -> "NR only (5G) - Kunci 5G"
        26 -> "NR/LTE"
        27 -> "NR/LTE/CDMA/EvDo"
        28 -> "NR/LTE/GSM/WCDMA"
        29 -> "NR/LTE/CDMA/EvDo/GSM/WCDMA"
        33 -> "NR/LTE/TD-SCDMA/WCDMA"
        else -> "Mode $mode"
    }

    @JavascriptInterface
    fun getBlockedDataStats(): String {
        return try {
            val obj = JSONObject()
            settings.getBlockedDataStats().forEach { (k,v) -> obj.put(k, v) }
            obj.toString()
        } catch (_: Exception) { "{}" }
    }

    @JavascriptInterface
    fun clearBlockedDataStats() { try { settings.clearBlockedDataStats() } catch (_: Exception) {} }

    @JavascriptInterface
    fun getBlockedAttempts(): String {
        return try { settings.getBlockedAttempts().toString() } catch (_: Exception) { "[]" }
    }

    @JavascriptInterface
    fun clearBlockedAttempts() { try { settings.clearBlockedAttempts() } catch (_: Exception) {} }

    // --- Mock Location ---
    @JavascriptInterface
    fun startMockLocation(lat: Double, lng: Double, speedKmh: Double) { runUi {
        try {
            val intent = Intent(activity, com.mandala.net.service.MockLocationService::class.java).apply {
                action = com.mandala.net.service.MockLocationService.ACTION_START
                putExtra(com.mandala.net.service.MockLocationService.EXTRA_LAT, lat)
                putExtra(com.mandala.net.service.MockLocationService.EXTRA_LNG, lng)
                putExtra(com.mandala.net.service.MockLocationService.EXTRA_SPEED, speedKmh)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) activity.startForegroundService(intent) else activity.startService(intent)
        } catch (_: Exception) {}
    } }

    @JavascriptInterface
    fun stopMockLocation() { runUi {
        try {
            val intent = Intent(activity, com.mandala.net.service.MockLocationService::class.java).apply {
                action = com.mandala.net.service.MockLocationService.ACTION_STOP
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) activity.startForegroundService(intent) else activity.startService(intent)
        } catch (_: Exception) {}
    } }

    @JavascriptInterface
    fun updateMockLocation(lat: Double, lng: Double, speedKmh: Double, bearing: Double) { runUi {
        try {
            val intent = Intent(activity, com.mandala.net.service.MockLocationService::class.java).apply {
                action = com.mandala.net.service.MockLocationService.ACTION_UPDATE
                putExtra(com.mandala.net.service.MockLocationService.EXTRA_LAT, lat)
                putExtra(com.mandala.net.service.MockLocationService.EXTRA_LNG, lng)
                putExtra(com.mandala.net.service.MockLocationService.EXTRA_SPEED, speedKmh)
                putExtra(com.mandala.net.service.MockLocationService.EXTRA_BEARING, bearing.toFloat())
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) activity.startForegroundService(intent) else activity.startService(intent)
        } catch (_: Exception) {}
    } }

    @JavascriptInterface
    fun setMockRoute(routeJson: String, speedKmh: Double, loop: Boolean) { runUi {
        try {
            val intent = Intent(activity, com.mandala.net.service.MockLocationService::class.java).apply {
                action = com.mandala.net.service.MockLocationService.ACTION_SET_ROUTE
                putExtra(com.mandala.net.service.MockLocationService.EXTRA_ROUTE_JSON, routeJson)
                putExtra(com.mandala.net.service.MockLocationService.EXTRA_SPEED, speedKmh)
                putExtra(com.mandala.net.service.MockLocationService.EXTRA_LOOP, loop)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) activity.startForegroundService(intent) else activity.startService(intent)
        } catch (_: Exception) {}
    } }

    @JavascriptInterface
    fun isMockLocationRunning(): Boolean {
        return try { com.mandala.net.service.MockLocationState.isRunning } catch (_: Exception) { false }
    }


    @JavascriptInterface
    fun vpnConnect(configJson: String) { runUi {
        try {
            val o = JSONObject(configJson)
            val name = o.optString("name", "VPN")
            val server = o.optString("server", "")
            val port = o.optInt("port", 1194)
            val proto = o.optString("proto", "udp")
            val config = o.optString("config", "")
            val prepare = android.net.VpnService.prepare(activity)
            if (prepare != null) {
                // store pending config in static state; MainActivity/VpnPermissionActivity handles generic firewall only,
                // so request directly via settings flow: start permission activity by launching prepare intent
                pendingVpnConfigJson = configJson
                activity.startActivityForResult(prepare, 3002)
                return@runUi
            }
            val intent = Intent(activity, MandalaVpnService::class.java).apply {
                putExtra(MandalaVpnService.EXTRA_NAME, name)
                putExtra(MandalaVpnService.EXTRA_SERVER, server)
                putExtra(MandalaVpnService.EXTRA_PORT, port)
                putExtra(MandalaVpnService.EXTRA_PROTO, proto)
                putExtra(MandalaVpnService.EXTRA_CONFIG, config)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) activity.startForegroundService(intent) else activity.startService(intent)
        } catch (_: Exception) {}
    } }

    @Volatile
    @JvmField
    var pendingVpnConfigJson: String? = null

    @JavascriptInterface
    fun vpnDisconnect() { runUi {
        try {
            val intent = Intent(activity, MandalaVpnService::class.java).apply { action = MandalaVpnService.ACTION_STOP }
            activity.startService(intent)
        } catch (_: Exception) {}
    } }

    @JavascriptInterface
    fun vpnGetStatus(): String {
        return try {
            val o = JSONObject()
            o.put("running", MandalaVpnState.running)
            o.put("state", MandalaVpnState.state)
            o.put("profileName", MandalaVpnState.profileName)
            o.put("server", MandalaVpnState.server)
            o.put("startedAt", MandalaVpnState.startedAt)
            o.put("rxBytes", MandalaVpnState.rxBytes)
            o.put("txBytes", MandalaVpnState.txBytes)
            val dur = if (MandalaVpnState.running && MandalaVpnState.startedAt > 0) ((System.currentTimeMillis() - MandalaVpnState.startedAt) / 1000L) else 0L
            o.put("durationSec", dur)
            o.put("message", MandalaVpnState.message)
            o.toString()
        } catch (_: Exception) {
            "{\"running\":false,\"state\":\"disconnected\",\"profileName\":\"\",\"server\":\"\",\"startedAt\":0,\"rxBytes\":0,\"txBytes\":0,\"durationSec\":0,\"message\":\"\"}"
        }
    }
    @JavascriptInterface
    fun getMockLocationStatus(): String {
        return try {
            val o = JSONObject()
            o.put("isRunning", com.mandala.net.service.MockLocationState.isRunning)
            o.put("lat", com.mandala.net.service.MockLocationState.latitude)
            o.put("lng", com.mandala.net.service.MockLocationState.longitude)
            o.put("speedKmh", com.mandala.net.service.MockLocationState.speedKmh)
            o.put("bearing", com.mandala.net.service.MockLocationState.bearing.toDouble())
            o.put("error", com.mandala.net.service.MockLocationState.error)
            o.toString()
        } catch (_: Exception) { "{\"isRunning\":false,\"error\":\"unknown\"}" }
    }

    @JavascriptInterface
    fun openMockLocationSettings() { runUi {
        openDeveloperSettingsCompat()
    } }

    @JavascriptInterface
    fun reverseGeocode(lat: Double, lng: Double): String {
        return try {
            val geocoder = android.location.Geocoder(activity, java.util.Locale("id", "ID"))
            @Suppress("DEPRECATION")
            val addresses = geocoder.getFromLocation(lat, lng, 1)
            val a = addresses?.firstOrNull()
            if (a != null) {
                val line = try { a.getAddressLine(0)?.trim().orEmpty() } catch (_: Exception) { "" }
                val parts = listOfNotNull(
                    a.subLocality?.takeIf { it.isNotBlank() },
                    a.locality?.takeIf { it.isNotBlank() },
                    a.subAdminArea?.takeIf { it.isNotBlank() },
                    a.adminArea?.takeIf { it.isNotBlank() }
                ).distinct()
                val short = parts.joinToString(", ")
                val display = when {
                    line.isNotBlank() -> line
                    short.isNotBlank() -> short
                    else -> ""
                }
                val o = JSONObject()
                o.put("ok", true)
                o.put("display", display)
                o.put("line", line)
                o.put("short", short)
                o.put("locality", a.locality ?: "")
                o.put("subAdminArea", a.subAdminArea ?: "")
                o.put("adminArea", a.adminArea ?: "")
                o.put("country", a.countryName ?: "")
                o.put("postalCode", a.postalCode ?: "")
                o.toString()
            } else {
                "{\"ok\":false,\"display\":\"\"}"
            }
        } catch (e: Exception) {
            try {
                val o = JSONObject()
                o.put("ok", false)
                o.put("display", "")
                o.put("error", e.message ?: "reverse geocode failed")
                o.toString()
            } catch (_: Exception) { "{\"ok\":false,\"display\":\"\"}" }
        }
    }

    private fun safeStart(intent: Intent) {
        try { intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); activity.startActivity(intent) } catch (_: Exception) {}
    }
    private fun runUi(block: () -> Unit) { activity.runOnUiThread { try { block() } catch (_: Exception) {} } }
}
