package com.mandala.net.ui.vpn

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.text.Formats
import com.mandala.core.vpn.VpnServer
import com.mandala.net.data.VpnList
import com.mandala.net.data.WireGuardProfile
import com.mandala.net.graph
import com.mandala.net.service.VpnStatus
import com.mandala.net.service.VpnView
import com.mandala.net.ui.LocalMessenger
import com.mandala.net.ui.components.Chips
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.Fact
import com.mandala.net.ui.components.HeroPanel
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.LoadingState
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.PulseRings
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SearchField
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Sheet
import com.mandala.net.ui.components.SignalBars
import com.mandala.net.ui.components.Stat
import com.mandala.net.ui.components.SwitchItem
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberVpnRequest
import com.mandala.net.ui.firewall.AppPicker
import com.mandala.net.ui.home.DarkPill
import com.mandala.net.ui.rememberNow
import com.mandala.net.ui.theme.Brand
import com.mandala.net.ui.theme.LocalStatus
import com.mandala.net.ui.theme.tabular
import com.wireguard.config.Config
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request

private const val ALL = ""
private const val FAVORITES = "*"

@Composable
fun VpnScreen() {
    val messenger = LocalMessenger.current
    val scope = rememberCoroutineScope()
    val view by graph.vpn.flow.collectAsStateWithLifecycle()
    val list by graph.vpnCatalog.list.collectAsStateWithLifecycle()
    val chosen by graph.settings.vpnServer.flow.collectAsStateWithLifecycle()
    val favorites by graph.settings.vpnFavorites.flow.collectAsStateWithLifecycle()
    var country by rememberSaveable { mutableStateOf(ALL) }
    var query by rememberSaveable { mutableStateOf("") }
    var options by remember { mutableStateOf(false) }
    var opened by remember { mutableStateOf<VpnServer?>(null) }
    val request = rememberVpnRequest { messenger.show("Izin VPN dibutuhkan untuk menyambung") }
    val connect: (VpnServer?) -> Unit = { s -> request { graph.vpn.connect(s) } }

    LaunchedEffect(Unit) { graph.vpnCatalog.ensure() }

    val servers =
        remember(list, country, query, favorites) {
            list.servers
                .filter {
                    when (country) {
                        ALL -> true
                        FAVORITES -> it.id in favorites
                        else -> it.countryCode == country
                    }
                }
                .filter {
                    query.isBlank() ||
                        "${it.countryName} ${it.country} ${it.operator} ${it.ip}"
                            .contains(query.trim(), true)
                }
                .sortedWith(
                    compareBy { s ->
                        list.latency[s.id]?.let { if (it < 0) Long.MAX_VALUE else it } ?: 100_000L
                    }
                )
        }

    ListPage(
        "VPN",
        actions = {
            IconButton({ options = true }) { Icon(Icons.Rounded.Tune, "Setelan VPN") }
            IconButton({ scope.launch { graph.vpnCatalog.refresh() } }, enabled = !list.loading) {
                if (list.loading)
                    CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                else Icon(Icons.Rounded.Refresh, "Perbarui daftar server")
            }
        },
    ) {
        item {
            PowerCard(view, chosen) {
                if (view.active) graph.vpn.disconnect() else connect(chosen)
            }
        }
        view.problem?.let { p ->
            if (view.status != VpnStatus.ON)
                item {
                    Notice(
                        "Belum tersambung",
                        p,
                        Icons.Rounded.ErrorOutline,
                        Tone.ERROR,
                        "Pilih otomatis",
                        { connect(null) },
                    )
                }
        }
        list.problem?.let { p ->
            item { Notice("Daftar server lama", p, Icons.Rounded.Info, Tone.WARNING) }
        }
        item { WireGuardCard(view, request) }
        item {
            SectionTitle(
                "${list.servers.size} server gratis",
                if (list.testing) "Menguji…" else "Uji semua",
            ) {
                if (!list.testing) scope.launch { graph.vpnCatalog.test() }
            }
        }
        item { SearchField(query, { query = it }, "Cari negara atau operator") }
        item {
            val countries =
                list.servers
                    .groupBy { it.countryCode }
                    .entries
                    .sortedByDescending { it.value.size }
                    .map { it.key }
            Chips(
                listOf(ALL, FAVORITES) + countries,
                country,
                { country = it },
                { c ->
                    when (c) {
                        ALL -> "Semua"
                        FAVORITES -> "Favorit"
                        else ->
                            list.servers
                                .first { it.countryCode == c }
                                .let { "${it.flag} ${it.countryName}" }
                    }
                },
            )
        }
        item {
            Panel(padding = 12.dp) {
                RowItem(
                    "Otomatis",
                    detail = "Menguji server lalu memakai yang tercepat",
                    icon = Icons.Rounded.Bolt,
                    tone = Tone.SUCCESS,
                    chevron = false,
                    onClick = { connect(null) },
                    trailing = { if (chosen == null) SelectedDot() },
                )
            }
        }
        when {
            list.servers.isEmpty() -> item { LoadingState("Memuat daftar server") }
            servers.isEmpty() ->
                item {
                    EmptyState(
                        Icons.Rounded.StarBorder,
                        "Tidak ada server",
                        if (country == FAVORITES) "Ketuk bintang pada server untuk menyimpannya."
                        else "Coba negara atau kata lain.",
                    )
                }
            else ->
                items(servers, key = { it.id }) { s ->
                    ServerRow(
                        s,
                        list,
                        s.id in favorites,
                        view.server?.id == s.id && view.status == VpnStatus.ON,
                        chosen?.id == s.id,
                        { connect(s) },
                        { opened = s },
                    )
                }
        }
        item {
            Text(
                "Server berasal dari VPN Gate, proyek relawan Universitas Tsukuba. Pemilik server dan VPN Gate mencatat waktu serta alamat sambungan. Jangan dipakai untuk perbankan atau data rahasia; pakai WireGuard milik sendiri untuk itu.",
                Modifier.padding(horizontal = 4.dp),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
    if (options) OptionsSheet { options = false }
    opened?.let { s -> ServerSheet(s, list, s.id in favorites, { connect(s) }) { opened = null } }
}

@Composable
private fun SelectedDot() =
    Box(Modifier.size(12.dp).clip(CircleShape).background(LocalStatus.current.success))

@Composable
private fun PowerCard(view: VpnView, chosen: VpnServer?, onToggle: () -> Unit) {
    val now by rememberNow()
    val color by
        animateColorAsState(
            when (view.status) {
                VpnStatus.ON -> Brand.Mint
                VpnStatus.CONNECTING,
                VpnStatus.RECONNECTING -> Color(0xFFF7C878)
                VpnStatus.BLOCKING -> Color(0xFFFF8A65)
                VpnStatus.OFF -> Color(0xFFA2AEC6)
            },
            label = "warna vpn",
        )
    val ip = rememberPublicIp(view)
    HeroPanel {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.size(196.dp), contentAlignment = Alignment.Center) {
                if (view.busy || view.status == VpnStatus.ON) {
                    val turn by
                        rememberInfiniteTransition(label = "vpn")
                            .animateFloat(
                                0f,
                                1f,
                                infiniteRepeatable(
                                    tween(if (view.busy) 1_600 else 4_000, easing = LinearEasing)
                                ),
                                label = "vpn",
                            )
                    PulseRings(turn, color, Modifier.fillMaxSize())
                }
                Box(
                    Modifier.size(124.dp)
                        .clip(CircleShape)
                        .background(
                            if (view.status == VpnStatus.ON) Brush.linearGradient(Brand.colors)
                            else
                                Brush.linearGradient(
                                    listOf(color.copy(alpha = 0.35f), color.copy(alpha = 0.15f))
                                )
                        )
                        .clickable(role = Role.Switch, onClick = onToggle)
                        .semantics {
                            contentDescription =
                                if (view.active) "Putuskan VPN" else "Sambungkan VPN"
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        Icons.Rounded.PowerSettingsNew,
                        null,
                        Modifier.size(54.dp),
                        tint = Color.White,
                    )
                }
            }
            Text(
                view.status.label,
                style = MaterialTheme.typography.titleLarge,
                color = if (view.status == VpnStatus.OFF) Color.White else color,
            )
            Text(
                when {
                    view.step.isNotBlank() -> view.step
                    view.status == VpnStatus.ON -> view.title
                    else -> chosen?.let { "${it.flag} ${it.countryName}" } ?: "Server otomatis"
                },
                style = MaterialTheme.typography.bodyMedium,
                color = Color.White.copy(alpha = 0.75f),
                textAlign = TextAlign.Center,
            )
            if (view.status == VpnStatus.ON) {
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    DarkPill(Formats.clock((now - view.since) / 1000))
                    if (ip != null) DarkPill("IP $ip")
                }
                Spacer(Modifier.height(16.dp))
                Row {
                    Stat(
                        "Unduh",
                        Formats.bytesPerSecond(view.rate.down),
                        Modifier.weight(1f),
                        icon = Icons.Rounded.ArrowDownward,
                        tint = Brand.Mint,
                    )
                    Stat(
                        "Unggah",
                        Formats.bytesPerSecond(view.rate.up),
                        Modifier.weight(1f),
                        icon = Icons.Rounded.ArrowUpward,
                        tint = Brand.Violet,
                    )
                    Stat(
                        "Total",
                        Formats.bytes(view.received + view.sent),
                        Modifier.weight(1f),
                        icon = Icons.Rounded.Timer,
                    )
                }
            }
        }
    }
}

/** Alamat IP publik seperti yang dilihat situs web, bukti bahwa lalu lintas memang lewat VPN. */
@Composable
private fun rememberPublicIp(view: VpnView): String? {
    val ip by
        produceState<String?>(null, view.status, view.since) {
            value = null
            if (view.status != VpnStatus.ON) return@produceState
            // Permintaan pertama bisa gagal selagi Android memindahkan jaringan ke VPN.
            for (attempt in 0 until 5) {
                value = withContext(Dispatchers.IO) { runCatching(::publicIp).getOrNull() }
                if (value != null) break
                delay(1_500)
            }
        }
    return ip
}

/** Klien baru setiap kali, supaya sambungan lama sebelum VPN tidak dipakai ulang. */
private fun publicIp(): String? {
    val client =
        OkHttpClient.Builder()
            .connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(5, TimeUnit.SECONDS)
            .build()
    val request = Request.Builder().url("https://cloudflare.com/cdn-cgi/trace").build()
    return client.newCall(request).execute().use { r ->
        r.body.string().lineSequence().firstOrNull { it.startsWith("ip=") }?.removePrefix("ip=")
    }
}

@Composable
private fun ServerRow(
    s: VpnServer,
    list: VpnList,
    favorite: Boolean,
    connected: Boolean,
    chosen: Boolean,
    onConnect: () -> Unit,
    onInfo: () -> Unit,
) {
    val status = LocalStatus.current
    val ms = list.latency[s.id]
    Panel(onClick = onConnect, padding = 12.dp) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(s.flag, style = MaterialTheme.typography.headlineMedium)
            Column(Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        s.countryName,
                        style = MaterialTheme.typography.titleSmall,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (connected || chosen) SelectedDot()
                }
                Text(
                    "${Formats.decimal(s.speedMbps, 0)} Mbps · ${s.sessions} pengguna",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                val (bars, color) =
                    when {
                        ms == null -> 0 to MaterialTheme.colorScheme.outline
                        ms < 0 -> 0 to MaterialTheme.colorScheme.error
                        ms < 500 -> 4 to status.success
                        ms < 900 -> 3 to status.success
                        ms < 1_600 -> 2 to status.warning
                        else -> 1 to status.warning
                    }
                SignalBars(bars, color, Modifier.size(22.dp, 16.dp))
                Text(
                    if (ms == null) "" else if (ms < 0) "mati" else "$ms ms",
                    style = MaterialTheme.typography.labelSmall.tabular,
                    color = color,
                )
            }
            IconButton({
                graph.settings.vpnFavorites.update { if (favorite) it - s.id else it + s.id }
            }) {
                Icon(
                    if (favorite) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                    if (favorite) "Hapus dari favorit" else "Jadikan favorit",
                    tint = if (favorite) status.warning else MaterialTheme.colorScheme.outline,
                )
            }
            Icon(
                Icons.Rounded.Info,
                "Rincian server",
                Modifier.clip(CircleShape).clickable(onClick = onInfo).padding(8.dp).size(20.dp),
                tint = MaterialTheme.colorScheme.outline,
            )
        }
    }
}

@Composable
private fun ServerSheet(
    s: VpnServer,
    list: VpnList,
    favorite: Boolean,
    onConnect: () -> Unit,
    onDismiss: () -> Unit,
) {
    Sheet("${s.flag} ${s.countryName}", onDismiss) {
        Column {
            Fact("Alamat", s.id)
            Fact("Nama", s.host)
            Fact("Operator", s.operator)
            Fact("Jalur", "SSTP di atas TLS")
            Fact("Kecepatan tercatat", "${Formats.decimal(s.speedMbps, 1)} Mbps")
            Fact(
                "Waktu jawab dari HP ini",
                list.latency[s.id]?.let { if (it < 0) "Tidak menjawab" else "$it ms" }
                    ?: "Belum diuji",
            )
            Fact("Menyala selama", Formats.duration(s.uptimeHours * 3600))
            Fact("Kebijakan catatan", s.logs.replace("2weeks", "2 minggu"))
        }
        RowItem(
            "Sambungkan",
            icon = Icons.Rounded.PowerSettingsNew,
            tone = Tone.SUCCESS,
            onClick = {
                onDismiss()
                onConnect()
            },
        )
        RowItem(
            if (favorite) "Hapus dari favorit" else "Jadikan favorit",
            icon = Icons.Rounded.Star,
            tone = Tone.WARNING,
            chevron = false,
            onClick = {
                graph.settings.vpnFavorites.update { if (favorite) it - s.id else it + s.id }
            },
        )
    }
}

@Composable
private fun WireGuardCard(view: VpnView, request: (() -> Unit) -> Unit) {
    val context = LocalContext.current
    val messenger = LocalMessenger.current
    val profiles by graph.settings.wireGuard.flow.collectAsStateWithLifecycle()
    val picker =
        rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
            if (uri == null) return@rememberLauncherForActivityResult
            runCatching {
                val text =
                    context.contentResolver.openInputStream(uri)!!.use {
                        it.readBytes().decodeToString()
                    }
                Config.parse(text.byteInputStream())
                val name =
                    uri.lastPathSegment
                        .orEmpty()
                        .substringAfterLast('/')
                        .substringAfterLast(':')
                        .removeSuffix(".conf")
                        .take(30)
                        .ifBlank { "WireGuard" }
                graph.settings.wireGuard.update { l ->
                    l.filter { it.name != name } + WireGuardProfile(name, text)
                }
                name
            }
                .onSuccess { messenger.show("$it ditambahkan") }
                .onFailure { messenger.show("Berkas ini bukan konfigurasi WireGuard yang sah") }
        }
    Panel(padding = 12.dp) {
        RowItem(
            "WireGuard milik sendiri",
            detail = "Impor berkas .conf dari penyedia atau server Anda",
            icon = Icons.Rounded.Key,
            trailing = {
                IconButton({ picker.launch(arrayOf("*/*")) }) {
                    Icon(Icons.Rounded.Add, "Impor berkas WireGuard")
                }
            },
        )
        profiles.forEach { p ->
            val on = view.profile == p.name && view.active
            SwitchItem(
                p.name,
                on,
                { if (on) graph.vpn.disconnect() else request { graph.vpn.connect(p) } },
                if (on) "Terhubung" else "Ketuk untuk menyambung",
            )
        }
        if (profiles.isNotEmpty()) {
            var removing by remember { mutableStateOf(false) }
            RowItem(
                "Hapus profil",
                icon = Icons.Rounded.Delete,
                tone = Tone.ERROR,
                onClick = { removing = true },
            )
            if (removing)
                Sheet("Hapus profil", { removing = false }) {
                    profiles.forEach { p ->
                        RowItem(
                            p.name,
                            icon = Icons.Rounded.Delete,
                            tone = Tone.ERROR,
                            chevron = false,
                            onClick = {
                                if (view.profile == p.name) graph.vpn.disconnect()
                                graph.settings.wireGuard.update { l -> l - p }
                                if (graph.settings.wireGuardActive.value == p.name)
                                    graph.settings.wireGuardActive.value = ""
                                removing = false
                            },
                        )
                    }
                }
        }
    }
}

@Composable
private fun OptionsSheet(onDismiss: () -> Unit) {
    val s = graph.settings
    val kill by s.vpnKillSwitch.flow.collectAsStateWithLifecycle()
    val again by s.vpnReconnect.flow.collectAsStateWithLifecycle()
    val local by s.vpnLocalNetwork.flow.collectAsStateWithLifecycle()
    val bypass by s.vpnBypass.flow.collectAsStateWithLifecycle()
    var picking by remember { mutableStateOf(false) }
    Sheet("Setelan VPN", onDismiss) {
        Column {
            SwitchItem(
                "Tahan internet saat terputus",
                kill,
                { s.vpnKillSwitch.value = it },
                "Tidak ada data yang keluar tanpa VPN sampai Anda memutuskannya",
            )
            SwitchItem(
                "Sambung ulang otomatis",
                again,
                { s.vpnReconnect.value = it },
                "Juga saat berpindah antara Wi-Fi dan data seluler",
            )
            SwitchItem(
                "Izinkan jaringan lokal",
                local,
                { s.vpnLocalNetwork.value = it },
                "Pencetak, Chromecast, dan router tetap bisa dibuka",
            )
            RowItem(
                "Aplikasi yang tidak memakai VPN",
                detail =
                    if (bypass.isEmpty()) "Semua aplikasi memakai VPN"
                    else "${bypass.size} aplikasi",
                icon = Icons.Rounded.Apps,
                onClick = { picking = true },
            )
        }
        Text(
            "Perubahan berlaku pada sambungan berikutnya.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.heightIn(min = 4.dp))
    }
    if (picking)
        AppPicker("Tidak memakai VPN", bypass, { s.vpnBypass.value = it }) { picking = false }
}
