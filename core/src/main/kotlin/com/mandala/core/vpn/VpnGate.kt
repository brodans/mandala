package com.mandala.core.vpn

import com.mandala.core.text.Csv
import java.util.Base64
import java.util.Locale
import kotlinx.serialization.Serializable

@Serializable
data class VpnServer(
    val host: String,
    val ip: String,
    val port: Int,
    val country: String,
    val countryCode: String,
    val operator: String = "",
    val speedMbps: Double = 0.0,
    val pingMs: Int = 0,
    val sessions: Int = 0,
    val score: Long = 0,
    val uptimeHours: Long = 0,
    val logs: String = "",
) {
    val id: String
        get() = "$ip:$port"

    val flag: String
        get() = Countries.flag(countryCode)

    val countryName: String
        get() = Countries.name(countryCode, country)

    val endpoint: SstpEndpoint
        get() = SstpEndpoint(ip, port, if (host.contains('.')) host else "$host.opengw.net")
}

object Countries {
    private val indonesia = Locale.forLanguageTag("id-ID")

    fun flag(code: String): String =
        if (code.length != 2 || !code.all { it in 'A'..'Z' }) "🌐"
        else code.map { String(Character.toChars(0x1F1E6 + (it - 'A'))) }.joinToString("")

    fun name(code: String, fallback: String): String =
        Locale.Builder()
            .runCatching { setRegion(code).build().getDisplayCountry(indonesia) }
            .getOrNull()
            ?.takeIf { it.isNotBlank() && it != code } ?: fallback
}

/** Daftar server relawan dari Universitas Tsukuba (vpngate.net). */
object VpnGate {
    val sources =
        listOf("https://www.vpngate.net/api/iphone/", "http://www.vpngate.net/api/iphone/")

    fun parse(csv: String): List<VpnServer> {
        val lines = csv.lineSequence().filter { it.isNotBlank() && !it.startsWith("*") }
        val header = lines.firstOrNull()?.removePrefix("#")?.split(',') ?: return emptyList()
        val at = header.withIndex().associate { it.value.trim() to it.index }
        fun List<String>.of(name: String) = at[name]?.let(::getOrNull).orEmpty().trim()
        return lines
            .drop(1)
            .mapNotNull { line ->
                val row = Csv.parse(line)
                val port = tcpPort(row.of("OpenVPN_ConfigData_Base64")) ?: return@mapNotNull null
                val ip = row.of("IP")
                if (ip.isEmpty()) return@mapNotNull null
                VpnServer(
                    host = row.of("HostName"),
                    ip = ip,
                    port = port,
                    country = row.of("CountryLong"),
                    countryCode = row.of("CountryShort").uppercase(),
                    operator = row.of("Operator"),
                    speedMbps = (row.of("Speed").toLongOrNull() ?: 0) / 1e6,
                    pingMs = row.of("Ping").toIntOrNull() ?: 0,
                    sessions = row.of("NumVpnSessions").toIntOrNull() ?: 0,
                    score = row.of("Score").toLongOrNull() ?: 0,
                    uptimeHours = (row.of("Uptime").toLongOrNull() ?: 0) / 3_600_000,
                    logs = row.of("LogType"),
                )
            }
            .distinctBy { it.id }
            .toList()
    }

    /** Server SoftEther melayani SSTP pada porta TCP yang sama dengan OpenVPN. */
    private fun tcpPort(base64: String): Int? {
        val config =
            runCatching { String(Base64.getMimeDecoder().decode(base64), Charsets.UTF_8) }
                .getOrNull() ?: return null
        val lines = config.lineSequence().map { it.trim() }
        if (lines.none { it == "proto tcp" }) return null
        return lines
            .firstOrNull { it.startsWith("remote ") }
            ?.split(' ')
            ?.getOrNull(2)
            ?.toIntOrNull()
    }

    /** Urutan coba: skor resmi, dengan bonus untuk negara yang dekat dari Indonesia. */
    fun rank(servers: List<VpnServer>): List<VpnServer> {
        val near =
            mapOf(
                "ID" to 3.0,
                "SG" to 2.5,
                "MY" to 2.3,
                "TH" to 2.0,
                "VN" to 1.8,
                "JP" to 1.3,
                "KR" to 1.2,
            )
        return servers.sortedByDescending { it.score * (near[it.countryCode] ?: 1.0) }
    }
}
