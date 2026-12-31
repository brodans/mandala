package com.mandala.core.wifi

/** Hitungan jaringan IPv4 untuk pemindai perangkat. */
class Subnet(address: String, val prefix: Int) {
    private val ip = toInt(address)
    private val mask = if (prefix == 0) 0 else -1 shl (32 - prefix)
    private val base = ip and mask

    val network: String
        get() = toText(base)

    val broadcast: String
        get() = toText(base or mask.inv())

    val maskText: String
        get() = toText(mask)

    val hostCount: Int
        get() = if (prefix >= 31) 0 else (1 shl (32 - prefix).coerceAtMost(30)) - 2

    /** Jaringan besar dibatasi ke /24 tempat perangkat ini berada agar pindai selesai cepat. */
    fun hosts(limitPrefix: Int = 24): List<String> {
        val p = maxOf(prefix, limitPrefix)
        if (p >= 31) return emptyList()
        val m = -1 shl (32 - p)
        val start = ip and m
        val count = (1 shl (32 - p)) - 2
        return (1..count).map { toText(start + it) }
    }

    operator fun contains(address: String): Boolean = runCatching {
        toInt(address) and mask == base
    }
        .getOrDefault(false)

    companion object {
        fun toInt(text: String): Int {
            val parts = text.split('.')
            require(parts.size == 4) { "Alamat IPv4 tidak sah: $text" }
            return parts.fold(0) { acc, s ->
                val n = s.toIntOrNull()
                require(n != null && n in 0..255) { "Alamat IPv4 tidak sah: $text" }
                (acc shl 8) or n
            }
        }

        fun toText(v: Int): String =
            "${v ushr 24 and 0xFF}.${v ushr 16 and 0xFF}.${v ushr 8 and 0xFF}.${v and 0xFF}"
    }
}

/** Layanan yang dikenal dari porta terbuka, untuk menebak jenis perangkat. */
object Ports {
    val names =
        linkedMapOf(
            80 to "Web",
            443 to "Web aman",
            22 to "SSH",
            23 to "Telnet",
            53 to "DNS",
            139 to "Berbagi berkas",
            445 to "Berbagi berkas",
            554 to "Kamera RTSP",
            631 to "Pencetak",
            8008 to "Chromecast",
            8080 to "Web",
            9100 to "Pencetak",
            62078 to "iPhone atau iPad",
        )

    fun guess(open: Set<Int>, vendor: String?, gateway: Boolean): String {
        val v = vendor.orEmpty().lowercase()
        return when {
            gateway -> "Router"
            554 in open || listOf("hikvision", "dahua", "ezviz").any { it in v } -> "Kamera"
            631 in open || 9100 in open || listOf("epson", "canon", "brother").any { it in v } ->
                "Pencetak"
            8008 in open -> "TV atau Chromecast"
            62078 in open || "apple" in v -> "Perangkat Apple"
            445 in open || 139 in open -> "Komputer"
            listOf("espressif", "tuya").any { it in v } -> "Perangkat pintar"
            listOf("samsung", "xiaomi", "oppo", "vivo", "realme", "infinix").any { it in v } ->
                "Ponsel"
            22 in open -> "Peladen"
            else -> "Perangkat"
        }
    }
}
