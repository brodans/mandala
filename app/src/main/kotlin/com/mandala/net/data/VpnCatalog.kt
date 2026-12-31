package com.mandala.net.data

import android.content.Context
import com.mandala.core.vpn.VpnGate
import com.mandala.core.vpn.VpnServer
import java.io.File
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import okhttp3.OkHttpClient
import okhttp3.Request

data class VpnList(
    val servers: List<VpnServer> = emptyList(),
    /** Waktu jawab tiap server; -1 berarti tidak menjawab. */
    val latency: Map<String, Long> = emptyMap(),
    val updatedAt: Long = 0,
    val loading: Boolean = false,
    val testing: Boolean = false,
    val problem: String? = null,
)

/** Daftar server bawaan. Salinan terakhir disimpan, dan aplikasi dikirim bersama daftar awal. */
class VpnCatalog(private val context: Context, private val http: OkHttpClient) {
    private val file = File(context.filesDir, "server_vpn.json")
    private val serializer = ListSerializer(VpnServer.serializer())
    private val state = MutableStateFlow(VpnList())
    val list: StateFlow<VpnList> = state.asStateFlow()

    suspend fun ensure() {
        if (state.value.servers.isEmpty()) load()
        if (System.currentTimeMillis() - state.value.updatedAt > FRESH_MS) refresh()
    }

    private suspend fun load() =
        withContext(Dispatchers.IO) {
            val saved = runCatching {
                AppJson.decodeFromString(serializer, file.readText())
            }
                .getOrNull()
            val servers =
                saved?.takeIf { it.isNotEmpty() }
                    ?: context.assets.open("server_vpn.json").bufferedReader().use {
                        AppJson.decodeFromString(serializer, it.readText())
                    }
            state.update {
                it.copy(
                    servers = servers,
                    updatedAt = if (saved != null) file.lastModified() else 0,
                )
            }
        }

    suspend fun refresh() =
        withContext(Dispatchers.IO) {
            if (state.value.loading) return@withContext
            state.update { it.copy(loading = true, problem = null) }
            val servers =
                VpnGate.sources.firstNotNullOfOrNull { url ->
                    runCatching {
                        http.newCall(Request.Builder().url(url).build()).execute().use { r ->
                            if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
                            VpnGate.rank(VpnGate.parse(r.body.string()))
                        }
                    }
                        .getOrNull()
                        ?.takeIf { it.isNotEmpty() }
                }
            if (servers == null)
                state.update {
                    it.copy(
                        loading = false,
                        problem = "Daftar terbaru tidak bisa diambil. Memakai daftar tersimpan.",
                    )
                }
            else {
                file.writeText(AppJson.encodeToString(serializer, servers))
                state.update {
                    it.copy(
                        servers = servers,
                        updatedAt = System.currentTimeMillis(),
                        loading = false,
                    )
                }
            }
        }

    /** Mengukur waktu jawab semua server sekaligus. */
    suspend fun test(servers: List<VpnServer> = state.value.servers): Map<String, Long> =
        coroutineScope {
            state.update { it.copy(testing = true) }
            val gate = Semaphore(20)
            try {
                servers
                    .map { s ->
                        async(Dispatchers.IO) {
                            gate.withPermit {
                                val ms =
                                    com.mandala.core.vpn.SstpTunnel.probe(s.endpoint, 4_000) ?: -1
                                state.update { it.copy(latency = it.latency + (s.id to ms)) }
                                s.id to ms
                            }
                        }
                    }
                    .awaitAll()
                    .toMap()
            } finally {
                state.update { it.copy(testing = false) }
            }
        }

    fun markDead(server: VpnServer) = state.update {
        it.copy(latency = it.latency + (server.id to -1L))
    }

    companion object {
        private const val FRESH_MS = 30 * 60_000L
    }
}
