package com.mandala.core.vpn

/** Kerangka pesan PPP (RFC 1661). */
internal object Ppp {
    const val IP = 0x0021
    const val LCP = 0xC021
    const val PAP = 0xC023
    const val CHAP = 0xC223
    const val IPCP = 0x8021

    const val CONFIGURE_REQUEST = 1
    const val CONFIGURE_ACK = 2
    const val CONFIGURE_NAK = 3
    const val CONFIGURE_REJECT = 4
    const val TERMINATE_REQUEST = 5
    const val TERMINATE_ACK = 6
    const val CODE_REJECT = 7
    const val PROTOCOL_REJECT = 8
    const val ECHO_REQUEST = 9
    const val ECHO_REPLY = 10

    const val OPT_MRU = 1
    const val OPT_AUTH = 3
    const val OPT_MAGIC = 5

    const val OPT_IP = 3
    const val OPT_DNS1 = 129
    const val OPT_DNS2 = 131

    class Frame(val code: Int, val id: Int, val body: ByteArray)

    data class Option(val type: Int, val value: ByteArray) {
        override fun equals(other: Any?) =
            other is Option && other.type == type && other.value.contentEquals(value)

        override fun hashCode() = 31 * type + value.contentHashCode()
    }

    fun read(b: ByteArray, at: Int, end: Int): Frame? {
        if (end - at < 4) return null
        val len = b.u16(at + 2)
        if (len < 4 || at + len > end) return null
        return Frame(b.u8(at), b.u8(at + 1), b.copyOfRange(at + 4, at + len))
    }

    fun frame(code: Int, id: Int, body: ByteArray = ByteArray(0)): ByteArray =
        Bytes().u8(code).u8(id).u16(4 + body.size).raw(body).done()

    fun options(body: ByteArray): List<Option> {
        val out = mutableListOf<Option>()
        var i = 0
        while (i + 2 <= body.size) {
            val len = body.u8(i + 1)
            if (len < 2 || i + len > body.size) break
            out += Option(body.u8(i), body.copyOfRange(i + 2, i + len))
            i += len
        }
        return out
    }

    fun pack(options: List<Option>): ByteArray =
        Bytes().apply { options.forEach { u8(it.type).u8(2 + it.value.size).raw(it.value) } }.done()
}
