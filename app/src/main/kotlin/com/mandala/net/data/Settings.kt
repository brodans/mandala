package com.mandala.net.data

import android.content.Context
import com.mandala.core.firewall.FirewallProfile
import com.mandala.core.geo.GeoPoint
import com.mandala.core.phone.CallRules
import com.mandala.core.redial.RedialPlan
import com.mandala.core.vpn.VpnServer
import com.mandala.net.ui.theme.ThemeChoice
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.SetSerializer
import kotlinx.serialization.builtins.nullable
import kotlinx.serialization.builtins.serializer

enum class MapStyle(val label: String) {
    AUTO("Otomatis"),
    STREET("Jalan"),
    DARK("Gelap"),
    SATELLITE("Satelit"),
}

/** Semua setelan aplikasi di satu tempat. */
class Settings(context: Context) {
    private val app = PrefFile(context, "setelan")
    private val phone = PrefFile(context, "telepon")
    private val net = PrefFile(context, "jaringan")
    private val place = PrefFile(context, "lokasi")

    val theme = app.choice("tema", ThemeChoice.SYSTEM, ThemeChoice.entries)
    val onboarded = app.bool("sudah_mulai", false)
    val animatedSplash = app.bool("splash_animasi", true)
    val updateAuto = app.bool("cek_pembaruan", true)
    val updateCheckedAt = net.text("pembaruan_diperiksa", "")
    val updateAnnounced = net.text("pembaruan_diberitahukan", "")
    val meterInStatusBar = app.bool("meter_status_bar", false)

    val redialPlan = phone.json("rencana_redial", RedialPlan(""), RedialPlan.serializer())
    val redialPresets =
        phone.json("preset_redial", emptyList(), ListSerializer(RedialPlan.serializer()))
    val redialOverlay = phone.bool("redial_mengambang", true)
    val callRules = phone.json("aturan_panggilan", CallRules(), CallRules.serializer())
    val dialTones = phone.bool("nada_tombol", true)
    val dialVibrate = phone.bool("getar_tombol", true)
    val preferredSim = phone.text("sim_utama", "")
    val callTimer = phone.bool("getar_tersambung", true)

    val firewallOn = net.bool("firewall_nyala", false)
    val firewallLockdown = net.bool("firewall_kunci_total", false)
    val firewallProfiles =
        net.json(
            "firewall_profil",
            listOf(FirewallProfile("Utama")),
            ListSerializer(FirewallProfile.serializer()),
        )
    val firewallProfile = net.int("firewall_profil_aktif", 0)
    val firewallShowSystem = net.bool("firewall_aplikasi_sistem", false)

    val vpnServer = net.json("vpn_server", null, VpnServer.serializer().nullable)
    val vpnFavorites = net.json("vpn_favorit", emptySet(), SetSerializer(String.serializer()))
    val vpnKillSwitch = net.bool("vpn_kill_switch", true)
    val vpnReconnect = net.bool("vpn_sambung_ulang", true)
    val vpnLocalNetwork = net.bool("vpn_jaringan_lokal", true)
    val vpnBypass = net.json("vpn_lewati", emptySet(), SetSerializer(String.serializer()))
    val wireGuard =
        net.json("wireguard", emptyList(), ListSerializer(WireGuardProfile.serializer()))
    val wireGuardActive = net.text("wireguard_aktif", "")

    val mapStyle = place.choice("gaya_peta", MapStyle.AUTO, MapStyle.entries)
    val lastPoint =
        place.json("titik_terakhir", GeoPoint(-6.175392, 106.827153), GeoPoint.serializer())
    val places = place.json("tempat", emptyList(), ListSerializer(SavedPlace.serializer()))
    val routes = place.json("rute", emptyList(), ListSerializer(SavedRoute.serializer()))
    val travelMode = place.text("moda", "MOTOR")
    val speedKmh = place.int("kecepatan", 40)
    val routeEnd = place.text("akhir_rute", "STOP")
    val jitter = place.bool("getaran_gps", true)
    val altitude = place.int("ketinggian", 15)
    val joystickOverlay = place.bool("joystick_mengambang", true)
    val joystickAlpha = place.int("joystick_transparan", 90)
    val joystickSize = place.int("joystick_ukuran", 150)

    val currentProfile: FirewallProfile
        get() = firewallProfiles.value.let { it.getOrNull(firewallProfile.value) ?: it.first() }

    fun changeProfile(change: (FirewallProfile) -> FirewallProfile) {
        val at = firewallProfile.value.coerceIn(firewallProfiles.value.indices)
        firewallProfiles.update { list ->
            list.mapIndexed { i, p -> if (i == at) change(p) else p }
        }
    }
}
