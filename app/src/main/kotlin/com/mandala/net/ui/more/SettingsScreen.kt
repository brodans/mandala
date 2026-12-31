package com.mandala.net.ui.more

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BatterySaver
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Code
import androidx.compose.material.icons.rounded.Fullscreen
import androidx.compose.material.icons.rounded.Gavel
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.VpnLock
import androidx.compose.material.icons.rounded.Widgets
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.net.graph
import com.mandala.net.platform.Access
import com.mandala.net.platform.Special
import com.mandala.net.platform.openFirst
import com.mandala.net.platform.openWeb
import com.mandala.net.service.CallCenter
import com.mandala.net.service.NetMeterService
import com.mandala.net.service.UpdateJob
import com.mandala.net.ui.LocalMessenger
import com.mandala.net.ui.components.Chips
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Segments
import com.mandala.net.ui.components.Sheet
import com.mandala.net.ui.components.SwitchItem
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberAccessRequest
import com.mandala.net.ui.components.rememberDialerRequest
import com.mandala.net.ui.components.rememberResumeCount
import com.mandala.net.ui.components.rememberVpnRequest
import com.mandala.net.ui.theme.LocalStatus
import com.mandala.net.ui.theme.ThemeChoice
import com.mandala.net.ui.update.UpdateRow
import com.mandala.net.widget.Widgets

@Composable
fun SettingsScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val messenger = LocalMessenger.current
    val s = graph.settings
    val theme by s.theme.flow.collectAsStateWithLifecycle()
    val splash by s.animatedSplash.flow.collectAsStateWithLifecycle()
    val meter by s.meterInStatusBar.flow.collectAsStateWithLifecycle()
    val autoUpdate by s.updateAuto.flow.collectAsStateWithLifecycle()
    val resumed = rememberResumeCount()
    var licenses by remember { mutableStateOf(false) }
    val notify = rememberAccessRequest {
        if (Access.NOTIFICATIONS.granted(context)) {
            s.meterInStatusBar.value = true
            NetMeterService.sync(context)
        } else messenger.show("Izin Notifikasi dibutuhkan")
    }
    ListPage("Pengaturan", onBack) {
        item { SectionTitle("Tampilan") }
        item {
            Panel {
                Text("Tema", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                Segments(ThemeChoice.entries, theme, { s.theme.value = it }, { it.label })
                SwitchItem("Animasi pembuka", splash, { s.animatedSplash.value = it })
                SwitchItem(
                    "Kecepatan di status bar",
                    meter,
                    { on ->
                        if (on) notify(listOf(Access.NOTIFICATIONS))
                        else {
                            s.meterInStatusBar.value = false
                            NetMeterService.sync(context)
                        }
                    },
                    "Angka unduh dan unggah tampil sebagai ikon",
                )
            }
        }
        item { SectionTitle("Widget layar utama") }
        item {
            Panel(padding = 12.dp) {
                Widgets.all.forEach { w ->
                    RowItem(
                        w.title,
                        detail = w.detail,
                        icon = Icons.Rounded.Widgets,
                        onClick = {
                            val manager = AppWidgetManager.getInstance(context)
                            val ok =
                                manager.isRequestPinAppWidgetSupported &&
                                    manager.requestPinAppWidget(
                                        ComponentName(context, w.provider),
                                        null,
                                        null,
                                    )
                            if (!ok)
                                messenger.show(
                                    "Tahan layar utama lalu pilih Widget untuk memasangnya"
                                )
                        },
                    )
                }
            }
        }
        item { SectionTitle("Telepon") }
        item { PhoneSettings() }
        item { SectionTitle("Akses khusus") }
        item { SpecialPanel(resumed.intValue) { resumed.intValue++ } }
        item { SectionTitle("Izin") }
        item {
            val request = rememberAccessRequest { resumed.intValue++ }
            Panel(padding = 12.dp) {
                Access.entries
                    .filter { it.permissions.isNotEmpty() }
                    .forEach { a ->
                        val on = remember(resumed.intValue) { a.granted(context) }
                        Grant(a.title, a.why, Icons.Rounded.VerifiedUser, on) { request(listOf(a)) }
                    }
            }
        }
        item { SectionTitle("Tentang") }
        item {
            Panel(padding = 12.dp) {
                UpdateRow()
                SwitchItem(
                    "Periksa pembaruan otomatis",
                    autoUpdate,
                    { on ->
                        s.updateAuto.value = on
                        UpdateJob.sync(context)
                    },
                    "Saat aplikasi dibuka dan dua kali sehari di latar belakang",
                )
                RowItem(
                    "Kode sumber",
                    detail = "github.com/brodans/mandala",
                    icon = Icons.Rounded.Code,
                    tone = Tone.NEUTRAL,
                    onClick = { context.openWeb("https://github.com/brodans/mandala") },
                )
                RowItem(
                    "Lisensi dan sumber data",
                    icon = Icons.Rounded.Gavel,
                    tone = Tone.NEUTRAL,
                    onClick = { licenses = true },
                )
            }
        }
    }
    if (licenses)
        Sheet("Lisensi dan sumber data", { licenses = false }) {
            listOf(
                    "Peta" to
                        "© kontributor OpenStreetMap (ODbL). Ubin dari OpenFreeMap, citra satelit dari Esri.",
                    "Pencarian alamat" to "Nominatim, OpenStreetMap Foundation.",
                    "Rute" to "OSRM, FOSSGIS.",
                    "Tes kecepatan" to "M-Lab NDT7. Hasilnya diterbitkan sebagai data terbuka.",
                    "Server VPN" to "VPN Gate, Universitas Tsukuba.",
                    "WireGuard" to
                        "Pustaka tunnel resmi, Apache-2.0. WireGuard adalah merek dagang Jason A. Donenfeld.",
                    "Merek perangkat Wi-Fi" to "Daftar OUI IEEE, disusun proyek Wireshark.",
                    "Huruf" to "Plus Jakarta Sans, SIL Open Font License 1.1.",
                    "Pustaka lain" to
                        "AndroidX, Jetpack Compose, Kotlin, OkHttp (Apache-2.0), MapLibre (BSD-2-Clause).",
                )
                .forEach { (k, v) -> RowItem(k, detail = v) }
        }
}

@Composable
private fun Grant(
    title: String,
    detail: String,
    icon: ImageVector,
    on: Boolean,
    onClick: () -> Unit,
) =
    RowItem(
        title,
        detail = detail,
        icon = icon,
        tone = if (on) Tone.SUCCESS else Tone.WARNING,
        onClick = if (on) null else onClick,
        trailing =
            if (on)
                ({ Icon(Icons.Rounded.CheckCircle, "Aktif", tint = LocalStatus.current.success) })
            else null,
    )

@Composable
private fun PhoneSettings() {
    val context = LocalContext.current
    val s = graph.settings
    val tones by s.dialTones.flow.collectAsStateWithLifecycle()
    val vibrate by s.dialVibrate.flow.collectAsStateWithLifecycle()
    val connected by s.callTimer.flow.collectAsStateWithLifecycle()
    val sim by s.preferredSim.flow.collectAsStateWithLifecycle()
    val sims = remember { CallCenter.sims(context) }
    Panel {
        SwitchItem("Nada tombol", tones, { s.dialTones.value = it })
        SwitchItem("Getar tombol", vibrate, { s.dialVibrate.value = it })
        SwitchItem(
            "Getar saat tersambung",
            connected,
            { s.callTimer.value = it },
            "Bergetar sebentar begitu panggilan keluar diangkat",
        )
        if (sims.size > 1)
            Column {
                Text("Kartu untuk menelepon", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                Chips(
                    listOf("") + sims.map { it.id },
                    sim,
                    { s.preferredSim.value = it },
                    { id -> sims.firstOrNull { it.id == id }?.label ?: "Tanya setiap kali" },
                )
            }
        RowItem(
            "Setelan panggilan Android",
            detail = "Nada dering, pengalihan, dan panggilan tunggu",
            icon = Icons.Rounded.Phone,
            onClick = {
                context.openFirst(Intent(android.telecom.TelecomManager.ACTION_SHOW_CALL_SETTINGS))
            },
        )
    }
}

@Composable
private fun SpecialPanel(count: Int, onChanged: () -> Unit) {
    val context = LocalContext.current
    val dialer = rememberDialerRequest { onChanged() }
    val vpn = rememberVpnRequest()
    Panel(padding = 12.dp) {
        Grant(
            "Aplikasi Telepon default",
            "Untuk telepon ulang dan blokir panggilan",
            Icons.Rounded.Phone,
            remember(count) { Special.isDefaultDialer(context) },
            dialer,
        )
        Grant(
            "Tampil di atas aplikasi lain",
            "Untuk joystick dan kendali telepon ulang",
            Icons.Rounded.Layers,
            remember(count) { Special.canOverlay(context) },
        ) {
            context.openFirst(Special.overlayIntent(context))
        }
        Grant(
            "Aplikasi lokasi simulasi",
            "Dipilih di Opsi Pengembang",
            Icons.Rounded.Place,
            remember(count) { Special.canMock(context) },
        ) {
            context.openFirst(Special.developerIntent(context))
        }
        Grant(
            "Sambungan VPN",
            "Untuk VPN dan firewall",
            Icons.Rounded.VpnLock,
            remember(count) { Special.vpnReady(context) },
        ) {
            vpn(onChanged)
        }
        Grant(
            "Layar penuh saat berdering",
            "Menampilkan panggilan masuk di layar kunci",
            Icons.Rounded.Fullscreen,
            remember(count) { Special.canFullScreen(context) },
        ) {
            context.openFirst(Special.fullScreenIntent(context))
        }
        Grant(
            "Tanpa batasan baterai",
            "Agar layanan tidak dimatikan pabrikan HP",
            Icons.Rounded.BatterySaver,
            remember(count) { Special.ignoresBattery(context) },
        ) {
            context.openFirst(Special.batteryIntent())
        }
        RowItem(
            "Setelan notifikasi",
            icon = Icons.Rounded.Notifications,
            tone = Tone.NEUTRAL,
            onClick = {
                context.openFirst(
                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                )
            },
        )
    }
}
