package com.mandala.net.data

import android.content.Context
import android.net.wifi.WifiManager
import com.mandala.core.wifi.Ports
import com.mandala.core.wifi.Subnet
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import okhttp3.OkHttpClient
import okhttp3.Request

data class LanDevice(
    val ip: String,
    val name: String?,
    val kind: String,
    val model: String?,
    val ports: List<Int>,
    val latencyMs: Double?,
    val self: Boolean,
    val gateway: Boolean,
)

data class LanProgress(
    val checked: Int,
    val total: Int,
    val devices: List<LanDevice>,
    val done: Boolean,
)

/**
 * Menemukan perangkat pada Wi-Fi yang sama dengan mengetuk porta umum dan menyimak pengumuman UPnP.
 * Android tidak lagi memberi alamat MAC perangkat lain, jadi mereknya diambil dari nama perangkat.
 */
class LanScanner(private val context: Context, private val http: OkHttpClient) {
    fun scan(address: String, prefix: Int, gateway: String?): Flow<LanProgress> = channelFlow {
        val hosts = Subnet(address, prefix).hosts()
        val found = sortedMapOf<Int, LanDevice>(compareBy { it.toUInt() })
        var checked = 0
        fun snapshot(done: Boolean) = LanProgress(checked, hosts.size, found.values.toList(), done)
        val announced = async { runCatching { upnp() }.getOrDefault(emptyMap()) }

        val gate = Semaphore(48)
        coroutineScope {
            hosts.forEach { ip ->
                launch {
                    val device = gate.withPermit { probe(ip, address, gateway) }
                    synchronized(found) {
                        checked++
                        if (device != null) found[Subnet.toInt(ip)] = device
                        if (device != null || checked % 16 == 0) trySend(snapshot(false))
                    }
                }
            }
        }
        announced.await().forEach { (ip, info) ->
            val key = Subnet.toInt(ip)
            val old = found[key]
            found[key] =
                (old
                        ?: LanDevice(
                            ip,
                            null,
                            "Perangkat",
                            null,
                            emptyList(),
                            null,
                            false,
                            ip == gateway,
                        ))
                    .let {
                        it.copy(
                            name = info.name ?: it.name,
                            model = info.model,
                            kind =
                                if (it.kind == "Perangkat")
                                    Ports.guess(it.ports.toSet(), info.model, it.gateway)
                                else it.kind,
                        )
                    }
        }
        send(snapshot(true))
    }
        .flowOn(Dispatchers.IO)

    private suspend fun probe(ip: String, self: String, gateway: String?): LanDevice? =
        coroutineScope {
            val mine = ip == self
            val target = InetAddress.getByName(ip)
            val start = System.nanoTime()
            val ping = runCatching { target.isReachable(700) }.getOrDefault(false)
            val pingMs = if (ping) (System.nanoTime() - start) / 1e6 else null
            val results =
                Ports.names.keys
                    .map { port ->
                        async { port to knock(ip, port, if (ping || mine) 500 else 350) }
                    }
                    .awaitAll()
            val open = results.filter { it.second.open }.map { it.first }
            // Porta yang menolak dengan tegas juga membuktikan perangkatnya ada.
            val alive = ping || mine || results.any { it.second.ms != null }
            if (!alive) return@coroutineScope null
            val name = netbios(ip) ?: reverse(target)
            val isGateway = ip == gateway
            LanDevice(
                ip = ip,
                name = if (mine) android.os.Build.MODEL else name,
                kind = if (mine) "HP ini" else Ports.guess(open.toSet(), name, isGateway),
                model = null,
                ports = open,
                latencyMs = pingMs ?: results.mapNotNull { it.second.ms }.minOrNull(),
                self = mine,
                gateway = isGateway,
            )
        }

    private data class Knock(val open: Boolean, val ms: Double?)

    private fun knock(ip: String, port: Int, timeout: Int): Knock {
        val start = System.nanoTime()
        fun ms() = (System.nanoTime() - start) / 1e6
        return try {
            Socket().use { it.connect(InetSocketAddress(ip, port), timeout) }
            Knock(true, ms())
        } catch (e: java.net.ConnectException) {
            Knock(false, if (e.message.orEmpty().contains("ECONNREFUSED")) ms() else null)
        } catch (_: Exception) {
            Knock(false, null)
        }
    }

    private fun reverse(address: InetAddress): String? =
        address.canonicalHostName.takeIf { it != address.hostAddress }?.substringBefore('.')

    /** Menanyakan nama komputer Windows atau Samba (RFC 1002, NBSTAT). */
    private fun netbios(ip: String): String? = runCatching {
        DatagramSocket().use { s ->
            s.soTimeout = 250
            val query =
                byteArrayOf(0x13, 0x37, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 32) +
                    "CKAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA".toByteArray() +
                    byteArrayOf(0, 0, 0x21, 0, 1)
            s.send(DatagramPacket(query, query.size, InetAddress.getByName(ip), 137))
            val reply = DatagramPacket(ByteArray(1024), 1024)
            s.receive(reply)
            if (reply.length < 75) null
            else String(reply.data, 57, 15, Charsets.US_ASCII).trim { it <= ' ' }.ifBlank { null }
        }
    }
        .getOrNull()

    private data class Upnp(val name: String?, val model: String?)

    private suspend fun upnp(): Map<String, Upnp> = coroutineScope {
        val lock =
            context.applicationContext
                .getSystemService(WifiManager::class.java)
                .createMulticastLock("mandala")
                .apply { acquire() }
        val locations = mutableMapOf<String, String>()
        try {
            DatagramSocket().use { s ->
                s.soTimeout = 600
                val ask =
                    "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: ssdp:all\r\n\r\n"
                        .toByteArray()
                val group = InetSocketAddress(InetAddress.getByName("239.255.255.250"), 1900)
                repeat(2) { s.send(DatagramPacket(ask, ask.size, group)) }
                val until = System.nanoTime() + 3_000_000_000L
                while (System.nanoTime() < until) {
                    val p = DatagramPacket(ByteArray(2048), 2048)
                    try {
                        s.receive(p)
                    } catch (_: SocketTimeoutException) {
                        continue
                    }
                    val from = p.address as? Inet4Address ?: continue
                    val url =
                        String(p.data, 0, p.length)
                            .lineSequence()
                            .firstOrNull { it.startsWith("location:", true) }
                            ?.substringAfter(':')
                            ?.trim() ?: continue
                    // Alamat keterangan harus milik perangkat yang menjawab.
                    if (url.startsWith("http://${from.hostAddress}"))
                        locations.putIfAbsent(from.hostAddress!!, url)
                }
            }
        } finally {
            lock.release()
        }
        locations.map { (ip, url) -> async { ip to describe(url) } }.awaitAll().toMap()
    }

    private fun describe(url: String): Upnp {
        val xml = runCatching {
            http.newCall(Request.Builder().url(url).build()).execute().use {
                it.peekBody(64 * 1024).string()
            }
        }
            .getOrDefault("")
        fun tag(name: String) =
            Regex("<$name>([^<]{1,80})</$name>")
                .find(xml)
                ?.groupValues
                ?.get(1)
                ?.trim()
                ?.replace("&amp;", "&")
        return Upnp(
            tag("friendlyName"),
            listOfNotNull(tag("manufacturer"), tag("modelName")).joinToString(" ").ifBlank { null },
        )
    }
}
