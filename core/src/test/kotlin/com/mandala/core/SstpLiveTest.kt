package com.mandala.core

import com.mandala.core.vpn.SstpTunnel
import com.mandala.core.vpn.VpnException
import com.mandala.core.vpn.VpnGate
import com.mandala.core.vpn.VpnServer
import java.net.URI
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.test.Test
import kotlin.test.assertTrue
import org.junit.Assume.assumeTrue

/** Menyambung ke server VPN Gate sungguhan dan mengirim DNS lewat terowongan. */
class SstpLiveTest {
    @Test
    fun `DNS dijawab lewat terowongan`() {
        assumeTrue(System.getenv("MANDALA_LIVE") != null)
        val csv =
            VpnGate.sources.firstNotNullOf { url ->
                runCatching {
                    URI(url).toURL().openConnection().run {
                        connectTimeout = 10_000
                        readTimeout = 20_000
                        getInputStream().readBytes().decodeToString()
                    }
                }
                    .getOrNull()
            }
        val servers = VpnGate.rank(VpnGate.parse(csv))
        println("Server TCP di daftar: ${servers.size}")
        val pool = Executors.newFixedThreadPool(24)
        try {
            val results =
                servers
                    .map { s -> CompletableFuture.supplyAsync({ s to attempt(s) }, pool) }
                    .map { it.get(60, TimeUnit.SECONDS) }
            results
                .groupingBy { it.second }
                .eachCount()
                .entries
                .sortedByDescending { it.value }
                .forEach { println("${it.value} × ${it.key}") }
            assertTrue(
                results.any { it.second == "OK" },
                "Tidak ada satu pun server yang meneruskan DNS",
            )
        } finally {
            pool.shutdownNow()
        }
    }

    private fun attempt(s: VpnServer): String {
        val tunnel = SstpTunnel(s.endpoint)
        return try {
            val config = tunnel.connect(15_000)
            var answered = false
            val guard = Executors.newSingleThreadScheduledExecutor()
            guard.schedule({ tunnel.close() }, 8, TimeUnit.SECONDS)
            val query = dns(config.address, "8.8.8.8", "example.com")
            tunnel.sendIp(query, query.size)
            try {
                tunnel.run { b, at, n ->
                    // UDP dari porta 53 berarti jawaban sampai.
                    if (n > 28 && b[at + 9].toInt() == 17 && b[at + 21].toInt() == 53) {
                        answered = true
                        tunnel.close()
                    }
                }
            } catch (_: VpnException) {} finally {
                guard.shutdownNow()
            }
            if (answered) "OK" else "Terhubung, DNS tidak dijawab"
        } catch (e: VpnException) {
            e.message ?: "?"
        }
    }

    private fun dns(from: String, to: String, name: String): ByteArray {
        val question =
            name.split('.').fold(ByteArray(0)) { a, s -> a + s.length.toByte() + s.toByteArray() } +
                byteArrayOf(0, 0, 1, 0, 1)
        val body = byteArrayOf(0x12, 0x34, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0) + question
        val udp = byteArrayOf(0x9C.toByte(), 0x40, 0, 53, 0, (8 + body.size).toByte(), 0, 0) + body
        val total = 20 + udp.size
        val ip =
            byteArrayOf(0x45, 0, 0, total.toByte(), 0, 1, 0, 0, 64, 17, 0, 0) + ip(from) + ip(to)
        var sum = 0
        for (i in 0 until 20 step 2) sum +=
            ((ip[i].toInt() and 0xFF) shl 8) or (ip[i + 1].toInt() and 0xFF)
        while (sum > 0xFFFF) sum = (sum and 0xFFFF) + (sum ushr 16)
        val check = sum.inv()
        ip[10] = (check ushr 8).toByte()
        ip[11] = check.toByte()
        return ip + udp
    }

    private fun ip(s: String) = s.split('.').map { it.toInt().toByte() }.toByteArray()
}
