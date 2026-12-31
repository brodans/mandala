package com.mandala.core.phone

/** Pengolahan nomor telepon dengan kebiasaan Indonesia sebagai bawaan. */
object Numbers {
    /** Menyisakan karakter yang dimengerti jaringan. */
    fun clean(raw: String): String {
        val out = StringBuilder()
        raw.trim().forEachIndexed { i, c ->
            when {
                c.isDigit() -> out.append(Character.digit(c, 10))
                c == '+' && (i == 0 || out.isEmpty()) -> out.append(c)
                c == '*' || c == '#' || c == ',' || c == ';' -> out.append(c)
            }
        }
        return out.toString()
    }

    fun isCode(raw: String): Boolean = clean(raw).let { it.startsWith("*") || it.startsWith("#") }

    /** Bentuk 62812… tanpa tanda, untuk membandingkan. */
    fun canonical(raw: String): String {
        val c = clean(raw).substringBefore(',').substringBefore(';')
        return when {
            c.startsWith("+") -> c.drop(1)
            c.startsWith("00") -> c.drop(2)
            c.startsWith("0") -> "62" + c.drop(1)
            c.startsWith("8") && c.length in 9..13 -> "62$c"
            else -> c
        }
    }

    fun same(a: String, b: String): Boolean {
        val x = canonical(a)
        val y = canonical(b)
        if (x.isEmpty() || y.isEmpty()) return false
        // Nomor pendek seperti 112 harus persis sama.
        if (x.length < 7 || y.length < 7) return x == y
        return x == y || x.takeLast(9) == y.takeLast(9)
    }

    /** 081234567890 menjadi 0812-3456-7890. */
    fun pretty(raw: String): String {
        val c = clean(raw)
        if (isCode(c) || c.any { it == ',' || it == ';' }) return c
        val (prefix, rest) =
            when {
                c.startsWith("+62") -> "+62 " to c.drop(3)
                c.startsWith("+") -> return c
                else -> "" to c
            }
        // Kode kota besar seperti 021 hanya dua angka, sedangkan nomor seluler dan kota lain tiga.
        val national = if (prefix.isEmpty()) rest.drop(1) else rest
        val area = if (areas.keys.any { it.length == 2 && national.startsWith(it) }) 2 else 3
        val head = if (prefix.isEmpty()) area + 1 else area
        if (rest.length <= head + 2 || !(rest.startsWith("0") || prefix.isNotEmpty()))
            return prefix + rest
        val tail = rest.drop(head)
        val groups =
            if (tail.length <= 4) listOf(tail)
            else tail.chunked(4).let { if (it.last().length == 1) mergeTail(it) else it }
        return prefix + rest.take(head) + "-" + groups.joinToString("-")
    }

    private fun mergeTail(parts: List<String>): List<String> =
        parts.dropLast(2) + (parts[parts.size - 2] + parts.last())

    private val operators =
        mapOf(
            "Telkomsel" to listOf("811", "812", "813", "821", "822", "823", "851", "852", "853"),
            "Indosat" to listOf("814", "815", "816", "855", "856", "857", "858"),
            "XL" to listOf("817", "818", "819", "859", "877", "878", "879"),
            "Axis" to listOf("831", "832", "833", "838"),
            "Tri" to listOf("895", "896", "897", "898", "899"),
            "Smartfren" to listOf("881", "882", "883", "884", "885", "886", "887", "888", "889"),
        )

    private val areas =
        mapOf(
            "21" to "Jakarta",
            "22" to "Bandung",
            "24" to "Semarang",
            "31" to "Surabaya",
            "61" to "Medan",
            "251" to "Bogor",
            "254" to "Serang",
            "271" to "Surakarta",
            "274" to "Yogyakarta",
            "341" to "Malang",
            "342" to "Blitar",
            "343" to "Pasuruan",
            "351" to "Madiun",
            "354" to "Kediri",
            "355" to "Tulungagung",
            "356" to "Tuban",
            "358" to "Nganjuk",
            "361" to "Denpasar",
            "370" to "Mataram",
            "411" to "Makassar",
            "431" to "Manado",
            "511" to "Banjarmasin",
            "541" to "Samarinda",
            "542" to "Balikpapan",
            "561" to "Pontianak",
            "711" to "Palembang",
            "721" to "Bandar Lampung",
            "751" to "Padang",
            "761" to "Pekanbaru",
            "778" to "Batam",
        )

    /** Operator atau kota asal nomor Indonesia; null bila tidak dikenal. */
    fun origin(raw: String): String? {
        val c = canonical(raw)
        if (!c.startsWith("62") || c.length < 9) return null
        val local = c.drop(2)
        operators.forEach { (name, heads) -> if (heads.any(local::startsWith)) return name }
        return areas[local.take(3)] ?: areas[local.take(2)]
    }

    /** Nomor premium 0809 dan nomor bebas pulsa 0800. */
    fun kind(raw: String): String? {
        val c = clean(raw)
        return when {
            c.startsWith("0800") || c.startsWith("0804") -> "Bebas pulsa"
            c.startsWith("0809") -> "Berbayar premium"
            c.startsWith("1500") -> "Layanan pelanggan"
            else -> null
        }
    }
}
