package com.mandala.core.vpn

import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.spec.SecretKeySpec

/** MS-CHAPv2 (RFC 2759) dan penurunan kunci MPPE (RFC 3079). */
internal object MsChap {
    fun ntHash(password: String): ByteArray = Md4.hash(password.toByteArray(Charsets.UTF_16LE))

    fun challengeHash(peer: ByteArray, authenticator: ByteArray, user: String): ByteArray =
        // Nama domain di depan garis miring tidak ikut dihitung.
        sha1(peer, authenticator, user.substringAfterLast('\\').toByteArray(Charsets.US_ASCII))
            .copyOf(8)

    fun ntResponse(
        authenticator: ByteArray,
        peer: ByteArray,
        user: String,
        password: String,
    ): ByteArray {
        val challenge = challengeHash(peer, authenticator, user)
        val key = ntHash(password).copyOf(21)
        return des(challenge, key, 0) + des(challenge, key, 7) + des(challenge, key, 14)
    }

    /** Bukti bahwa server juga tahu sandi, berbentuk "S=" diikuti 40 digit heksadesimal. */
    fun authenticatorResponse(
        password: String,
        ntResponse: ByteArray,
        peer: ByteArray,
        authenticator: ByteArray,
        user: String,
    ): String {
        val hashHash = Md4.hash(ntHash(password))
        val digest = sha1(hashHash, ntResponse, MAGIC_SERVER)
        val out = sha1(digest, challengeHash(peer, authenticator, user), MAGIC_PAD)
        return "S=" + out.joinToString("") { "%02X".format(it) }
    }

    fun masterKey(password: String, ntResponse: ByteArray): ByteArray =
        sha1(Md4.hash(ntHash(password)), ntResponse, MAGIC1).copyOf(16)

    fun clientSendKey(master: ByteArray): ByteArray = startKey(master, MAGIC2)

    fun clientReceiveKey(master: ByteArray): ByteArray = startKey(master, MAGIC3)

    private fun startKey(master: ByteArray, magic: ByteArray) =
        sha1(master, ByteArray(40), magic, ByteArray(40) { 0xF2.toByte() }).copyOf(16)

    private fun sha1(vararg parts: ByteArray): ByteArray =
        MessageDigest.getInstance("SHA-1").run {
            parts.forEach(::update)
            digest()
        }

    /** Kunci 7 byte dibentangkan ke 8 byte dengan bit paritas kosong. */
    private fun des(clear: ByteArray, key: ByteArray, at: Int): ByteArray {
        var bits = 0L
        for (i in 0 until 7) bits = (bits shl 8) or (key[at + i].toLong() and 0xFF)
        val spread =
            ByteArray(8) { i -> ((bits ushr (49 - 7 * i)).toInt() and 0x7F shl 1).toByte() }
        return Cipher.getInstance("DES/ECB/NoPadding").run {
            init(Cipher.ENCRYPT_MODE, SecretKeySpec(spread, "DES"))
            doFinal(clear)
        }
    }

    private fun ascii(s: String) = s.toByteArray(Charsets.US_ASCII)

    private val MAGIC_SERVER = ascii("Magic server to client signing constant")
    private val MAGIC_PAD = ascii("Pad to make it do more than one iteration")
    private val MAGIC1 = ascii("This is the MPPE Master Key")
    private val MAGIC2 =
        ascii(
            "On the client side, this is the send key; on the server side, it is the receive key."
        )
    private val MAGIC3 =
        ascii(
            "On the client side, this is the receive key; on the server side, it is the send key."
        )
}
