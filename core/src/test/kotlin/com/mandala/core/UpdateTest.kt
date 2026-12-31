package com.mandala.core

import com.mandala.core.update.Releases
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class UpdateTest {
    @Test
    fun `versi dibandingkan sebagai angka`() {
        assertTrue(Releases.isNewer("v2.10.0", "2.9.9"))
        assertTrue(Releases.isNewer("2.0.1", "2.0"))
        assertFalse(Releases.isNewer("v2.0.0", "2.0.0"))
        assertFalse(Releases.isNewer("2.0", "2.0.0"))
        assertFalse(Releases.isNewer("1.9.9", "2.0.0"))
        assertFalse(Releases.isNewer("terbaru", "2.0.0"))
    }

    @Test
    fun `jawaban GitHub dibaca lengkap`() {
        val r =
            Releases.parse(
                """{"tag_name":"v2.1.0","body":"- Baru","lain":1,"assets":[
                {"name":"Mandala-2.1.0.aab","size":5,"browser_download_url":"https://x/a.aab"},
                {"name":"Mandala-2.1.0.apk","size":9,"digest":"sha256:ab12","browser_download_url":"https://x/a.apk"}]}"""
            )!!
        assertEquals("2.1.0", r.version)
        assertEquals("https://x/a.apk", r.url)
        assertEquals(9, r.bytes)
        assertEquals("ab12", r.sha256)
    }

    @Test
    fun `rilis tanpa APK atau yang masih draf diabaikan`() {
        assertNull(Releases.parse("""{"tag_name":"v2.1.0"}"""))
        assertNull(
            Releases.parse(
                """{"tag_name":"v3","prerelease":true,"assets":[{"name":"a.apk","browser_download_url":"u"}]}"""
            )
        )
    }

    @Test
    fun `pengalihan halaman rilis menghasilkan alamat APK`() {
        val r = Releases.fromRedirect("https://github.com/brodans/mandala/releases/tag/v2.1.0")!!
        assertEquals("2.1.0", r.version)
        assertEquals(
            "https://github.com/brodans/mandala/releases/download/v2.1.0/Mandala-2.1.0.apk",
            r.url,
        )
        // Repo tanpa rilis dialihkan ke daftar rilis.
        assertNull(Releases.fromRedirect("https://github.com/brodans/mandala/releases"))
    }

    @Test
    fun `catatan rilis tampil tanpa tanda Markdown`() {
        assertEquals(
            "Baru\n\n• VPN lebih cepat, lihat panduan",
            Releases.plain("## Baru\n\n\n\n- **VPN** lebih cepat, lihat [panduan](https://x)"),
        )
    }
}
