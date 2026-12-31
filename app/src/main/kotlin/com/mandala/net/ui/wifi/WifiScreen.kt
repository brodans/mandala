package com.mandala.net.ui.wifi

import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Computer
import androidx.compose.material.icons.rounded.Dangerous
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.LocationOff
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.Print
import androidx.compose.material.icons.rounded.Radar
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Router
import androidx.compose.material.icons.rounded.Tv
import androidx.compose.material.icons.rounded.Videocam
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material.icons.rounded.WifiFind
import androidx.compose.material.icons.rounded.WifiOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.cell.CellQuality
import com.mandala.core.cell.Quality
import com.mandala.core.text.Csv
import com.mandala.core.text.Formats
import com.mandala.core.wifi.AccessPoint
import com.mandala.core.wifi.ChannelAdvisor
import com.mandala.core.wifi.Ports
import com.mandala.core.wifi.Severity
import com.mandala.core.wifi.Subnet
import com.mandala.core.wifi.WifiAudit
import com.mandala.core.wifi.WifiBand
import com.mandala.core.wifi.WifiMath
import com.mandala.net.data.LanDevice
import com.mandala.net.data.LanProgress
import com.mandala.net.data.WifiSnapshot
import com.mandala.net.graph
import com.mandala.net.platform.Access
import com.mandala.net.platform.openFirst
import com.mandala.net.platform.shareFile
import com.mandala.net.ui.LocalMessenger
import com.mandala.net.ui.components.AccessNotice
import com.mandala.net.ui.components.ArcMeter
import com.mandala.net.ui.components.Bar
import com.mandala.net.ui.components.ChannelChart
import com.mandala.net.ui.components.ChannelShape
import com.mandala.net.ui.components.Chips
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.Fact
import com.mandala.net.ui.components.HeroPanel
import com.mandala.net.ui.components.LineChart
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.LoadingState
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.Pill
import com.mandala.net.ui.components.PrimaryButton
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SearchField
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Series
import com.mandala.net.ui.components.Sheet
import com.mandala.net.ui.components.SignalBars
import com.mandala.net.ui.components.Stat
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberMissing
import com.mandala.net.ui.home.DarkPill
import com.mandala.net.ui.home.color
import com.mandala.net.ui.speed.Legend
import com.mandala.net.ui.theme.LocalStatus
import com.mandala.net.ui.theme.tabular
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

private enum class WifiTab(val label: String) {
    NETWORKS("Jaringan"),
    CHANNELS("Kanal"),
    TIME("Grafik waktu"),
    ADVICE("Kanal terbaik"),
    DEVICES("Perangkat"),
}

@Composable
fun qualityTint(q: Quality): Color {
    val s = LocalStatus.current
    return when (q) {
        Quality.EXCELLENT,
        Quality.GOOD -> s.success
        Quality.FAIR -> s.warning
        Quality.POOR -> MaterialTheme.colorScheme.error
        Quality.NONE -> MaterialTheme.colorScheme.outline
    }
}

@Composable
fun WifiScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val messenger = LocalMessenger.current
    val snap by graph.wifi.state.collectAsStateWithLifecycle()
    var tab by rememberSaveable { mutableStateOf(WifiTab.NETWORKS) }
    var band by rememberSaveable { mutableStateOf(WifiBand.GHZ_2) }
    var query by rememberSaveable { mutableStateOf("") }
    var opened by rememberSaveable { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    var lan by remember { mutableStateOf<LanProgress?>(null) }
    var lanJob by remember { mutableStateOf<Job?>(null) }
    var device by remember { mutableStateOf<LanDevice?>(null) }
    val series = LocalStatus.current.series
    val colorOf: (AccessPoint) -> Color = { ap ->
        series[(ap.bssid.hashCode() and 0x7FFFFFFF) % series.size]
    }
    val bands =
        WifiBand.entries.filter { b -> b != WifiBand.GHZ_6 || snap.points.any { it.band == b } }

    val missing = rememberMissing(Access.LOCATION)
    ListPage(
        "Wi-Fi",
        onBack,
        actions = {
            IconButton({
                messenger.show(
                    if (graph.wifi.scan()) "Memindai ulang"
                    else "Android membatasi empat pindai tiap dua menit"
                )
            }) {
                Icon(Icons.Rounded.Refresh, "Pindai ulang")
            }
        },
    ) {
        item { LinkCard(snap) }
        item { Chips(WifiTab.entries, tab, { tab = it }, { it.label }) }
        items(missing) { AccessNotice(it) }
        if (!snap.enabled)
            item {
                Notice(
                    "Wi-Fi mati",
                    "Nyalakan Wi-Fi untuk melihat jaringan di sekitar.",
                    Icons.Rounded.WifiOff,
                    action = "Buka setelan",
                    onAction = {
                        context.openFirst(
                            Intent(Settings.Panel.ACTION_WIFI),
                            Intent(Settings.ACTION_WIFI_SETTINGS),
                        )
                    },
                )
            }
        else if (snap.allowed && !snap.locationOn)
            item {
                Notice(
                    "Lokasi HP mati",
                    "Android menyembunyikan hasil pindai Wi-Fi selama Lokasi mati.",
                    Icons.Rounded.LocationOff,
                    action = "Nyalakan",
                    onAction = {
                        context.openFirst(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
                    },
                )
            }
        when (tab) {
            WifiTab.NETWORKS ->
                networks(snap, query, { query = it }, { opened = it.bssid }) {
                    context.shareFile("wifi.csv", "text/csv", csv(snap.points))
                }
            WifiTab.CHANNELS -> {
                item { Chips(bands, band, { band = it }, { it.label }) }
                item { ChannelPanel(snap, band, colorOf) }
            }
            WifiTab.TIME -> {
                item { Chips(bands, band, { band = it }, { it.label }) }
                item { TimePanel(snap, band, colorOf) }
            }
            WifiTab.ADVICE -> {
                item { Chips(bands, band, { band = it }, { it.label }) }
                item { AdvicePanel(snap, band) }
            }
            WifiTab.DEVICES ->
                devices(lan, { device = it }) {
                    val net = graph.network.wifiNetwork()?.second
                    val v4 = net?.linkAddresses?.firstOrNull { it.address is java.net.Inet4Address }
                    if (v4 == null) messenger.show("Sambungkan HP ke Wi-Fi dulu")
                    else {
                        val gateway =
                            net.routes
                                .firstOrNull {
                                    it.isDefaultRoute && it.gateway is java.net.Inet4Address
                                }
                                ?.gateway
                                ?.hostAddress
                        lanJob?.cancel()
                        lanJob = scope.launch {
                            graph.lan
                                .scan(v4.address.hostAddress!!, v4.prefixLength, gateway)
                                .collect { lan = it }
                        }
                    }
                }
        }
    }
    snap.points
        .firstOrNull { it.bssid == opened }
        ?.let { ap -> PointSheet(ap, snap) { opened = null } }
    device?.let { d -> DeviceSheet(d) { device = null } }
}

@Composable
private fun LinkCard(snap: WifiSnapshot) {
    val link = snap.link
    val quality = CellQuality.ofWifi(link?.rssi)
    HeroPanel {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            Box(Modifier.size(100.dp), contentAlignment = Alignment.Center) {
                ArcMeter(
                    link?.let { CellQuality.wifiFraction(it.rssi) } ?: 0f,
                    quality.color(),
                    Modifier.size(100.dp),
                    stroke = 9.dp,
                )
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        link?.rssi?.toString() ?: "–",
                        style = MaterialTheme.typography.headlineSmall.tabular,
                    )
                    Text(
                        "dBm",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.7f),
                    )
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    link?.ssid?.ifBlank { "Terhubung" } ?: "Tidak terhubung",
                    style = MaterialTheme.typography.titleLarge,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (link != null) {
                    Text(
                        "${WifiMath.band(link.frequency).label} · kanal ${WifiMath.channel(link.frequency)}",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.75f),
                    )
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        if (link.standard.isNotBlank()) DarkPill(link.standard)
                        DarkPill(quality.label)
                    }
                } else
                    Text(
                        "${snap.points.size} jaringan di sekitar",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.75f),
                    )
            }
        }
        if (link != null) {
            Spacer(Modifier.height(16.dp))
            Row {
                Stat("Kirim", link.linkSpeed?.toString() ?: "–", Modifier.weight(1f), "Mbps")
                Stat("Terima", link.rxSpeed?.toString() ?: "–", Modifier.weight(1f), "Mbps")
                Stat("Tertinggi", link.maxSpeed?.toString() ?: "–", Modifier.weight(1f), "Mbps")
            }
        }
    }
}

private fun LazyListScope.networks(
    snap: WifiSnapshot,
    query: String,
    onQuery: (String) -> Unit,
    onOpen: (AccessPoint) -> Unit,
    onExport: () -> Unit,
) {
    if (!snap.enabled || !snap.allowed) return
    if (snap.points.isEmpty()) {
        item {
            if (snap.locationOn) LoadingState("Memindai Wi-Fi di sekitar")
            else
                EmptyState(
                    Icons.Rounded.WifiFind,
                    "Belum ada jaringan",
                    "Hasil pindai tampil di sini.",
                )
        }
        return
    }
    val shown =
        snap.points.filter {
            query.isBlank() ||
                "${it.title} ${it.bssid} ${it.vendor.orEmpty()}".contains(query, true)
        }
    item { SearchField(query, onQuery, "Cari nama, alamat MAC, atau merek") }
    item {
        SectionTitle(
            "${shown.size} pemancar" + if (snap.throttled) " · pindai dibatasi Android" else "",
            "Ekspor",
            onExport,
        )
    }
    items(shown, key = { it.bssid }) { ap -> PointRow(ap) { onOpen(ap) } }
}

@Composable
private fun PointRow(ap: AccessPoint, onClick: () -> Unit) {
    val q = CellQuality.ofWifi(ap.rssi)
    Panel(onClick = onClick, padding = 14.dp) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.width(44.dp),
            ) {
                SignalBars(q.bars, qualityTint(q), Modifier.size(26.dp, 20.dp))
                Text(
                    "${ap.rssi}",
                    style = MaterialTheme.typography.labelLarge.tabular,
                    color = qualityTint(q),
                )
            }
            Column(Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        ap.title,
                        Modifier.weight(1f, false),
                        style = MaterialTheme.typography.titleSmall,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (ap.connected) Pill("Terhubung", Tone.SUCCESS)
                }
                Text(
                    listOfNotNull(
                            "Kanal ${ap.channel}",
                            "${ap.widthMhz} MHz",
                            ap.standard.ifBlank { null },
                            "± ${Formats.meters(WifiMath.distance(ap.rssi, ap.frequency))}",
                        )
                        .joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    listOfNotNull(ap.bssid, ap.vendor).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.outline,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                Icon(
                    if (ap.security.grade == 0) Icons.Rounded.LockOpen else Icons.Rounded.Lock,
                    null,
                    Modifier.size(18.dp),
                    tint =
                        if (ap.security.grade >= 4) LocalStatus.current.success
                        else MaterialTheme.colorScheme.error,
                )
                Text(
                    ap.security.label.substringBefore(' '),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

private fun ticks(
    band: WifiBand
): Pair<ClosedFloatingPointRange<Float>, List<Pair<Float, String>>> =
    when (band) {
        WifiBand.GHZ_2 ->
            2400f..2485f to (1..13).map { WifiMath.frequency(it, band).toFloat() to "$it" }
        WifiBand.GHZ_5 ->
            5160f..5895f to
                listOf(36, 52, 64, 100, 116, 132, 149, 165).map {
                    WifiMath.frequency(it, band).toFloat() to "$it"
                }
        WifiBand.GHZ_6 ->
            5945f..7125f to
                listOf(1, 33, 65, 97, 129, 161, 193, 225).map {
                    WifiMath.frequency(it, band).toFloat() to "$it"
                }
    }

@Composable
private fun ChannelPanel(snap: WifiSnapshot, band: WifiBand, colorOf: (AccessPoint) -> Color) {
    val points = snap.points.filter { it.band == band }
    val (range, marks) = ticks(band)
    Panel {
        Text("Pemakaian kanal ${band.label}", style = MaterialTheme.typography.titleMedium)
        Text(
            "Kubah yang bertumpuk berarti saling mengganggu.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(12.dp))
        if (points.isEmpty())
            EmptyState(
                Icons.Rounded.Wifi,
                "Tidak ada pemancar",
                "Tidak ada jaringan ${band.label} yang tertangkap.",
            )
        else
            ChannelChart(
                points.map {
                    ChannelShape(
                        it.title,
                        colorOf(it),
                        it.center - it.widthMhz / 2f,
                        it.center + it.widthMhz / 2f,
                        it.rssi,
                        it.connected,
                    )
                },
                range,
                marks,
                "Grafik ${points.size} pemancar pada ${band.label}",
            )
    }
}

@Composable
private fun TimePanel(snap: WifiSnapshot, band: WifiBand, colorOf: (AccessPoint) -> Color) {
    val points =
        snap.points
            .filter { it.band == band }
            .sortedWith(
                compareByDescending<AccessPoint> { it.connected }.thenByDescending { it.rssi }
            )
            .take(8)
    Panel {
        Text("Kekuatan dari waktu ke waktu", style = MaterialTheme.typography.titleMedium)
        Text(
            "Tiga menit terakhir, dalam dBm",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(12.dp))
        if (points.isEmpty())
            EmptyState(
                Icons.Rounded.Wifi,
                "Tidak ada pemancar",
                "Tidak ada jaringan ${band.label} yang tertangkap.",
            )
        else {
            LineChart(
                points.map { p ->
                    Series(
                        p.title,
                        colorOf(p),
                        snap.history[p.bssid].orEmpty().map { it?.toFloat() },
                        p.connected,
                    )
                },
                -100f..-20f,
                listOf(-90f, -70f, -50f, -30f),
                { it.toInt().toString() },
                "Kekuatan sinyal ${points.size} pemancar",
                height = 220.dp,
            )
            Spacer(Modifier.height(8.dp))
            points.forEach { p ->
                Row(
                    Modifier.fillMaxWidth().padding(vertical = 3.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.weight(1f)) { Legend(p.title.take(28), colorOf(p)) }
                    Text("${p.rssi} dBm", style = MaterialTheme.typography.labelMedium.tabular)
                }
            }
        }
    }
}

@Composable
private fun AdvicePanel(snap: WifiSnapshot, band: WifiBand) {
    val mine = snap.link?.bssid
    val scores = remember(snap.points, band, mine) { ChannelAdvisor.rate(snap.points, band, mine) }
    val best = remember(snap.points, band, mine) { ChannelAdvisor.best(snap.points, band, mine) }
    val current = snap.points.firstOrNull { it.connected && it.band == band }?.channel
    val status = LocalStatus.current
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (best.isNotEmpty())
            Panel {
                Text(
                    if (best.any { it.channel == current }) "Kanal $current sudah baik"
                    else "Pilih kanal ${best.first().channel}",
                    style = MaterialTheme.typography.titleLarge,
                )
                Text(
                    if (current == null)
                        "Paling sepi di ${band.label} saat ini. Ubah lewat halaman pengaturan router."
                    else if (best.any { it.channel == current })
                        "Tidak ada kanal ${band.label} yang jelas lebih sepi dari kanal router Anda."
                    else
                        "Router Anda memakai kanal $current. Pindahkan lewat halaman pengaturan router.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        Panel {
            scores.forEach { c ->
                val color =
                    if (c.score >= 70) status.success
                    else if (c.score >= 40) status.warning else MaterialTheme.colorScheme.error
                Row(
                    Modifier.fillMaxWidth().padding(vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        "${c.channel}",
                        Modifier.width(34.dp),
                        style = MaterialTheme.typography.titleSmall.tabular,
                        color =
                            if (c.channel == current) MaterialTheme.colorScheme.primary
                            else MaterialTheme.colorScheme.onSurface,
                    )
                    Column(Modifier.weight(1f)) {
                        Bar(c.score / 100f, color = color)
                        Text(
                            listOfNotNull(
                                    "${c.sharing} sekanal",
                                    if (c.overlapping > 0) "${c.overlapping} bertumpuk" else null,
                                    if (c.dfs) "radar (DFS)" else null,
                                )
                                .joinToString(" · "),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Text(
                        c.label,
                        Modifier.width(104.dp),
                        style = MaterialTheme.typography.labelMedium,
                        color = color,
                    )
                }
            }
        }
    }
}

private fun LanDevice.icon(): ImageVector =
    when (kind) {
        "Router" -> Icons.Rounded.Router
        "Kamera" -> Icons.Rounded.Videocam
        "Pencetak" -> Icons.Rounded.Print
        "TV atau Chromecast" -> Icons.Rounded.Tv
        "Komputer",
        "Peladen" -> Icons.Rounded.Computer
        "HP ini",
        "Ponsel",
        "Perangkat Apple" -> Icons.Rounded.PhoneAndroid
        else -> Icons.Rounded.Devices
    }

private fun LazyListScope.devices(
    lan: LanProgress?,
    onOpen: (LanDevice) -> Unit,
    onScan: () -> Unit,
) {
    val busy = lan != null && !lan.done
    item {
        Panel {
            Text("Siapa yang memakai Wi-Fi ini", style = MaterialTheme.typography.titleMedium)
            Text(
                "Mencari perangkat lain yang tersambung ke router yang sama.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(12.dp))
            if (busy) {
                Bar(lan.checked.toFloat() / lan.total.coerceAtLeast(1))
                Spacer(Modifier.height(8.dp))
            }
            PrimaryButton(
                if (busy) "${lan.checked} dari ${lan.total} alamat"
                else if (lan == null) "Cari perangkat" else "Cari lagi",
                onScan,
                Modifier.fillMaxWidth(),
                Icons.Rounded.Radar,
                busy = busy,
            )
        }
    }
    if (lan == null) return
    item { SectionTitle("${lan.devices.size} perangkat ditemukan") }
    items(lan.devices, key = { it.ip }) { d ->
        Panel(padding = 12.dp) {
            RowItem(
                d.name ?: d.kind,
                detail =
                    listOfNotNull(
                            d.ip,
                            if (d.name != null) d.kind else null,
                            d.latencyMs?.let { "${Formats.decimal(it, 0)} ms" },
                        )
                        .joinToString(" · "),
                icon = d.icon(),
                tone = if (d.self) Tone.SUCCESS else if (d.gateway) Tone.INFO else Tone.NEUTRAL,
                onClick = { onOpen(d) },
            )
        }
    }
    if (lan.done)
        item {
            Text(
                "Perangkat yang tidur atau memblokir permintaan mungkin tidak terlihat.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
}

@Composable
private fun DeviceSheet(d: LanDevice, onDismiss: () -> Unit) {
    val context = LocalContext.current
    Sheet(d.name ?: d.kind, onDismiss) {
        Column {
            Fact("Alamat IP", d.ip)
            Fact("Jenis", d.kind)
            Fact("Model", d.model)
            Fact("Waktu jawab", d.latencyMs?.let { "${Formats.decimal(it, 1)} ms" })
            Fact(
                "Layanan terbuka",
                d.ports
                    .joinToString("\n") { "$it ${Ports.names[it].orEmpty()}" }
                    .ifBlank { "Tidak ada yang terlihat" },
            )
        }
        if (80 in d.ports || 443 in d.ports)
            PrimaryButton(
                if (d.gateway) "Buka pengaturan router" else "Buka di peramban",
                {
                    context.openFirst(
                        Intent(
                            Intent.ACTION_VIEW,
                            android.net.Uri.parse(
                                (if (80 in d.ports) "http://" else "https://") + d.ip
                            ),
                        )
                    )
                },
                Modifier.fillMaxWidth(),
            )
        if (23 in d.ports)
            Notice(
                "Telnet terbuka",
                "Layanan ini mengirim sandi tanpa enkripsi. Matikan lewat pengaturan perangkatnya.",
                Icons.Rounded.Warning,
            )
    }
}

@Composable
private fun PointSheet(ap: AccessPoint, snap: WifiSnapshot, onDismiss: () -> Unit) {
    val findings = remember(ap, snap.points) { WifiAudit.check(ap, snap.points) }
    val score = WifiAudit.score(findings)
    val status = LocalStatus.current
    Sheet(ap.title, onDismiss) {
        LineChart(
            listOf(
                Series(
                    ap.title,
                    status.series[0],
                    snap.history[ap.bssid].orEmpty().map { it?.toFloat() },
                    true,
                )
            ),
            -100f..-20f,
            listOf(-90f, -60f, -30f),
            { it.toInt().toString() },
            "Kekuatan sinyal ${ap.title}",
            height = 130.dp,
            fill = true,
        )
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Keamanan", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            Pill(
                "$score dari 100",
                if (score >= 80) Tone.SUCCESS else if (score >= 50) Tone.WARNING else Tone.ERROR,
            )
        }
        Column {
            findings.forEach { f ->
                val (icon, tone) =
                    when (f.severity) {
                        Severity.GOOD -> Icons.Rounded.CheckCircle to Tone.SUCCESS
                        Severity.NOTE -> Icons.Rounded.Info to Tone.INFO
                        Severity.WARNING -> Icons.Rounded.Warning to Tone.WARNING
                        Severity.DANGER -> Icons.Rounded.Dangerous to Tone.ERROR
                    }
                RowItem(f.title, detail = f.detail, icon = icon, tone = tone)
            }
        }
        Column {
            Fact("Alamat MAC", ap.bssid)
            Fact("Merek", ap.vendor)
            Fact("Pita dan kanal", "${ap.band.label}, kanal ${ap.channel}")
            Fact("Lebar kanal", "${ap.widthMhz} MHz (${ap.span.first}–${ap.span.last})")
            Fact("Standar", ap.standard)
            Fact("Perkiraan jarak", "± ${Formats.meters(WifiMath.distance(ap.rssi, ap.frequency))}")
            Fact("Perangkat tersambung", ap.stations?.toString())
            Fact("Kepadatan kanal", ap.utilization?.let { "$it%" })
            Fact("Negara", ap.country)
            Fact("Kemampuan", ap.capabilities)
            if (ap.connected) {
                val net by graph.network.state.collectAsStateWithLifecycle()
                Fact("Alamat IP HP ini", net.ipv4)
                Fact("Gateway", net.gateway)
                Fact("DNS", net.dns.joinToString("\n"))
                val ip = net.ipv4
                val prefix = net.prefix
                if (ip != null && prefix != null)
                    Fact(
                        "Subnet",
                        Subnet(ip, prefix).let { "${it.maskText}, ${it.hostCount} alamat" },
                    )
            }
        }
    }
}

private fun csv(points: List<AccessPoint>) =
    Csv.table(
        listOf(
            "nama",
            "mac",
            "dbm",
            "mhz",
            "kanal",
            "lebar_mhz",
            "keamanan",
            "wps",
            "standar",
            "merek",
        ),
        points.map {
            listOf(
                it.ssid,
                it.bssid,
                it.rssi,
                it.frequency,
                it.channel,
                it.widthMhz,
                it.security.label,
                it.wps,
                it.standard,
                it.vendor,
            )
        },
    )
