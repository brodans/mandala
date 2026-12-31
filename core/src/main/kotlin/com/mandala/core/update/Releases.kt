package com.mandala.core.update

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Rilis yang bisa dipasang. [sha256] kosong bila GitHub tidak menyertakannya. */
data class Release(
    val version: String,
    val notes: String,
    val url: String,
    val bytes: Long = 0,
    val sha256: String? = null,
)

object Releases {
    @Serializable
    private data class Asset(
        val name: String,
        val size: Long = 0,
        val digest: String? = null,
        @SerialName("browser_download_url") val url: String,
    )

    @Serializable
    private data class Body(
        @SerialName("tag_name") val tag: String,
        val body: String? = null,
        val draft: Boolean = false,
        val prerelease: Boolean = false,
        val assets: List<Asset> = emptyList(),
    )

    private val json = Json { ignoreUnknownKeys = true }

    /** Membaca jawaban `releases/latest` dari GitHub. Null bila rilisnya tidak membawa APK. */
    fun parse(text: String): Release? {
        val r = json.decodeFromString<Body>(text)
        if (r.draft || r.prerelease) return null
        val apk =
            r.assets.firstOrNull { it.name.endsWith(".apk", ignoreCase = true) } ?: return null
        return Release(
            clean(r.tag),
            r.body.orEmpty().trim(),
            apk.url,
            apk.size,
            apk.digest?.takeIf { it.startsWith("sha256:") }?.removePrefix("sha256:"),
        )
    }

    /**
     * Cadangan saat API GitHub dibatasi: halaman `releases/latest` dialihkan ke alamat yang memuat
     * nama tag, dan nama berkas APK selalu mengikuti nomor versi.
     */
    fun fromRedirect(location: String): Release? {
        val base = location.substringBefore("/releases/tag/", "")
        val tag = location.substringAfter("/releases/tag/", "").substringBefore('?')
        if (base.isEmpty() || numbers(tag).isEmpty()) return null
        val version = clean(tag)
        return Release(version, "", "$base/releases/download/$tag/Mandala-$version.apk")
    }

    /** Membandingkan angka demi angka, jadi 2.10.0 lebih baru daripada 2.9.9. */
    fun isNewer(candidate: String, current: String): Boolean {
        val a = numbers(candidate)
        val b = numbers(current)
        if (a.isEmpty()) return false
        for (i in 0 until maxOf(a.size, b.size)) {
            val x = a.getOrElse(i) { 0 }
            val y = b.getOrElse(i) { 0 }
            if (x != y) return x > y
        }
        return false
    }

    /** Catatan rilis tanpa tanda Markdown, supaya enak dibaca di aplikasi. */
    fun plain(notes: String): String =
        notes
            .lines()
            .joinToString("\n") { line ->
                line
                    .replace(Regex("^\\s*#+\\s*"), "")
                    .replace(Regex("^\\s*[-*]\\s+"), "• ")
                    .replace(Regex("\\[([^]]+)]\\([^)]+\\)"), "$1")
                    .replace("**", "")
                    .replace("`", "")
            }
            .replace(Regex("\n{3,}"), "\n\n")
            .trim()

    private fun clean(tag: String) = tag.trim().removePrefix("v").removePrefix("V")

    private fun numbers(version: String): List<Long> {
        val main = clean(version).substringBefore('-').substringBefore('+')
        val parts = main.split('.').map { it.toLongOrNull() }
        return if (parts.any { it == null }) emptyList() else parts.filterNotNull()
    }
}
