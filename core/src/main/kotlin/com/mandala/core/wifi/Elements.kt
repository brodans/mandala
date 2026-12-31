package com.mandala.core.wifi

/** Pembaca information element pada beacon (IEEE 802.11 pasal 9.4.2). */
object Elements {
    data class Info(
        val stations: Int? = null,
        val utilization: Int? = null,
        val country: String? = null,
        val name: String? = null,
    )

    const val BSS_LOAD = 11
    const val COUNTRY = 7
    const val VENDOR = 221

    fun read(elements: List<Pair<Int, ByteArray>>): Info {
        var info = Info()
        elements.forEach { (id, b) ->
            info =
                when {
                    id == BSS_LOAD && b.size >= 3 ->
                        info.copy(stations = u8(b, 0) or (u8(b, 1) shl 8), utilization = u8(b, 2))
                    id == COUNTRY && b.size >= 2 && b[0] in 65..90 && b[1] in 65..90 ->
                        info.copy(country = String(b, 0, 2, Charsets.US_ASCII))
                    id == VENDOR && info.name == null -> info.copy(name = wpsName(b))
                    else -> info
                }
        }
        return info
    }

    /** Nama model router dari elemen WPS (OUI 00:50:F2 tipe 4). */
    private fun wpsName(b: ByteArray): String? {
        if (b.size < 8 || u8(b, 0) != 0x00 || u8(b, 1) != 0x50 || u8(b, 2) != 0xF2 || u8(b, 3) != 4)
            return null
        var i = 4
        val parts = mutableMapOf<Int, String>()
        while (i + 4 <= b.size) {
            val type = (u8(b, i) shl 8) or u8(b, i + 1)
            val len = (u8(b, i + 2) shl 8) or u8(b, i + 3)
            if (i + 4 + len > b.size) break
            if (type == 0x1021 || type == 0x1023 || type == 0x1011)
                parts[type] = String(b, i + 4, len, Charsets.UTF_8).trim { it <= ' ' }
            i += 4 + len
        }
        return listOfNotNull(parts[0x1021], parts[0x1023] ?: parts[0x1011])
            .filter { it.isNotBlank() }
            .distinct()
            .joinToString(" ")
            .ifBlank { null }
    }

    private fun u8(b: ByteArray, i: Int) = b[i].toInt() and 0xFF
}
