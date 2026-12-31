package com.mandala.net.ui.speed

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.RemoveCircleOutline
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.TableView
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.speed.SpeedAdvice
import com.mandala.core.speed.SpeedResult
import com.mandala.core.text.Csv
import com.mandala.core.text.Formats
import com.mandala.net.data.SpeedPhase
import com.mandala.net.data.SpeedState
import com.mandala.net.graph
import com.mandala.net.platform.shareFile
import com.mandala.net.platform.shareText
import com.mandala.net.ui.components.BarHistory
import com.mandala.net.ui.components.ConfirmDialog
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.Fact
import com.mandala.net.ui.components.HeroPanel
import com.mandala.net.ui.components.LineChart
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Series
import com.mandala.net.ui.components.Sheet
import com.mandala.net.ui.components.SpeedGauge
import com.mandala.net.ui.components.Stat
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.phone.dayLabel
import com.mandala.net.ui.phone.timeLabel
import com.mandala.net.ui.theme.Brand
import com.mandala.net.ui.theme.LocalStatus
import com.mandala.net.ui.theme.tabular

private val DOWN = listOf(Brand.Mint, Color(0xFF26D5E4), Brand.Sky)
private val UP = listOf(Brand.Sky, Color(0xFF6A8BFA), Brand.Violet)

@Composable
fun SpeedScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val s by graph.speed.flow.collectAsStateWithLifecycle()
    val history by graph.speeds.flow.collectAsStateWithLifecycle()
    var host by rememberSaveable { mutableStateOf<String?>(null) }
    var choosing by remember { mutableStateOf(false) }
    var clearing by remember { mutableStateOf(false) }
    ListPage(
        "Tes kecepatan",
        onBack,
        actions = {
            s.result?.let { r ->
                IconButton({ context.shareText("Hasil tes kecepatan", shareable(r)) }) {
                    Icon(Icons.Rounded.Share, "Bagikan hasil")
                }
            }
        },
    ) {
        item { GaugeCard(s) { graph.speed.start(host) } }
        if (s.phase == SpeedPhase.FAILED)
            item {
                Notice(
                    "Tes tidak selesai",
                    s.problem.orEmpty(),
                    Icons.Rounded.ErrorOutline,
                    Tone.ERROR,
                    "Coba lagi",
                    { graph.speed.start(host) },
                )
            }
        s.result?.let { r ->
            item { Verdict(r) }
            item { Details(r, s) }
        }
        item {
            Panel(padding = 12.dp) {
                val chosen = s.servers.firstOrNull { it.host == host } ?: s.server
                RowItem(
                    "Server",
                    detail =
                        chosen?.let { "${it.place} · ${it.provider}" } ?: "Otomatis, yang terdekat",
                    icon = Icons.Rounded.Dns,
                    onClick = if (s.running || s.servers.isEmpty()) null else ({ choosing = true }),
                )
            }
        }
        item {
            SectionTitle("Riwayat", if (history.isEmpty()) null else "Hapus") { clearing = true }
        }
        if (history.isEmpty())
            item {
                EmptyState(
                    Icons.Rounded.History,
                    "Belum ada hasil",
                    "Setiap tes yang selesai disimpan di sini.",
                )
            }
        else {
            item { HistoryChart(history.map { it.value }.take(14).reversed()) }
            item {
                Panel(padding = 12.dp) {
                    history.take(15).forEach { h -> HistoryRow(h.value) }
                    RowItem(
                        "Ekspor semua ke CSV",
                        icon = Icons.Rounded.TableView,
                        tone = Tone.NEUTRAL,
                        onClick = {
                            context.shareFile(
                                "tes-kecepatan.csv",
                                "text/csv",
                                csv(history.map { it.value }),
                            )
                        },
                    )
                }
            }
        }
        item {
            Text(
                "Tes memakai NDT7 dari M-Lab, mesin yang sama dengan tes kecepatan di Google Penelusuran. M-Lab menerbitkan hasil tes beserta alamat IP sebagai data riset terbuka. Satu tes bisa memakai ratusan MB pada jaringan cepat.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(horizontal = 4.dp),
            )
        }
    }
    if (choosing)
        Sheet("Pilih server", { choosing = false }) {
            RowItem(
                "Otomatis",
                detail = "Server terdekat",
                chevron = false,
                onClick = {
                    host = null
                    choosing = false
                },
            )
            s.servers.forEach { v ->
                RowItem(
                    v.place,
                    detail = v.provider,
                    icon = Icons.Rounded.Dns,
                    tone = if (v.host == host) Tone.SUCCESS else Tone.NEUTRAL,
                    chevron = false,
                    onClick = {
                        host = v.host
                        choosing = false
                    },
                )
            }
        }
    if (clearing)
        ConfirmDialog(
            "Hapus riwayat tes?",
            "Semua hasil tes yang tersimpan dihapus.",
            "Hapus",
            graph.speeds::clear,
            { clearing = false },
            danger = true,
        )
}

@Composable
private fun GaugeCard(s: SpeedState, onStart: () -> Unit) {
    val upload = s.phase == SpeedPhase.UPLOAD
    val colors = if (upload) UP else DOWN
    HeroPanel {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            SpeedGauge(
                s.liveMbps,
                s.phase == SpeedPhase.DOWNLOAD || upload,
                colors,
                Modifier.widthIn(max = 380.dp).fillMaxWidth().aspectRatio(1.18f),
            )
            Column(
                Modifier.matchParentSize().padding(top = 16.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                when {
                    s.phase == SpeedPhase.DOWNLOAD || upload -> {
                        Spacer(Modifier.height(56.dp))
                        Text(
                            Formats.mbps(s.liveMbps),
                            style = MaterialTheme.typography.displayMedium.tabular,
                        )
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                if (upload) Icons.Rounded.ArrowUpward
                                else Icons.Rounded.ArrowDownward,
                                null,
                                Modifier.size(16.dp),
                                tint = colors.last(),
                            )
                            Text(
                                " Mbps",
                                style = MaterialTheme.typography.labelLarge,
                                color = Color.White.copy(alpha = 0.75f),
                            )
                        }
                    }
                    s.running ->
                        Text(
                            s.pingMs?.let { "${Formats.decimal(it, 0)} ms" } ?: "…",
                            style = MaterialTheme.typography.displaySmall.tabular,
                        )
                    else ->
                        StartButton(if (s.phase == SpeedPhase.IDLE) "MULAI" else "ULANGI", onStart)
                }
            }
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(
                s.phase.label,
                Modifier.weight(1f),
                style = MaterialTheme.typography.labelLarge,
                color = Color.White.copy(alpha = 0.8f),
            )
            if (s.running)
                IconButton(graph.speed::stop) {
                    Icon(Icons.Rounded.Close, "Batalkan tes", tint = Color.White)
                }
        }
        AnimatedVisibility(s.running) {
            LinearProgressIndicator(
                { s.progress },
                Modifier.fillMaxWidth().padding(bottom = 12.dp),
                color = colors.last(),
                trackColor = Color.White.copy(alpha = 0.10f),
            )
        }
        Row(Modifier.padding(top = 8.dp)) {
            Stat(
                "Unduh",
                s.downloadMbps?.let(Formats::mbps) ?: "–",
                Modifier.weight(1f),
                "Mbps",
                Icons.Rounded.ArrowDownward,
                Brand.Mint,
            )
            Stat(
                "Unggah",
                s.uploadMbps?.let(Formats::mbps) ?: "–",
                Modifier.weight(1f),
                "Mbps",
                Icons.Rounded.ArrowUpward,
                Brand.Violet,
            )
            Stat(
                "Ping",
                s.pingMs?.let { Formats.decimal(it, 0) } ?: "–",
                Modifier.weight(0.8f),
                "ms",
            )
        }
    }
}

@Composable
private fun StartButton(text: String, onClick: () -> Unit) {
    Box(
        Modifier.size(132.dp)
            .clip(CircleShape)
            .background(Brush.linearGradient(Brand.colors))
            .clickable(role = Role.Button, onClick = onClick)
            .padding(3.dp)
            .clip(CircleShape)
            .background(Brand.InkSoft),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, style = MaterialTheme.typography.titleLarge, color = Color.White)
    }
}

@Composable
private fun Verdict(r: SpeedResult) {
    val status = LocalStatus.current
    Panel {
        Text(SpeedAdvice.headline(r), style = MaterialTheme.typography.titleLarge)
        Spacer(Modifier.height(4.dp))
        Text(
            SpeedAdvice.detail(r),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(12.dp))
        SpeedAdvice.uses(r).forEach { u ->
            Row(
                Modifier.fillMaxWidth().padding(vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(
                    if (u.ready) Icons.Rounded.CheckCircle else Icons.Rounded.RemoveCircleOutline,
                    if (u.ready) "Lancar" else "Kurang",
                    Modifier.size(20.dp),
                    tint = if (u.ready) status.success else status.warning,
                )
                Text(u.title, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                if (!u.ready)
                    Text(
                        u.note,
                        Modifier.weight(1f),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.End,
                    )
            }
        }
    }
}

@Composable
private fun Details(r: SpeedResult, s: SpeedState) {
    val status = LocalStatus.current
    val top = (s.downloadTrace + s.uploadTrace).maxOrNull()?.coerceAtLeast(1f) ?: 1f
    Panel {
        Text("Rincian", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(10.dp))
        LineChart(
            listOf(
                Series("Unduh", status.series[0], s.downloadTrace, true),
                Series("Unggah", status.series[3], s.uploadTrace),
            ),
            0f..top * 1.1f,
            listOf(0f, top / 2, top),
            { Formats.mbps(it.toDouble()) },
            "Grafik kecepatan selama tes dalam Mbps",
            capacity = maxOf(s.downloadTrace.size, s.uploadTrace.size, 2),
            height = 140.dp,
            fill = true,
        )
        Row(
            Modifier.padding(vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Legend("Unduh", status.series[0])
            Legend("Unggah", status.series[3])
        }
        Fact("Ping", r.pingMs?.let { "${Formats.decimal(it, 1)} ms" })
        Fact("Jitter", r.jitterMs?.let { "${Formats.decimal(it, 1)} ms" })
        Fact("Ping saat jaringan penuh", r.loadedPingMs?.let { "${Formats.decimal(it, 0)} ms" })
        Fact("Antrean router", SpeedAdvice.bufferbloat(r))
        Fact("Paket dikirim ulang", r.lossPercent?.let { "${Formats.decimal(it, 2)}%" })
        Fact("Data terpakai", Formats.bytes(r.bytes))
        Fact("Jaringan", r.network)
        Fact("Server", r.server)
    }
}

@Composable
fun Legend(text: String, color: Color) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(color))
        Text(
            text,
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun HistoryChart(list: List<SpeedResult>) {
    val status = LocalStatus.current
    Panel {
        BarHistory(
            list.map { it.downloadMbps.toFloat() to it.uploadMbps.toFloat() },
            status.series[0],
            status.series[3],
            "Riwayat unduh dan unggah ${list.size} tes terakhir",
        )
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Legend("Unduh", status.series[0])
            Legend("Unggah", status.series[3])
            Text(
                "tertinggi ${Formats.mbps(list.maxOf { maxOf(it.downloadMbps, it.uploadMbps) })} Mbps",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun HistoryRow(r: SpeedResult) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Text(r.network, style = MaterialTheme.typography.titleSmall, maxLines = 1)
            Text(
                "${dayLabel(r.at)} ${timeLabel(r.at)}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(
                "↓ ${Formats.mbps(r.downloadMbps)}  ↑ ${Formats.mbps(r.uploadMbps)}",
                style = MaterialTheme.typography.titleSmall.tabular,
            )
            Text(
                "${r.pingMs?.let { Formats.decimal(it, 0) } ?: "–"} ms",
                style = MaterialTheme.typography.bodySmall.tabular,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

private fun shareable(r: SpeedResult) =
    "Tes kecepatan Mandala\nUnduh ${Formats.mbps(r.downloadMbps)} Mbps\nUnggah ${Formats.mbps(r.uploadMbps)} Mbps\nPing ${r.pingMs?.let { Formats.decimal(it, 0) } ?: "–"} ms\n${r.network}, server ${r.server}"

private fun csv(list: List<SpeedResult>) =
    Csv.table(
        listOf(
            "waktu",
            "unduh_mbps",
            "unggah_mbps",
            "ping_ms",
            "jitter_ms",
            "ping_penuh_ms",
            "kirim_ulang_persen",
            "jaringan",
            "server",
            "byte",
        ),
        list.map {
            listOf(
                java.time.Instant.ofEpochMilli(it.at),
                it.downloadMbps,
                it.uploadMbps,
                it.pingMs,
                it.jitterMs,
                it.loadedPingMs,
                it.lossPercent,
                it.network,
                it.server,
                it.bytes,
            )
        },
    )
