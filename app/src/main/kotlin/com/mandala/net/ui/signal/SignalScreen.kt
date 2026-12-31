package com.mandala.net.ui.signal

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AirplanemodeActive
import androidx.compose.material.icons.rounded.CellTower
import androidx.compose.material.icons.rounded.NetworkCheck
import androidx.compose.material.icons.rounded.SimCard
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.cell.CellQuality
import com.mandala.core.cell.Quality
import com.mandala.core.cell.Radio
import com.mandala.core.text.Formats
import com.mandala.net.data.CellSite
import com.mandala.net.data.SimSignal
import com.mandala.net.graph
import com.mandala.net.platform.Access
import com.mandala.net.platform.openWeb
import com.mandala.net.ui.LocalNavigator
import com.mandala.net.ui.Screen
import com.mandala.net.ui.components.AccessNotice
import com.mandala.net.ui.components.ArcMeter
import com.mandala.net.ui.components.Bar
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.Fact
import com.mandala.net.ui.components.HeroPanel
import com.mandala.net.ui.components.LineChart
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.Pill
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Segments
import com.mandala.net.ui.components.Series
import com.mandala.net.ui.components.SignalBars
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberMissing
import com.mandala.net.ui.home.DarkPill
import com.mandala.net.ui.home.color
import com.mandala.net.ui.theme.LocalStatus
import com.mandala.net.ui.theme.tabular
import com.mandala.net.ui.wifi.qualityTint

@Composable
fun SignalScreen(onBack: () -> Unit) {
    val nav = LocalNavigator.current
    val context = LocalContext.current
    val snap by graph.signal.state.collectAsStateWithLifecycle()
    var slot by rememberSaveable { mutableIntStateOf(-1) }
    val sim = snap.sims.firstOrNull { it.slot == slot } ?: snap.main
    val missing = rememberMissing(Access.PHONE, Access.LOCATION)
    ListPage("Sinyal seluler", onBack) {
        items(missing) { AccessNotice(it) }
        if (snap.airplane)
            item {
                Notice(
                    "Mode pesawat menyala",
                    "Matikan mode pesawat untuk melihat sinyal.",
                    Icons.Rounded.AirplanemodeActive,
                )
            }
        if (snap.allowed && snap.sims.isEmpty())
            item {
                EmptyState(
                    Icons.Rounded.SimCard,
                    "Tidak ada kartu SIM",
                    "Pasang kartu SIM atau aktifkan eSIM untuk melihat sinyal.",
                )
            }
        if (sim != null) {
            if (snap.sims.size > 1)
                item {
                    Segments(
                        snap.sims,
                        sim,
                        { slot = it.slot },
                        { "SIM ${it.slot + 1} · ${it.operator}" },
                    )
                }
            item { SimHero(sim) }
            item { HistoryPanel(snap.history[sim.slot].orEmpty()) }
            val cell = sim.serving
            if (cell != null) {
                item { MetersPanel(sim, cell) }
                item {
                    CellPanel(cell) {
                        val plmn = cell.plmn ?: return@CellPanel
                        context.openWeb(
                            "https://www.cellmapper.net/map?MCC=${plmn.take(3)}&MNC=${plmn.drop(3).toInt()}&type=${if (cell.radio == Radio.NR) "NR" else "LTE"}"
                        )
                    }
                }
            }
            item {
                Panel(padding = 12.dp) {
                    RowItem(
                        "Kunci jaringan",
                        detail = "Paksa HP memakai 4G atau 5G saja",
                        icon = Icons.Rounded.NetworkCheck,
                        tone = Tone.WARNING,
                        onClick = { nav.go(Screen.FORCE) },
                    )
                }
            }
        }
        if (snap.neighbors.isNotEmpty()) {
            item { SectionTitle("${snap.neighbors.size} menara lain yang terdengar") }
            item { Panel(padding = 12.dp) { snap.neighbors.take(20).forEach { NeighborRow(it) } } }
        }
    }
}

@Composable
private fun SimHero(sim: SimSignal) {
    val radio = sim.radio ?: Radio.LTE
    val quality = CellQuality.ofPower(radio, sim.dbm)
    HeroPanel {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            Box(Modifier.size(124.dp), contentAlignment = Alignment.Center) {
                ArcMeter(
                    sim.dbm?.let { CellQuality.fraction(radio, it) } ?: 0f,
                    quality.color(),
                    Modifier.size(124.dp),
                )
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        sim.dbm?.toString() ?: "–",
                        style = MaterialTheme.typography.headlineLarge.tabular,
                    )
                    Text(
                        "dBm",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.7f),
                    )
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    sim.operator.ifBlank { "Tanpa layanan" },
                    style = MaterialTheme.typography.titleLarge,
                )
                Text(
                    quality.label,
                    style = MaterialTheme.typography.titleSmall,
                    color = quality.color(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (sim.networkLabel.isNotBlank()) DarkPill(sim.networkLabel)
                    if (sim.dataSim) DarkPill("Data")
                    if (sim.roaming) DarkPill("Roaming", Color(0xFFF7C878))
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        Text(
            CellQuality.advice(quality, CellQuality.ofSinr(sim.serving?.sinr)),
            style = MaterialTheme.typography.bodyMedium,
            color = Color.White.copy(alpha = 0.8f),
        )
    }
}

@Composable
private fun HistoryPanel(history: List<Int?>) {
    val known = history.filterNotNull()
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                "Dua menit terakhir",
                Modifier.weight(1f),
                style = MaterialTheme.typography.titleMedium,
            )
            if (known.isNotEmpty())
                Text(
                    "${known.min()} sampai ${known.max()} dBm",
                    style = MaterialTheme.typography.labelMedium.tabular,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
        }
        Spacer(Modifier.height(10.dp))
        LineChart(
            listOf(
                Series("Sinyal", LocalStatus.current.series[0], history.map { it?.toFloat() }, true)
            ),
            -130f..-50f,
            listOf(-120f, -100f, -80f, -60f),
            { it.toInt().toString() },
            "Grafik kekuatan sinyal dalam dBm",
            height = 160.dp,
            fill = true,
        )
    }
}

@Composable
private fun Meter(label: String, value: String?, fraction: Float, quality: Quality, hint: String) {
    Column(Modifier.padding(vertical = 6.dp)) {
        Row {
            Text(label, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
            Text(
                value ?: "Tidak dilaporkan modem",
                style = MaterialTheme.typography.labelLarge.tabular,
                color =
                    if (value == null) MaterialTheme.colorScheme.outline else qualityTint(quality),
            )
        }
        Spacer(Modifier.height(6.dp))
        Bar(fraction, color = qualityTint(quality))
        Text(
            hint,
            Modifier.padding(top = 4.dp),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun MetersPanel(sim: SimSignal, cell: CellSite) {
    Panel {
        Text("Mutu sinyal", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(6.dp))
        val power = if (cell.radio == Radio.LTE || cell.radio == Radio.NR) "RSRP" else "RSSI"
        Meter(
            "Kekuatan ($power)",
            sim.dbm?.let { "$it dBm" },
            sim.dbm?.let { CellQuality.fraction(cell.radio, it) } ?: 0f,
            CellQuality.ofPower(cell.radio, sim.dbm),
            "Seberapa kuat sinyal yang sampai ke HP",
        )
        if (cell.radio == Radio.LTE || cell.radio == Radio.NR) {
            Meter(
                "Kejernihan (RSRQ)",
                cell.rsrq?.let { "$it dB" },
                cell.rsrq?.let { ((it + 20) / 17f).coerceIn(0f, 1f) } ?: 0f,
                CellQuality.ofRsrq(cell.rsrq),
                "Turun saat menara ramai",
            )
            Meter(
                "Sinyal banding derau (SINR)",
                cell.sinr?.let { "$it dB" },
                cell.sinr?.let { ((it + 5) / 35f).coerceIn(0f, 1f) } ?: 0f,
                CellQuality.ofSinr(cell.sinr),
                "Paling menentukan kecepatan internet",
            )
        }
    }
}

@Composable
private fun CellPanel(cell: CellSite, onMap: () -> Unit) {
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                "Menara yang dipakai",
                Modifier.weight(1f),
                style = MaterialTheme.typography.titleMedium,
            )
            Pill(cell.radio.label, Tone.INFO)
        }
        Spacer(Modifier.height(6.dp))
        val lte = cell.radio == Radio.LTE
        Fact("Band", cell.channel?.label)
        Fact("Frekuensi turun", cell.channel?.let { "${Formats.decimal(it.downlinkMhz, 1)} MHz" })
        Fact("Frekuensi naik", cell.channel?.uplinkMhz?.let { "${Formats.decimal(it, 1)} MHz" })
        Fact(
            if (lte) "EARFCN" else if (cell.radio == Radio.NR) "NR-ARFCN" else "ARFCN",
            cell.channelNumber?.toString(),
        )
        if (lte) Fact("Lebar kanal", cell.bandwidthKhz?.let { "${it / 1000} MHz" })
        Fact("Nomor menara", cell.tower?.first?.toString())
        Fact("Sektor", cell.tower?.second?.toString())
        Fact("Cell ID", cell.cellId?.toString())
        Fact(if (lte || cell.radio == Radio.NR) "PCI" else "Kode sel", cell.physicalId?.toString())
        Fact(if (lte || cell.radio == Radio.NR) "TAC" else "LAC", cell.area?.toString())
        Fact("Operator (PLMN)", cell.plmn)
        if (lte)
            Fact(
                "Perkiraan jarak",
                cell.distanceMeters?.let { "sampai ${Formats.meters(it + 78.0)}" },
            )
        if (cell.plmn != null)
            RowItem(
                "Lihat peta menara",
                detail = "Membuka CellMapper di peramban",
                icon = Icons.Rounded.CellTower,
                onClick = onMap,
            )
    }
}

@Composable
private fun NeighborRow(cell: CellSite) {
    val q = CellQuality.ofPower(cell.radio, cell.dbm)
    Row(
        Modifier.fillMaxWidth().padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SignalBars(q.bars, qualityTint(q), Modifier.size(24.dp, 18.dp))
        Column(Modifier.weight(1f)) {
            Text(
                "${cell.radio.short} ${cell.channel?.band.orEmpty()}".trim(),
                style = MaterialTheme.typography.titleSmall,
            )
            Text(
                "Sel ${cell.physicalId ?: "–"} · kanal ${cell.channelNumber ?: "–"}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Text(
            cell.dbm?.let { "$it dBm" } ?: "–",
            style = MaterialTheme.typography.labelLarge.tabular,
            color = qualityTint(q),
        )
    }
}
