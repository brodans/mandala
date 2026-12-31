package com.mandala.core.vpn

/** MD4 (RFC 1320). Hanya dipakai MS-CHAPv2, sebab Java tidak menyediakannya. */
internal object Md4 {
    fun hash(input: ByteArray): ByteArray {
        val length = input.size
        val padded = ByteArray((length + 8) / 64 * 64 + 64)
        input.copyInto(padded)
        padded[length] = 0x80.toByte()
        val bits = length.toLong() * 8
        for (i in 0 until 8) padded[padded.size - 8 + i] = (bits ushr (8 * i)).toByte()

        var a = 0x67452301
        var b = 0xEFCDAB89.toInt()
        var c = 0x98BADCFE.toInt()
        var d = 0x10325476
        val x = IntArray(16)

        for (block in padded.indices step 64) {
            for (i in 0 until 16) {
                val p = block + i * 4
                x[i] =
                    (padded[p].toInt() and 0xFF) or
                        (padded[p + 1].toInt() and 0xFF shl 8) or
                        (padded[p + 2].toInt() and 0xFF shl 16) or
                        (padded[p + 3].toInt() and 0xFF shl 24)
            }
            val aa = a
            val bb = b
            val cc = c
            val dd = d

            for (i in 0 until 16) {
                val f = (b and c) or (b.inv() and d)
                val t = (a + f + x[i]).rotateLeft(S1[i % 4])
                a = d
                d = c
                c = b
                b = t
            }
            for (i in 0 until 16) {
                val g = (b and c) or (b and d) or (c and d)
                val t = (a + g + x[ORDER2[i]] + 0x5A827999).rotateLeft(S2[i % 4])
                a = d
                d = c
                c = b
                b = t
            }
            for (i in 0 until 16) {
                val h = b xor c xor d
                val t = (a + h + x[ORDER3[i]] + 0x6ED9EBA1).rotateLeft(S3[i % 4])
                a = d
                d = c
                c = b
                b = t
            }
            a += aa
            b += bb
            c += cc
            d += dd
        }
        return ByteArray(16) { i ->
            val word =
                when (i / 4) {
                    0 -> a
                    1 -> b
                    2 -> c
                    else -> d
                }
            (word ushr (8 * (i % 4))).toByte()
        }
    }

    private val S1 = intArrayOf(3, 7, 11, 19)
    private val S2 = intArrayOf(3, 5, 9, 13)
    private val S3 = intArrayOf(3, 9, 11, 15)
    private val ORDER2 = intArrayOf(0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15)
    private val ORDER3 = intArrayOf(0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15)
}
