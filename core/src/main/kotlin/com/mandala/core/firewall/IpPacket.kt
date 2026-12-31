package com.mandala.core.firewall

import com.mandala.core.wifi.Subnet

data class PacketInfo(
    val version: Int,
    val protocol: Int,
    val source: String,
    val destination: String,
    val sourcePort: Int,
    val destinationPort: Int,
    val size: Int,
    val dnsQuery: String? = null,
) {
    val protocolName: String
        get() =
            when (protocol) {
                TCP -> "TCP"
                UDP -> "UDP"
                1,
                58 -> "ICMP"
                else -> "IP $protocol"
            }

    companion object {
        const val TCP = 6
        const val UDP = 17
    }
}

/** Membaca kepala paket yang ditangkap firewall. Mengembalikan null untuk paket rusak. */
object IpPacket {
    fun read(b: ByteArray, length: Int): PacketInfo? {
        if (length < 20) return null
        return when (u8(b, 0) shr 4) {
            4 -> v4(b, length)
            6 -> v6(b, length)
            else -> null
        }
    }

    private fun v4(b: ByteArray, length: Int): PacketInfo? {
        val header = (u8(b, 0) and 0x0F) * 4
        if (header < 20 || length < header) return null
        val proto = u8(b, 9)
        val src = Subnet.toText(i32(b, 12))
        val dst = Subnet.toText(i32(b, 16))
        return transport(b, length, 4, proto, header, src, dst)
    }

    private fun v6(b: ByteArray, length: Int): PacketInfo? {
        if (length < 40) return null
        return transport(b, length, 6, u8(b, 6), 40, v6Text(b, 8), v6Text(b, 24))
    }

    private fun transport(
        b: ByteArray,
        length: Int,
        version: Int,
        proto: Int,
        at: Int,
        src: String,
        dst: String,
    ): PacketInfo {
        val ports = (proto == PacketInfo.TCP || proto == PacketInfo.UDP) && length >= at + 4
        val sp = if (ports) u16(b, at) else 0
        val dp = if (ports) u16(b, at + 2) else 0
        val dns = if (proto == PacketInfo.UDP && dp == 53) dnsName(b, at + 8, length) else null
        return PacketInfo(version, proto, src, dst, sp, dp, length, dns)
    }

    /** Nama pada pertanyaan DNS pertama. */
    private fun dnsName(b: ByteArray, start: Int, length: Int): String? {
        var i = start + 12
        val out = StringBuilder()
        while (i < length) {
            val n = u8(b, i)
            if (n == 0) return out.toString().ifEmpty { null }
            if (n > 63 || i + 1 + n > length || out.length > 253) return null
            if (out.isNotEmpty()) out.append('.')
            for (k in 1..n) {
                val c = u8(b, i + k)
                if (c !in 33..126) return null
                out.append(c.toChar())
            }
            i += n + 1
        }
        return null
    }

    private fun v6Text(b: ByteArray, at: Int): String {
        val groups = IntArray(8) { u16(b, at + it * 2) }
        // Deret nol terpanjang diringkas menjadi "::" (RFC 5952).
        var best = -1
        var bestLen = 1
        var i = 0
        while (i < 8) {
            var j = i
            while (j < 8 && groups[j] == 0) j++
            if (j - i > bestLen) {
                best = i
                bestLen = j - i
            }
            i = maxOf(j, i + 1)
        }
        if (best < 0) return groups.joinToString(":") { it.toString(16) }
        val head = groups.take(best).joinToString(":") { it.toString(16) }
        val tail = groups.drop(best + bestLen).joinToString(":") { it.toString(16) }
        return "$head::$tail"
    }

    private fun u8(b: ByteArray, i: Int) = b[i].toInt() and 0xFF

    private fun u16(b: ByteArray, i: Int) = (u8(b, i) shl 8) or u8(b, i + 1)

    private fun i32(b: ByteArray, i: Int) = (u16(b, i) shl 16) or u16(b, i + 2)
}
