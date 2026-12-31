package com.mandala.net.ui.force

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.AirplanemodeActive
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.DataUsage
import androidx.compose.material.icons.rounded.Dialpad
import androidx.compose.material.icons.rounded.NetworkCell
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.SimCard
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.cell.NetworkModes
import com.mandala.core.cell.Operators
import com.mandala.core.cell.ServiceCode
import com.mandala.net.graph
import com.mandala.net.platform.openFirst
import com.mandala.net.ui.LocalMessenger
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.Pill
import com.mandala.net.ui.components.PrimaryButton
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.phone.rememberCaller

/** Layar tersembunyi Android tempat jenis jaringan bisa dikunci. Namanya berbeda di tiap versi. */
private fun radioScreens(): Array<Intent> =
    listOf(
            "com.android.phone" to "com.android.phone.settings.RadioInfo",
            "com.android.settings" to "com.android.settings.RadioInfo",
            "com.android.settings" to "com.android.settings.Settings\$RadioInfoActivity",
            "com.android.phone" to "com.android.phone.RadioInfo",
        )
        .map { (p, c) -> Intent(Intent.ACTION_MAIN).setComponent(ComponentName(p, c)) }
        .toTypedArray()

private fun Context.openRadioInfo(): Boolean = openFirst(*radioScreens())

@Composable
fun ForceScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val messenger = LocalMessenger.current
    val snap by graph.signal.state.collectAsStateWithLifecycle()
    val call = rememberCaller()
    val sim = snap.main
    val operator = sim?.plmn?.let(Operators::byPlmn)
    fun open(vararg i: Intent) {
        if (!context.openFirst(*i)) messenger.show("Layar ini tidak tersedia di HP Anda")
    }
    ListPage("Kunci jaringan", onBack) {
        item {
            Panel {
                Text("Pilih jenis jaringan sendiri", style = MaterialTheme.typography.titleLarge)
                Spacer(Modifier.height(4.dp))
                Text(
                    "Android tidak mengizinkan aplikasi biasa mengubahnya langsung. Tombol ini membuka layar uji radio bawaan HP, lalu Anda memilih di \"Set Preferred Network Type\".",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (sim != null) {
                    Spacer(Modifier.height(10.dp))
                    Pill("Sekarang ${sim.operator} ${sim.networkLabel}", Tone.INFO)
                }
                Spacer(Modifier.height(14.dp))
                PrimaryButton(
                    "Buka layar uji radio",
                    { if (!context.openRadioInfo()) call("*#*#4636#*#*") },
                    Modifier.fillMaxWidth(),
                    Icons.AutoMirrored.Rounded.OpenInNew,
                )
            }
        }
        item {
            Notice(
                "Bisa membuat telepon terputus",
                "Mode LTE only dan NR only butuh VoLTE aktif untuk menelepon. Kembalikan ke pilihan otomatis bila telepon gagal.",
                Icons.Rounded.Warning,
            )
        }
        item { SectionTitle("Arti tiap pilihan") }
        item {
            Panel(padding = 12.dp) {
                NetworkModes.all.forEach { m ->
                    RowItem(
                        m.label,
                        detail = m.note.ifBlank { null },
                        trailing = {
                            Pill(
                                m.radios.joinToString("/") { it.short },
                                if (m.hasVoiceFallback) Tone.SUCCESS else Tone.WARNING,
                            )
                        },
                    )
                }
            }
        }
        item { SectionTitle("Jalan pintas setelan") }
        item {
            Panel(padding = 12.dp) {
                RowItem(
                    "Jaringan seluler",
                    detail = "Pilihan 5G, 4G, dan operator",
                    icon = Icons.Rounded.NetworkCell,
                    onClick = {
                        open(
                            Intent(Settings.ACTION_NETWORK_OPERATOR_SETTINGS),
                            Intent(Settings.ACTION_DATA_ROAMING_SETTINGS),
                            Intent(Settings.ACTION_WIRELESS_SETTINGS),
                        )
                    },
                )
                RowItem(
                    "Nama titik akses (APN)",
                    icon = Icons.Rounded.Public,
                    onClick = { open(Intent(Settings.ACTION_APN_SETTINGS)) },
                )
                RowItem(
                    "Kartu SIM",
                    icon = Icons.Rounded.SimCard,
                    onClick = {
                        open(
                            Intent("android.settings.MANAGE_ALL_SIM_PROFILES_SETTINGS"),
                            Intent(Settings.ACTION_WIRELESS_SETTINGS),
                        )
                    },
                )
                RowItem(
                    "Pemakaian data",
                    icon = Icons.Rounded.DataUsage,
                    onClick = { open(Intent(Settings.ACTION_DATA_USAGE_SETTINGS)) },
                )
                RowItem(
                    "Mode pesawat",
                    detail = "Nyalakan lalu matikan untuk mencari ulang jaringan",
                    icon = Icons.Rounded.AirplanemodeActive,
                    onClick = { open(Intent(Settings.ACTION_AIRPLANE_MODE_SETTINGS)) },
                )
            }
        }
        if (operator != null) {
            item { SectionTitle("Layanan ${operator.name}") }
            item { Codes(operator.services, call) }
        }
        item { SectionTitle("Kode standar semua operator") }
        item { Codes(Operators.standard, call) }
    }
}

@Composable
private fun Codes(list: List<ServiceCode>, call: (String) -> Unit) {
    Panel(padding = 12.dp) {
        Column {
            list.forEach { c ->
                RowItem(
                    c.title,
                    detail = c.detail,
                    icon =
                        if (c.code.any(Char::isDigit) && !c.code.contains('#')) Icons.Rounded.Call
                        else Icons.Rounded.Dialpad,
                    tone = Tone.NEUTRAL,
                    chevron = false,
                    onClick = { call(c.code) },
                    trailing = { Pill(c.code) },
                )
            }
        }
    }
}
