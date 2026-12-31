package com.mandala.core.phone

import java.text.Normalizer

/** Mencari kontak dari tombol angka, seperti papan tombol telepon pada umumnya. */
object T9 {
    private val keys =
        mapOf(
            '2' to "abc",
            '3' to "def",
            '4' to "ghi",
            '5' to "jkl",
            '6' to "mno",
            '7' to "pqrs",
            '8' to "tuv",
            '9' to "wxyz",
        )
    private val digitOf = keys.flatMap { (d, letters) -> letters.map { it to d } }.toMap()

    fun letters(key: Char): String = if (key == '0') "+" else keys[key].orEmpty().uppercase()

    fun digits(text: String): String =
        Normalizer.normalize(text.lowercase(), Normalizer.Form.NFD)
            .mapNotNull { c ->
                when {
                    c.isDigit() -> c
                    c in digitOf -> digitOf[c]
                    c.isWhitespace() || c == '-' || c == '.' -> ' '
                    else -> null
                }
            }
            .joinToString("")

    data class Match(val score: Int, val nameRange: IntRange?, val numberRange: IntRange?)

    /** Nilai kecil berarti lebih cocok; null berarti tidak cocok. */
    fun match(query: String, name: String, number: String): Match? {
        if (query.isEmpty()) return null
        val coded = digits(name)
        var at = coded.indexOf(query)
        while (at >= 0) {
            val wordStart = at == 0 || coded[at - 1] == ' '
            if (wordStart && coded.length == name.length)
                return Match(if (at == 0) 0 else 1, at until at + query.length, null)
            if (wordStart) return Match(if (at == 0) 0 else 1, null, null)
            at = coded.indexOf(query, at + 1)
        }
        val initials =
            coded.split(' ').filter { it.isNotEmpty() }.map { it.first() }.joinToString("")
        if (query.length >= 2 && initials.startsWith(query)) return Match(2, null, null)
        val plain = Numbers.clean(number)
        val found = plain.indexOf(query)
        if (found >= 0)
            return Match(if (found == 0) 3 else 4, null, found until found + query.length)
        // 0812 harus menemukan +62812.
        if (query.startsWith("0") && Numbers.canonical(number).startsWith(Numbers.canonical(query)))
            return Match(3, null, null)
        return null
    }

    fun matchText(query: String, name: String, number: String): Int? {
        val q = query.trim().lowercase()
        if (q.isEmpty()) return 0
        val n = name.lowercase()
        return when {
            n.startsWith(q) -> 0
            n.split(' ', '-').any { it.startsWith(q) } -> 1
            n.contains(q) -> 2
            q.any { it.isDigit() } && Numbers.clean(number).contains(Numbers.clean(q)) -> 3
            else -> null
        }
    }
}
