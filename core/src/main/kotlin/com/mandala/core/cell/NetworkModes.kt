package com.mandala.core.cell

/** Nilai preferred_network_mode dari com.android.internal.telephony.RILConstants. */
data class NetworkMode(
    val id: Int,
    val label: String,
    val radios: Set<Radio>,
    val note: String = "",
) {
    val hasVoiceFallback: Boolean
        get() = Radio.GSM in radios || Radio.WCDMA in radios
}

object NetworkModes {
    private val g2 = Radio.GSM
    private val g3 = Radio.WCDMA
    private val g4 = Radio.LTE
    private val g5 = Radio.NR

    val all: List<NetworkMode> =
        listOf(
            NetworkMode(
                33,
                "NR/LTE/TDSCDMA/CDMA/GSM/WCDMA",
                setOf(g5, g4, g3, g2),
                "Otomatis lengkap",
            ),
            NetworkMode(
                26,
                "NR/LTE/GSM/WCDMA",
                setOf(g5, g4, g3, g2),
                "Otomatis untuk HP 5G di Indonesia",
            ),
            NetworkMode(24, "NR/LTE", setOf(g5, g4), "Tanpa 2G dan 3G"),
            NetworkMode(
                23,
                "NR only",
                setOf(g5),
                "Hanya 5G SA. Bisa kehilangan sinyal di jaringan NSA",
            ),
            NetworkMode(28, "NR/LTE/WCDMA", setOf(g5, g4, g3), "Tanpa 2G"),
            NetworkMode(9, "LTE/GSM/WCDMA", setOf(g4, g3, g2), "Otomatis untuk HP 4G"),
            NetworkMode(12, "LTE/WCDMA", setOf(g4, g3), "Tanpa 2G"),
            NetworkMode(
                11,
                "LTE only",
                setOf(g4),
                "Paling stabil untuk internet. Telepon butuh VoLTE",
            ),
            NetworkMode(0, "WCDMA preferred", setOf(g3, g2), "Utamakan 3G"),
            NetworkMode(2, "WCDMA only", setOf(g3)),
            NetworkMode(1, "GSM only", setOf(g2), "Hanya telepon dan SMS"),
        )

    fun byId(id: Int): NetworkMode? = all.firstOrNull { it.id == id }
}
