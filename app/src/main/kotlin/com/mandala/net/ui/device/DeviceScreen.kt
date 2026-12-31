package com.mandala.net.ui.device

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.BatteryFull
import androidx.compose.material.icons.rounded.Sensors
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Thermostat
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.mandala.core.text.Formats
import com.mandala.net.data.Battery
import com.mandala.net.data.CoreClock
import com.mandala.net.data.DeviceFacts
import com.mandala.net.data.DeviceLive
import com.mandala.net.graph
import com.mandala.net.platform.shareText
import com.mandala.net.ui.components.ArcMeter
import com.mandala.net.ui.components.Bar
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.Fact
import com.mandala.net.ui.components.HeroPanel
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.LoadingState
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Segments
import com.mandala.net.ui.components.Stat
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.theme.Brand
import com.mandala.net.ui.theme.tabular
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private enum class DeviceTab(val label: String) {
    LIVE("Langsung"),
    SPECS("Spesifikasi"),
    SENSORS("Sensor"),
}

@Composable
fun DeviceScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var tab by rememberSaveable { mutableStateOf(DeviceTab.LIVE) }
    val facts by
        produceState<DeviceFacts?>(null) {
            value = withContext(Dispatchers.IO) { graph.device.facts() }
        }
    val live by
        produceState<DeviceLive?>(null) {
            while (true) {
                value = withContext(Dispatchers.IO) { graph.device.live() }
                delay(1_500)
            }
        }
    ListPage(
        "Perangkat",
        onBack,
        actions = {
            IconButton({
                scope.launch {
                    val text = withContext(Dispatchers.IO) { graph.device.report() }
                    context.shareText("Laporan perangkat", text)
                }
            }) {
                Icon(Icons.Rounded.Share, "Bagikan laporan")
            }
        },
    ) {
        item { Segments(DeviceTab.entries, tab, { tab = it }, { it.label }) }
        when (tab) {
            DeviceTab.LIVE -> {
                val now = live
                if (now == null) item { LoadingState("Membaca perangkat") }
                else {
                    item { LiveHero(now) }
                    item { CoresPanel(now.cores) }
                    item { BatteryPanel(now.battery) }
                    item { HeatPanel(now) }
                }
            }
            DeviceTab.SPECS -> {
                val f = facts
                if (f == null) item { LoadingState("Membaca spesifikasi") }
                else
                    f.groups.forEach { (title, rows) ->
                        item(title) {
                            Column {
                                SectionTitle(title)
                                Panel {
                                    if (rows.isEmpty()) Text("Tidak tersedia")
                                    else rows.forEach { (k, v) -> Fact(k, v) }
                                }
                            }
                        }
                    }
            }
            DeviceTab.SENSORS -> {
                val list = facts?.sensors
                if (list == null) item { LoadingState("Membaca sensor") }
                else if (list.isEmpty())
                    item {
                        EmptyState(
                            Icons.Rounded.Sensors,
                            "Tidak ada sensor",
                            "HP ini tidak melaporkan sensor apa pun.",
                        )
                    }
                else {
                    item { SectionTitle("${list.size} sensor") }
                    item {
                        Panel(padding = 12.dp) {
                            list.forEach { s ->
                                RowItem(
                                    s.name,
                                    detail =
                                        "${s.type} · ${s.vendor} · ${Formats.decimal(s.milliamps.toDouble(), 2)} mA",
                                    icon = Icons.Rounded.Sensors,
                                    tone = Tone.NEUTRAL,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LiveHero(d: DeviceLive) {
    val ram = d.ramUsed.toFloat() / d.ramTotal.coerceAtLeast(1)
    HeroPanel {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Ring(ram, "${(ram * 100).toInt()}%", "RAM", Brand.Sky, Modifier.weight(1f))
            Ring(
                d.battery.percent / 100f,
                "${d.battery.percent}%",
                "Baterai",
                Brand.Mint,
                Modifier.weight(1f),
            )
        }
        Spacer(Modifier.height(16.dp))
        Row {
            Stat("RAM dipakai", Formats.bytes(d.ramUsed), Modifier.weight(1f))
            Stat(
                "Suhu baterai",
                d.battery.celsius?.let { Formats.decimal(it, 1) } ?: "–",
                Modifier.weight(1f),
                "°C",
            )
            Stat("Menyala", Formats.duration(d.uptimeSeconds), Modifier.weight(1f))
        }
    }
}

@Composable
private fun Ring(fraction: Float, value: String, label: String, color: Color, modifier: Modifier) {
    Box(modifier, contentAlignment = Alignment.Center) {
        ArcMeter(fraction, color, Modifier.size(112.dp), stroke = 9.dp)
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value, style = MaterialTheme.typography.titleLarge.tabular)
            Text(
                label,
                style = MaterialTheme.typography.labelSmall,
                color = Color.White.copy(alpha = 0.7f),
            )
        }
    }
}

@Composable
private fun CoresPanel(cores: List<CoreClock>) {
    Panel {
        Text("Kecepatan inti", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(6.dp))
        if (cores.all { it.khz == null })
            Text(
                "Android di HP ini menutup pembacaan kecepatan inti.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        else
            cores.forEach { c ->
                Column(Modifier.padding(vertical = 5.dp)) {
                    Row {
                        Text(
                            "Inti ${c.index + 1}",
                            Modifier.weight(1f),
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        Text(
                            c.khz?.let(Formats::hertz) ?: "Tidur",
                            style = MaterialTheme.typography.labelLarge.tabular,
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Bar(
                        if (c.khz != null && c.maxKhz != null) c.khz.toFloat() / c.maxKhz else 0f,
                        height = 6.dp,
                    )
                }
            }
    }
}

@Composable
private fun BatteryPanel(b: Battery) {
    Panel {
        RowItem(
            if (b.charging) "Mengisi dari ${b.source.lowercase()}" else "Memakai baterai",
            detail = "Kondisi: ${b.health}",
            icon = if (b.charging) Icons.Rounded.BatteryChargingFull else Icons.Rounded.BatteryFull,
            tone = Tone.SUCCESS,
        )
        Fact("Arus", b.milliamps?.let { "$it mA" })
        Fact("Tegangan", b.volts?.let { "${Formats.decimal(it, 2)} V" })
        Fact(
            "Daya",
            if (b.milliamps != null && b.volts != null)
                "${Formats.decimal(kotlin.math.abs(b.milliamps) * b.volts / 1000, 1)} W"
            else null,
        )
        Fact("Suhu", b.celsius?.let { "${Formats.decimal(it, 1)} °C" })
        Fact("Perkiraan kapasitas penuh", b.capacityMah?.let { "$it mAh" })
        Fact("Siklus pengisian", b.cycles?.toString())
        Fact("Teknologi", b.technology)
    }
}

@Composable
private fun HeatPanel(d: DeviceLive) {
    Panel {
        RowItem(
            "Status panas",
            detail = d.thermal ?: "Butuh Android 10 ke atas",
            icon = Icons.Rounded.Thermostat,
            tone = Tone.WARNING,
        )
        if (d.zones.isEmpty())
            Text(
                "HP ini menutup pembacaan suhu prosesor untuk aplikasi biasa.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        else d.zones.take(12).forEach { (name, c) -> Fact(name, "${Formats.decimal(c, 1)} °C") }
    }
}
