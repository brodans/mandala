package com.mandala.core.text

/** CSV sesuai RFC 4180, dengan pencegahan rumus saat dibuka di aplikasi lembar kerja. */
object Csv {
    fun row(vararg cells: Any?): String = cells.joinToString(",") { cell(it?.toString().orEmpty()) }

    fun table(header: List<String>, rows: List<List<Any?>>): String = buildString {
        append(row(*header.toTypedArray())).append("\r\n")
        rows.forEach { append(row(*it.toTypedArray())).append("\r\n") }
    }

    private fun cell(raw: String): String {
        val number = raw.toDoubleOrNull() != null
        val safe =
            if (!number && raw.firstOrNull() in listOf('=', '+', '-', '@', '\t')) "'$raw" else raw
        return if (safe.any { it == ',' || it == '"' || it == '\n' || it == '\r' })
            "\"${safe.replace("\"", "\"\"")}\""
        else safe
    }

    /** Memecah satu baris; tanda kutip ganda di dalam sel tetap terbaca. */
    fun parse(line: String): List<String> {
        val out = mutableListOf<String>()
        val cell = StringBuilder()
        var quoted = false
        var i = 0
        while (i < line.length) {
            val c = line[i]
            when {
                quoted && c == '"' && line.getOrNull(i + 1) == '"' -> {
                    cell.append('"')
                    i++
                }
                c == '"' -> quoted = !quoted
                c == ',' && !quoted -> {
                    out += cell.toString()
                    cell.clear()
                }
                else -> cell.append(c)
            }
            i++
        }
        return out + cell.toString()
    }
}
