package com.mandala.net.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.CellTower
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Memory
import androidx.compose.material.icons.rounded.NetworkCheck
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.VpnLock
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.ui.graphics.vector.ImageVector
import com.mandala.net.ui.components.Tone

enum class Screen(
    val title: String,
    val detail: String,
    val icon: ImageVector,
    val tone: Tone = Tone.INFO,
) {
    HOME("Beranda", "", Icons.Rounded.Home),
    PHONE("Telepon", "Papan angka, riwayat, dan kontak", Icons.Rounded.Phone, Tone.SUCCESS),
    VPN("VPN", "Pilih server lalu sambungkan", Icons.Rounded.VpnLock),
    LOCATION("Lokasi", "Joystick dan rute di peta", Icons.Rounded.Place, Tone.ERROR),
    MORE("Lainnya", "", Icons.Rounded.Apps),
    REDIAL("Telepon ulang", "Menelepon sampai diangkat", Icons.Rounded.Repeat, Tone.SUCCESS),
    GUARD(
        "Blokir panggilan",
        "Saring nomor yang tidak diinginkan",
        Icons.Rounded.Block,
        Tone.ERROR,
    ),
    SPEED("Tes kecepatan", "Unduh, unggah, dan ping", Icons.Rounded.Speed),
    SIGNAL("Sinyal seluler", "Kekuatan, band, dan menara", Icons.Rounded.CellTower, Tone.WARNING),
    WIFI("Wi-Fi", "Penganalisis dan perangkat terhubung", Icons.Rounded.Wifi),
    FIREWALL("Firewall", "Atur internet tiap aplikasi", Icons.Rounded.Security, Tone.WARNING),
    FORCE("Kunci jaringan", "Paksa 4G atau 5G", Icons.Rounded.NetworkCheck, Tone.WARNING),
    DEVICE("Perangkat", "Prosesor, baterai, dan sensor", Icons.Rounded.Memory, Tone.NEUTRAL),
    LOGS("Catatan", "Semua kejadian penting", Icons.AutoMirrored.Rounded.ReceiptLong, Tone.NEUTRAL),
    SETTINGS("Pengaturan", "Tampilan, izin, dan data", Icons.Rounded.Settings, Tone.NEUTRAL);

    companion object {
        val tabs = listOf(HOME, PHONE, VPN, LOCATION, MORE)
        val groups =
            listOf(
                "Telepon" to listOf(PHONE, REDIAL, GUARD),
                "Jaringan" to listOf(SPEED, WIFI, SIGNAL, FORCE),
                "Perlindungan" to listOf(VPN, FIREWALL),
                "Alat" to listOf(LOCATION, DEVICE, LOGS, SETTINGS),
            )
    }
}
