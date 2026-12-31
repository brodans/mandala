package com.mandala.net.platform

import android.Manifest
import android.app.AppOpsManager
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.net.VpnService
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import android.telecom.TelecomManager
import androidx.core.content.ContextCompat

/** Kelompok izin, dijelaskan dengan bahasa pengguna. */
enum class Access(val title: String, val why: String, val permissions: List<String>) {
    PHONE(
        "Telepon",
        "Menelepon, membaca status panggilan, dan sinyal kartu SIM",
        listOfNotNull(
            Manifest.permission.READ_PHONE_STATE,
            Manifest.permission.READ_PHONE_NUMBERS,
            Manifest.permission.CALL_PHONE,
            if (Build.VERSION.SDK_INT >= 28) Manifest.permission.ANSWER_PHONE_CALLS else null,
        ),
    ),
    CALL_LOG(
        "Riwayat panggilan",
        "Menampilkan dan menghapus riwayat telepon",
        listOf(Manifest.permission.READ_CALL_LOG, Manifest.permission.WRITE_CALL_LOG),
    ),
    CONTACTS(
        "Kontak",
        "Menampilkan nama dan menyaring nomor tak dikenal",
        listOf(Manifest.permission.READ_CONTACTS),
    ),
    LOCATION(
        "Lokasi",
        "Android mewajibkannya untuk memindai Wi-Fi dan menara, serta untuk peta",
        listOf(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
        ),
    ),
    NOTIFICATIONS(
        "Notifikasi",
        "Panggilan masuk, status VPN, dan telepon ulang",
        if (Build.VERSION.SDK_INT >= 33) listOf(Manifest.permission.POST_NOTIFICATIONS)
        else emptyList(),
    ),
    NEARBY(
        "Perangkat sekitar",
        "Memindai Wi-Fi dan memakai headset Bluetooth",
        listOfNotNull(
            if (Build.VERSION.SDK_INT >= 33) Manifest.permission.NEARBY_WIFI_DEVICES else null,
            if (Build.VERSION.SDK_INT >= 31) Manifest.permission.BLUETOOTH_CONNECT else null,
        ),
    );

    fun granted(context: Context): Boolean = permissions.all {
        ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
    }
}

/** Hak khusus yang diberikan lewat layar Setelan, bukan lewat dialog izin. */
object Special {
    fun isDefaultDialer(context: Context): Boolean =
        context.getSystemService(TelecomManager::class.java)?.defaultDialerPackage ==
            context.packageName

    fun dialerIntent(context: Context): Intent? =
        if (Build.VERSION.SDK_INT >= 29) {
            val roles = context.getSystemService(RoleManager::class.java)
            if (roles.isRoleAvailable(RoleManager.ROLE_DIALER))
                roles.createRequestRoleIntent(RoleManager.ROLE_DIALER)
            else null
        } else
            Intent(TelecomManager.ACTION_CHANGE_DEFAULT_DIALER)
                .putExtra(
                    TelecomManager.EXTRA_CHANGE_DEFAULT_DIALER_PACKAGE_NAME,
                    context.packageName,
                )

    fun canOverlay(context: Context): Boolean = Settings.canDrawOverlays(context)

    fun overlayIntent(context: Context) =
        Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:${context.packageName}"),
        )

    fun ignoresBattery(context: Context): Boolean =
        context
            .getSystemService(PowerManager::class.java)
            .isIgnoringBatteryOptimizations(context.packageName)

    fun batteryIntent(): Intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)

    fun canMock(context: Context): Boolean {
        val ops = context.getSystemService(AppOpsManager::class.java)
        @Suppress("DEPRECATION")
        return runCatching {
                ops.checkOpNoThrow(
                    AppOpsManager.OPSTR_MOCK_LOCATION,
                    Process.myUid(),
                    context.packageName,
                ) == AppOpsManager.MODE_ALLOWED
            }
            .getOrDefault(false)
    }

    fun developerOptionsOn(context: Context): Boolean =
        Settings.Global.getInt(
            context.contentResolver,
            Settings.Global.DEVELOPMENT_SETTINGS_ENABLED,
            0,
        ) == 1

    fun developerIntent(context: Context): Intent =
        if (developerOptionsOn(context)) Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS)
        else Intent(Settings.ACTION_DEVICE_INFO_SETTINGS)

    fun canFullScreen(context: Context): Boolean =
        Build.VERSION.SDK_INT < 34 ||
            context
                .getSystemService(android.app.NotificationManager::class.java)
                .canUseFullScreenIntent()

    fun fullScreenIntent(context: Context): Intent =
        if (Build.VERSION.SDK_INT >= 34)
            Intent(
                Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                Uri.parse("package:${context.packageName}"),
            )
        else appIntent(context)

    fun vpnReady(context: Context): Boolean = runCatching {
        VpnService.prepare(context) == null
    }
        .getOrDefault(false)

    fun appIntent(context: Context) =
        Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:${context.packageName}"),
        )
}
