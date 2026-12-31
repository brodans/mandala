package com.mandala.net.ui.more

import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CellTower
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.TaskAlt
import androidx.compose.material.icons.rounded.VpnLock
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.text.Csv
import com.mandala.net.data.EventKind
import com.mandala.net.graph
import com.mandala.net.platform.shareFile
import com.mandala.net.ui.components.Chips
import com.mandala.net.ui.components.ConfirmDialog
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SearchField
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.phone.dayLabel
import com.mandala.net.ui.phone.timeLabel

private fun EventKind.icon(): ImageVector =
    when (this) {
        EventKind.PHONE -> Icons.Rounded.Phone
        EventKind.REDIAL -> Icons.Rounded.Repeat
        EventKind.NETWORK -> Icons.Rounded.CellTower
        EventKind.VPN -> Icons.Rounded.VpnLock
        EventKind.FIREWALL -> Icons.Rounded.Security
        EventKind.LOCATION -> Icons.Rounded.Place
        EventKind.SYSTEM -> Icons.Rounded.Info
    }

@Composable
fun LogsScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val events by graph.events.flow.collectAsStateWithLifecycle()
    var kind by rememberSaveable { mutableStateOf<EventKind?>(null) }
    var query by rememberSaveable { mutableStateOf("") }
    var clearing by remember { mutableStateOf(false) }
    val shown = events.filter {
        (kind == null || it.value.kind == kind) &&
            (query.isBlank() || "${it.value.title} ${it.value.detail}".contains(query, true))
    }
    ListPage(
        "Catatan",
        onBack,
        actions = {
            IconButton(
                {
                    context.shareFile(
                        "catatan-mandala.csv",
                        "text/csv",
                        Csv.table(
                            listOf("waktu", "jenis", "kejadian", "rincian"),
                            shown.map {
                                listOf(
                                    java.time.Instant.ofEpochMilli(it.at),
                                    it.value.kind.label,
                                    it.value.title,
                                    it.value.detail,
                                )
                            },
                        ),
                    )
                },
                enabled = shown.isNotEmpty(),
            ) {
                Icon(Icons.Rounded.Share, "Ekspor catatan")
            }
            IconButton({ clearing = true }, enabled = events.isNotEmpty()) {
                Icon(Icons.Rounded.DeleteSweep, "Hapus semua catatan")
            }
        },
    ) {
        item { SearchField(query, { query = it }, "Cari kejadian") }
        item {
            Chips(
                listOf<EventKind?>(null) + EventKind.entries,
                kind,
                { kind = it },
                { it?.label ?: "Semua" },
            )
        }
        if (shown.isEmpty())
            item {
                EmptyState(
                    Icons.Rounded.TaskAlt,
                    "Tidak ada catatan",
                    "Kejadian penting dari semua fitur tampil di sini.",
                )
            }
        shown
            .groupBy { dayLabel(it.at) }
            .forEach { (day, list) ->
                item(day) { SectionTitle(day) }
                items(list, key = { it.id }) { e ->
                    RowItem(
                        e.value.title,
                        detail = e.value.detail.ifBlank { null },
                        icon = e.value.kind.icon(),
                        tone = if (e.value.problem) Tone.ERROR else Tone.NEUTRAL,
                        trailing = {
                            Text(
                                timeLabel(e.at),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        },
                    )
                }
            }
    }
    if (clearing)
        ConfirmDialog(
            "Hapus semua catatan?",
            "Riwayat tes, panggilan diblokir, dan telepon ulang tidak ikut terhapus.",
            "Hapus",
            graph.events::clear,
            { clearing = false },
            danger = true,
        )
}
