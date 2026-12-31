package com.mandala.net.ui.guard

import android.app.TimePickerDialog
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.phone.BlockAction
import com.mandala.core.phone.BlockMode
import com.mandala.core.phone.CallRules
import com.mandala.core.phone.NumberRule
import com.mandala.core.phone.Numbers
import com.mandala.net.data.CallHistory
import com.mandala.net.graph
import com.mandala.net.platform.Access
import com.mandala.net.platform.Special
import com.mandala.net.ui.components.AccessNotice
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.InputDialog
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.NumberSlider
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.Pill
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SecondaryButton
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Segments
import com.mandala.net.ui.components.SwitchItem
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberDialerRequest
import com.mandala.net.ui.components.rememberResumeCount
import com.mandala.net.ui.phone.CallSheet
import com.mandala.net.ui.phone.dayLabel
import com.mandala.net.ui.phone.timeLabel

private enum class GuardTab(val label: String) {
    RULES("Aturan"),
    LISTS("Daftar"),
    LOG("Riwayat"),
}

@Composable
fun GuardScreen(onBack: () -> Unit) {
    var tab by rememberSaveable { mutableStateOf(GuardTab.RULES) }
    val rules by graph.settings.callRules.flow.collectAsStateWithLifecycle()
    val log by graph.blockedCalls.flow.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val resumed = rememberResumeCount()
    val dialer = rememberDialerRequest { resumed.intValue++ }
    val isDefault = remember(resumed.intValue) { Special.isDefaultDialer(context) }
    var opened by remember { mutableStateOf<Pair<String, String?>?>(null) }
    val edit: ((CallRules) -> CallRules) -> Unit = graph.settings.callRules::update

    ListPage("Blokir panggilan", onBack) {
        item { Segments(GuardTab.entries, tab, { tab = it }, { it.label }) }
        if (!isDefault)
            item {
                Notice(
                    "Penyaring belum aktif",
                    "Android hanya mengizinkan aplikasi Telepon default menolak panggilan.",
                    Icons.Rounded.Phone,
                    action = "Aktifkan",
                    onAction = dialer,
                )
            }
        when (tab) {
            GuardTab.RULES -> {
                item { ModeCard(rules, edit) }
                if (rules.mode == BlockMode.UNKNOWN) item { AccessNotice(Access.CONTACTS) }
                item { ActionCard(rules, edit) }
                item { ScheduleCard(rules, edit) }
            }
            GuardTab.LISTS -> {
                item {
                    NumberList(
                        "Diblokir",
                        "Berlaku kapan pun, tidak mengikuti jadwal. Tulis 0812* untuk memblokir semua nomor berawalan 0812.",
                        rules.blocked,
                        { r ->
                            edit {
                                it.copy(
                                    blocked = it.blocked + r,
                                    mode =
                                        if (it.mode == BlockMode.OFF) BlockMode.LIST_ONLY
                                        else it.mode,
                                )
                            }
                            if (!r.prefix) CallHistory.blockInSystem(context, r.pattern)
                        },
                        { r ->
                            edit { it.copy(blocked = it.blocked - r) }
                            if (!r.prefix) CallHistory.unblockInSystem(context, r.pattern)
                        },
                    )
                }
                item {
                    NumberList(
                        "Pengecualian",
                        "Selalu boleh masuk walaupun aturan lain memblokirnya.",
                        rules.allowed,
                        { r -> edit { it.copy(allowed = it.allowed + r) } },
                        { r -> edit { it.copy(allowed = it.allowed - r) } },
                    )
                }
            }
            GuardTab.LOG -> {
                if (log.isEmpty())
                    item {
                        EmptyState(
                            Icons.Rounded.Shield,
                            "Belum ada yang diblokir",
                            "Panggilan yang ditolak atau dibisukan tampil di sini.",
                        )
                    }
                else
                    item {
                        SectionTitle("${log.size} panggilan", "Hapus", graph.blockedCalls::clear)
                    }
                log.forEach { r ->
                    item(r.id) {
                        val v = r.value
                        Panel(padding = 12.dp) {
                            RowItem(
                                v.name.ifBlank {
                                    if (v.number.isBlank()) "Nomor disembunyikan"
                                    else Numbers.pretty(v.number)
                                },
                                detail = "${dayLabel(r.at)} ${timeLabel(r.at)} · ${v.reason}",
                                icon = Icons.Rounded.Block,
                                tone = Tone.ERROR,
                                chevron = false,
                                onClick =
                                    if (v.number.isBlank()) null
                                    else ({ opened = v.number to v.name.ifBlank { null } }),
                                trailing = { Pill(if (v.silenced) "Dibisukan" else "Ditolak") },
                            )
                        }
                    }
                }
            }
        }
    }
    opened?.let { (number, name) -> CallSheet(name, number, null, { opened = null }) }
}

@Composable
private fun ModeCard(rules: CallRules, edit: ((CallRules) -> CallRules) -> Unit) {
    Panel {
        Text("Yang diblokir", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(6.dp))
        BlockMode.entries.forEach { mode ->
            Row(
                Modifier.fillMaxWidth().selectable(rules.mode == mode, role = Role.RadioButton) {
                    edit { it.copy(mode = mode) }
                },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                RadioButton(rules.mode == mode, null, Modifier.padding(end = 14.dp))
                Column(Modifier.weight(1f)) {
                    RowItem(mode.label, detail = mode.detail)
                }
            }
        }
        SwitchItem(
            "Tolak nomor tersembunyi",
            rules.blockHidden,
            { v -> edit { it.copy(blockHidden = v) } },
            "Penelepon yang menyembunyikan nomornya",
        )
    }
}

@Composable
private fun ActionCard(rules: CallRules, edit: ((CallRules) -> CallRules) -> Unit) {
    Panel {
        Text("Tindakan", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(10.dp))
        Segments(
            BlockAction.entries,
            rules.action,
            { v -> edit { it.copy(action = v) } },
            { it.label },
        )
        Spacer(Modifier.height(6.dp))
        Text(
            if (rules.action == BlockAction.REJECT) "Penelepon langsung mendengar nada sibuk."
            else
                "HP tidak berdering, tetapi panggilannya tetap tampil dan bisa dijawab. Butuh Android 10 ke atas.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(10.dp))
        NumberSlider(
            "Loloskan panggilan berulang",
            rules.repeatMinutes,
            { v -> edit { it.copy(repeatMinutes = v) } },
            0..30,
            { if (it == 0) "Mati" else "$it menit" },
            "Nomor yang sama menelepon lagi dalam waktu ini dianggap penting",
        )
        SwitchItem("Beri tahu saat memblokir", rules.notify, { v -> edit { it.copy(notify = v) } })
    }
    if (rules.repeatMinutes > 0) AccessNotice(Access.CALL_LOG)
}

private fun clock(minute: Int) = "%02d.%02d".format(minute / 60, minute % 60)

@Composable
private fun ScheduleCard(rules: CallRules, edit: ((CallRules) -> CallRules) -> Unit) {
    val context = LocalContext.current
    fun pick(now: Int, done: (Int) -> Unit) =
        TimePickerDialog(context, { _, h, m -> done(h * 60 + m) }, now / 60, now % 60, true).show()
    Panel {
        SwitchItem(
            "Pakai jadwal",
            rules.scheduleOn,
            { v -> edit { it.copy(scheduleOn = v) } },
            "Di luar jam ini hanya daftar blokir yang berlaku",
        )
        if (rules.scheduleOn)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SecondaryButton(
                    "Mulai ${clock(rules.startMinute)}",
                    { pick(rules.startMinute) { v -> edit { it.copy(startMinute = v) } } },
                    Modifier.weight(1f),
                )
                SecondaryButton(
                    "Selesai ${clock(rules.endMinute)}",
                    { pick(rules.endMinute) { v -> edit { it.copy(endMinute = v) } } },
                    Modifier.weight(1f),
                )
            }
    }
}

@Composable
private fun NumberList(
    title: String,
    detail: String,
    list: List<NumberRule>,
    onAdd: (NumberRule) -> Unit,
    onRemove: (NumberRule) -> Unit,
) {
    var adding by remember { mutableStateOf(false) }
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            IconButton({ adding = true }) { Icon(Icons.Rounded.Add, "Tambah ke $title") }
        }
        Text(
            detail,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        list.forEach { r ->
            RowItem(
                r.label.ifBlank {
                    if (r.prefix) "Awalan ${r.pattern.trimEnd('*')}" else Numbers.pretty(r.pattern)
                },
                detail = if (r.label.isBlank()) null else Numbers.pretty(r.pattern),
                trailing = {
                    IconButton({ onRemove(r) }) { Icon(Icons.Rounded.Close, "Hapus ${r.pattern}") }
                },
            )
        }
    }
    if (adding)
        InputDialog(
            "Tambah nomor",
            "Nomor atau awalan*",
            "Tambah",
            { onAdd(NumberRule(it)) },
            { adding = false },
            keyboard = KeyboardType.Phone,
            check = { v ->
                if (v.count(Char::isDigit) < 3) "Tulis sedikitnya tiga angka"
                else if (list.any { it.pattern == v.trim() }) "Sudah ada di daftar" else null
            },
        )
}
