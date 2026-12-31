package com.mandala.core.vpn

import java.io.ByteArrayOutputStream
import java.security.MessageDigest
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

internal fun ByteArray.u8(i: Int): Int = this[i].toInt() and 0xFF

internal fun ByteArray.u16(i: Int): Int = (u8(i) shl 8) or u8(i + 1)

internal class Bytes {
    private val out = ByteArrayOutputStream()

    fun u8(v: Int) = apply { out.write(v) }

    fun u16(v: Int) = apply {
        out.write(v ushr 8)
        out.write(v)
    }

    fun raw(b: ByteArray) = apply { out.write(b, 0, b.size) }

    fun done(): ByteArray = out.toByteArray()
}

/** Pesan kendali SSTP menurut [MS-SSTP] bagian 2.2. */
internal object SstpCodec {
    const val VERSION = 0x10
    const val HEADER = 4

    const val CONNECT_REQUEST = 1
    const val CONNECT_ACK = 2
    const val CONNECT_NAK = 3
    const val CONNECTED = 4
    const val ABORT = 5
    const val DISCONNECT = 6
    const val DISCONNECT_ACK = 7
    const val ECHO_REQUEST = 8
    const val ECHO_RESPONSE = 9

    const val ATTR_PROTOCOL = 1
    const val ATTR_STATUS = 2
    const val ATTR_BINDING = 3
    const val ATTR_BINDING_REQUEST = 4

    const val HASH_SHA1 = 1
    const val HASH_SHA256 = 2

    class Control(val type: Int, val attributes: Map<Int, ByteArray>)

    fun control(type: Int, attributes: List<Pair<Int, ByteArray>> = emptyList()): ByteArray {
        val size = HEADER + 4 + attributes.sumOf { 4 + it.second.size }
        return Bytes()
            .u8(VERSION)
            .u8(1)
            .u16(size)
            .u16(type)
            .u16(attributes.size)
            .apply { attributes.forEach { (id, v) -> u8(0).u8(id).u16(4 + v.size).raw(v) } }
            .done()
    }

    fun readControl(b: ByteArray, length: Int): Control? {
        if (length < 8) return null
        val attributes = mutableMapOf<Int, ByteArray>()
        var i = 8
        repeat(b.u16(6)) {
            if (i + 4 > length) return@repeat
            val len = b.u16(i + 2) and 0x0FFF
            if (len < 4 || i + len > length) return@repeat
            attributes[b.u8(i + 1)] = b.copyOfRange(i + 4, i + len)
            i += len
        }
        return Control(b.u16(4), attributes)
    }

    fun connectRequest(): ByteArray =
        control(CONNECT_REQUEST, listOf(ATTR_PROTOCOL to byteArrayOf(0, 1)))

    /**
     * Pesan Call Connected mengikat sesi PPP dengan sertifikat TLS (bagian 3.2.5.2).
     *
     * @param keys kunci kirim lalu kunci terima MPPE, atau 32 byte nol untuk PAP
     */
    fun connected(bindingRequest: ByteArray, certificate: ByteArray, keys: ByteArray): ByteArray {
        val sha256 = bindingRequest.u8(3) and HASH_SHA256 != 0
        val hash = if (sha256) HASH_SHA256 else HASH_SHA1
        val nonce = bindingRequest.copyOfRange(4, 36)
        val digest =
            MessageDigest.getInstance(if (sha256) "SHA-256" else "SHA-1").digest(certificate)

        fun message(mac: ByteArray): ByteArray =
            control(
                CONNECTED,
                listOf(
                    ATTR_BINDING to
                        Bytes()
                            .u8(0)
                            .u8(0)
                            .u8(0)
                            .u8(hash)
                            .raw(nonce)
                            .raw(digest.copyOf(32))
                            .raw(mac)
                            .done()
                ),
            )

        val algorithm = if (sha256) "HmacSHA256" else "HmacSHA1"
        val size = if (sha256) 32 else 20
        val seed = "SSTP inner method derived CMK".toByteArray(Charsets.US_ASCII)
        val key = hmac(algorithm, keys, seed + byteArrayOf(size.toByte(), 0, 1))
        return message(hmac(algorithm, key, message(ByteArray(32))).copyOf(32))
    }

    private fun hmac(algorithm: String, key: ByteArray, data: ByteArray): ByteArray =
        Mac.getInstance(algorithm).run {
            init(SecretKeySpec(key, algorithm))
            doFinal(data)
        }

    /** Membungkus muatan PPP; kepala alamat FF 03 selalu disertakan. */
    fun data(
        protocol: Int,
        payload: ByteArray,
        offset: Int = 0,
        length: Int = payload.size,
    ): ByteArray {
        val size = HEADER + 4 + length
        val b = ByteArray(size)
        b[0] = VERSION.toByte()
        b[2] = (size ushr 8).toByte()
        b[3] = size.toByte()
        b[4] = 0xFF.toByte()
        b[5] = 0x03
        b[6] = (protocol ushr 8).toByte()
        b[7] = protocol.toByte()
        payload.copyInto(b, 8, offset, offset + length)
        return b
    }

    fun length(header: ByteArray): Int = header.u16(2) and 0x0FFF

    fun isControl(header: ByteArray): Boolean = header.u8(1) and 1 != 0
}
