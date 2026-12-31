package com.mandala.core.speed

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Protokol NDT7 Measurement Lab, mesin tes kecepatan di Google Penelusuran. */
object Ndt7 {
    const val LOCATE = "https://locate.measurementlab.net/v2/nearest/ndt/ndt7"
    const val SUBPROTOCOL = "net.measurementlab.ndt.v7"

    /** Lama tiap arah menurut spesifikasi. */
    const val DURATION_MS = 10_000L

    private const val DOWNLOAD = "wss:///ndt/v7/download"
    private const val UPLOAD = "wss:///ndt/v7/upload"

    val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
    }

    @Serializable private data class Located(val results: List<Machine> = emptyList())

    @Serializable
    private data class Machine(
        val machine: String,
        val hostname: String? = null,
        val location: Site? = null,
        val urls: Map<String, String> = emptyMap(),
    )

    @Serializable private data class Site(val city: String = "", val country: String = "")

    fun servers(body: String): List<SpeedServer> =
        json.decodeFromString<Located>(body).results.mapNotNull { m ->
            val down = m.urls[DOWNLOAD] ?: return@mapNotNull null
            val up = m.urls[UPLOAD] ?: return@mapNotNull null
            SpeedServer(
                host = m.hostname ?: m.machine,
                city = m.location?.city.orEmpty(),
                country = m.location?.country.orEmpty(),
                provider = provider(m.hostname ?: m.machine),
                downloadUrl = down,
                uploadUrl = up,
            )
        }

    /** ndt-mlg45701-ca3ac80e.globalxtreme.autojoin… menjadi "globalxtreme". */
    fun provider(host: String): String {
        val parts = host.split('.')
        val at = parts.indexOf("autojoin")
        return if (at > 0) parts[at - 1] else "M-Lab"
    }

    @Serializable
    data class Measurement(
        @SerialName("AppInfo") val app: AppInfo? = null,
        @SerialName("TCPInfo") val tcp: TcpInfo? = null,
        @SerialName("ConnectionInfo") val connection: ConnectionInfo? = null,
    )

    @Serializable
    data class AppInfo(
        @SerialName("ElapsedTime") val elapsedMicros: Long = 0,
        @SerialName("NumBytes") val bytes: Long = 0,
    )

    @Serializable
    data class ConnectionInfo(
        @SerialName("Client") val client: String = "",
        @SerialName("Server") val server: String = "",
    )

    @Serializable
    data class TcpInfo(
        @SerialName("MinRTT") val minRttMicros: Long = 0,
        @SerialName("RTT") val rttMicros: Long = 0,
        @SerialName("RTTVar") val rttVarMicros: Long = 0,
        @SerialName("BytesSent") val bytesSent: Long = 0,
        @SerialName("BytesRetrans") val bytesRetransmitted: Long = 0,
        @SerialName("BytesReceived") val bytesReceived: Long = 0,
        @SerialName("ElapsedTime") val elapsedMicros: Long = 0,
    ) {
        /** Bagian data yang harus dikirim ulang, pendekatan untuk paket hilang. */
        val lossPercent: Double?
            get() = if (bytesSent > 0) bytesRetransmitted * 100.0 / bytesSent else null
    }

    fun measurement(text: String): Measurement? = runCatching {
        json.decodeFromString<Measurement>(text)
    }
        .getOrNull()

    /** Ukuran pesan unggah berikutnya: digandakan selama tidak melebihi 1/16 dari yang terkirim. */
    fun nextMessageSize(current: Int, sent: Long): Int {
        val max = 1 shl 20
        return if (current < max && sent >= current * 16L) minOf(current * 2, max) else current
    }
}

data class SpeedServer(
    val host: String,
    val city: String,
    val country: String,
    val provider: String,
    val downloadUrl: String,
    val uploadUrl: String,
    val pingMs: Double? = null,
) {
    val place: String
        get() = listOf(city, country).filter { it.isNotBlank() }.joinToString(", ").ifBlank { host }
}
