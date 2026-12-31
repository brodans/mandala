package com.mandala.net.data

import com.mandala.core.geo.GeoPoint
import com.mandala.core.redial.Attempt
import com.mandala.core.redial.FinishReason
import com.mandala.core.redial.RedialPlan
import kotlinx.serialization.Serializable

enum class EventKind(val label: String) {
    PHONE("Telepon"),
    REDIAL("Telepon ulang"),
    NETWORK("Jaringan"),
    VPN("VPN"),
    FIREWALL("Firewall"),
    LOCATION("Lokasi"),
    SYSTEM("Aplikasi"),
}

@Serializable
data class AppEvent(
    val kind: EventKind,
    val title: String,
    val detail: String = "",
    val problem: Boolean = false,
)

@Serializable
data class BlockedCall(
    val number: String,
    val name: String = "",
    val reason: String,
    val silenced: Boolean = false,
)

@Serializable
data class RedialSession(
    val plan: RedialPlan,
    val attempts: List<Attempt>,
    val reason: FinishReason,
)

@Serializable data class SavedPlace(val name: String, val point: GeoPoint)

@Serializable
data class SavedRoute(
    val name: String,
    val stops: List<GeoPoint>,
    val path: List<GeoPoint>,
    val meters: Double,
    val mode: String,
)

/** Paket yang ditahan firewall untuk satu aplikasi pada satu tujuan. */
@Serializable
data class BlockedTraffic(
    val app: String,
    val target: String,
    val protocol: String,
    val packets: Int,
    val bytes: Long,
)

@Serializable data class WireGuardProfile(val name: String, val config: String)
