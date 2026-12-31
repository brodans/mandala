package com.mandala.net.ui.firewall

import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.BedtimeOff
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.SignalCellularAlt
import androidx.compose.material.icons.rounded.VpnLock
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.firewall.AppRule
import com.mandala.core.firewall.FirewallProfile
import com.mandala.core.firewall.Link
import com.mandala.core.text.Csv
import com.mandala.core.text.Formats
import com.mandala.net.data.AppEntry
import com.mandala.net.graph
import com.mandala.net.platform.openFirst
import com.mandala.net.platform.shareFile
import com.mandala.net.service.FirewallService
import com.mandala.net.service.FirewallView
import com.mandala.net.ui.LocalMessenger
import com.mandala.net.ui.components.Chips
import com.mandala.net.ui.components.ConfirmDialog
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.HeroPanel
import com.mandala.net.ui.components.IconBadge
import com.mandala.net.ui.components.InputDialog
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.LoadingState
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.Pill
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SearchField
import com.mandala.net.ui.components.SecondaryButton
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Segments
import com.mandala.net.ui.components.Stat
import com.mandala.net.ui.components.SwitchItem
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberVpnRequest
import com.mandala.net.ui.phone.dayLabel
import com.mandala.net.ui.phone.timeLabel

private enum class FirewallTab(val label: String) {
    APPS("Aplikasi"),
    ACTIVITY("Aktivitas"),
    PROFILES("Profil"),
}

@Composable
fun FirewallScreen(onBack: () -> Unit) {
    val messenger = LocalMessenger.current
    val context = LocalContext.current
    val view by graph.firewall.flow.collectAsStateWithLifecycle()
    val on by graph.settings.firewallOn.flow.collectAsStateWithLifecycle()
    val profiles by graph.settings.firewallProfiles.flow.collectAsStateWithLifecycle()
    val index by graph.settings.firewallProfile.flow.collectAsStateWithLifecycle()
    val showSystem by graph.settings.firewallShowSystem.flow.collectAsStateWithLifecycle()
    val apps by graph.apps.all.collectAsStateWithLifecycle()
    val traffic by graph.blockedTraffic.flow.collectAsStateWithLifecycle()
    val profile = profiles.getOrNull(index) ?: profiles.first()
    var tab by rememberSaveable { mutableStateOf(FirewallTab.APPS) }
    var query by rememberSaveable { mutableStateOf("") }
    val request = rememberVpnRequest { messenger.show("Izin VPN dibutuhkan firewall") }

    val shown =
        remember(apps, query, showSystem, profile.rules.keys) {
            apps
                .orEmpty()
                .filter { showSystem || !it.system || it.packageName in profile.rules }
                .filter {
                    query.isBlank() ||
                        it.label.contains(query, true) ||
                        it.packageName.contains(query, true)
                }
        }

    ListPage("Firewall", onBack) {
        item {
            FirewallHero(view, on) { want ->
                if (want) request { graph.firewall.start() } else graph.firewall.stop()
            }
        }
        view.problem?.let { p ->
            item { Notice("Firewall tidak menyala", p, Icons.Rounded.ErrorOutline, Tone.ERROR) }
        }
        if (view.pausedByVpn)
            item {
                Notice(
                    "Dijeda selama VPN menyala",
                    "Android hanya mengizinkan satu VPN. Firewall menyala lagi begitu VPN diputus.",
                    Icons.Rounded.VpnLock,
                    Tone.INFO,
                )
            }
        item { Segments(FirewallTab.entries, tab, { tab = it }, { it.label }) }
        when (tab) {
            FirewallTab.APPS -> {
                item { SearchField(query, { query = it }, "Cari aplikasi") }
                item { ToolsCard(profile, shown) }
                if (apps == null) item { LoadingState("Memuat aplikasi") }
                else if (shown.isEmpty())
                    item {
                        EmptyState(
                            Icons.Rounded.Security,
                            "Tidak ada aplikasi",
                            "Coba kata lain atau tampilkan aplikasi sistem.",
                        )
                    }
                items(shown, key = { it.packageName }) { app -> RuleRow(app, profile, view) }
            }
            FirewallTab.ACTIVITY -> {
                if (view.perApp.isNotEmpty()) {
                    item { SectionTitle("Sejak firewall menyala") }
                    item {
                        Panel(padding = 12.dp) {
                            view.perApp.entries
                                .sortedByDescending { it.value.packets }
                                .take(12)
                                .forEach { (name, n) ->
                                    TrafficRow(
                                        name,
                                        n.last,
                                        "${Formats.whole(n.packets.toLong())} paket",
                                        Formats.bytes(n.bytes),
                                    )
                                }
                        }
                    }
                }
                item {
                    SectionTitle(
                        "Catatan",
                        if (traffic.isEmpty()) null else "Hapus",
                        graph.blockedTraffic::clear,
                    )
                }
                if (traffic.isEmpty())
                    item {
                        EmptyState(
                            Icons.Rounded.Shield,
                            "Belum ada yang ditahan",
                            "Percobaan akses internet dari aplikasi yang diblokir tampil di sini.",
                        )
                    }
                else {
                    item {
                        Panel(padding = 12.dp) {
                            traffic.take(80).forEach { r ->
                                TrafficRow(
                                    r.value.app,
                                    r.value.target,
                                    "${dayLabel(r.at)} ${timeLabel(r.at)}",
                                    "${r.value.packets}× ${r.value.protocol}",
                                )
                            }
                        }
                    }
                    item {
                        Panel(padding = 12.dp) {
                            RowItem(
                                "Ekspor ke CSV",
                                onClick = {
                                    context.shareFile(
                                        "firewall.csv",
                                        "text/csv",
                                        Csv.table(
                                            listOf(
                                                "waktu",
                                                "aplikasi",
                                                "tujuan",
                                                "protokol",
                                                "paket",
                                                "byte",
                                            ),
                                            traffic.map {
                                                listOf(
                                                    java.time.Instant.ofEpochMilli(it.at),
                                                    it.value.app,
                                                    it.value.target,
                                                    it.value.protocol,
                                                    it.value.packets,
                                                    it.value.bytes,
                                                )
                                            },
                                        ),
                                    )
                                },
                            )
                        }
                    }
                }
            }
            FirewallTab.PROFILES -> {
                item { ProfilesCard(profiles, index) }
                item {
                    Panel(padding = 12.dp) {
                        RowItem(
                            "Nyalakan sejak HP hidup",
                            detail =
                                "Pilih Mandala lalu aktifkan VPN selalu aktif di Setelan Android",
                            icon = Icons.Rounded.VpnLock,
                            onClick = { context.openFirst(Intent(Settings.ACTION_VPN_SETTINGS)) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun FirewallHero(view: FirewallView, on: Boolean, onToggle: (Boolean) -> Unit) {
    val lock by graph.settings.firewallLockdown.flow.collectAsStateWithLifecycle()
    HeroPanel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(
                    when {
                        view.pausedByVpn -> "Dijeda"
                        view.running && view.lockdown -> "Internet dikunci"
                        view.running -> "Melindungi"
                        else -> "Firewall mati"
                    },
                    style = MaterialTheme.typography.headlineSmall,
                )
                Text(
                    if (view.running)
                        "Aturan ${if (view.link == Link.MOBILE) "data seluler" else if (view.link == Link.WIFI) "Wi-Fi" else "jaringan"} sedang berlaku"
                    else "Aplikasi bebas memakai internet",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Color.White.copy(alpha = 0.75f),
                )
            }
            Switch(on, onToggle)
        }
        Spacer(Modifier.height(16.dp))
        Row {
            Stat("Diblokir", view.blockedApps.size.toString(), Modifier.weight(1f), "aplikasi")
            Stat("Ditahan", Formats.whole(view.packets.toLong()), Modifier.weight(1f), "paket")
            Stat("Dihemat", Formats.bytes(view.bytes), Modifier.weight(1f))
        }
        Spacer(Modifier.height(12.dp))
        Row(
            Modifier.fillMaxWidth()
                .clip(MaterialTheme.shapes.medium)
                .clickable(enabled = on) { graph.settings.firewallLockdown.value = !lock }
                .padding(vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(Icons.Rounded.Lock, null, Modifier.size(20.dp))
            Column(Modifier.weight(1f)) {
                Text("Kunci semua", style = MaterialTheme.typography.titleSmall)
                Text(
                    "Semua aplikasi kehilangan internet",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color.White.copy(alpha = 0.7f),
                )
            }
            Switch(lock, null, enabled = on)
        }
    }
}

@Composable
private fun ToolsCard(profile: FirewallProfile, shown: List<AppEntry>) {
    val showSystem by graph.settings.firewallShowSystem.flow.collectAsStateWithLifecycle()
    var confirm by remember { mutableStateOf<Boolean?>(null) }
    Panel(padding = 12.dp) {
        SwitchItem(
            "Hanya izinkan yang dipilih",
            profile.allowOnly,
            { v -> graph.settings.changeProfile { it.copy(allowOnly = v) } },
            if (profile.allowOnly)
                "Ikon berwarna berarti diizinkan. Notifikasi aplikasi lain bisa terlambat"
            else "Kebalikan dari memblokir satu per satu",
        )
        if (!profile.allowOnly)
            SwitchItem(
                "Blokir aplikasi baru",
                profile.blockNew,
                { v -> graph.settings.changeProfile { it.copy(blockNew = v) } },
                "Aplikasi yang baru dipasang langsung ditahan",
            )
        SwitchItem(
            "Tampilkan aplikasi sistem",
            showSystem,
            { graph.settings.firewallShowSystem.value = it },
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton("Pilih semua", { confirm = true }, Modifier.weight(1f))
            SecondaryButton("Kosongkan", { confirm = false }, Modifier.weight(1f))
        }
    }
    confirm?.let { all ->
        ConfirmDialog(
            if (all) "Pilih ${shown.size} aplikasi?" else "Kosongkan semua aturan?",
            if (all) "Semua aplikasi yang tampil ditandai untuk Wi-Fi dan data seluler."
            else "Semua tanda pada profil ${profile.name} dihapus.",
            if (all) "Pilih semua" else "Kosongkan",
            {
                graph.settings.changeProfile { p ->
                    p.copy(
                        rules =
                            if (all)
                                p.rules + shown.associate { it.packageName to AppRule(true, true) }
                            else emptyMap()
                    )
                }
            },
            { confirm = null },
            danger = !all,
        )
    }
}

@Composable
fun AppRow(
    app: AppEntry,
    onClick: (() -> Unit)? = null,
    detail: String? = null,
    trailing: @Composable () -> Unit,
) {
    Row(
        Modifier.fillMaxWidth()
            .clip(MaterialTheme.shapes.medium)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .heightIn(min = 60.dp)
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        AppIcon(app.packageName)
        Column(Modifier.weight(1f)) {
            Text(
                app.label,
                style = MaterialTheme.typography.titleSmall,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                detail ?: app.packageName,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        trailing()
    }
}

@Composable
private fun RuleRow(app: AppEntry, profile: FirewallProfile, view: FirewallView) {
    val rule = profile.rules[app.packageName] ?: AppRule()
    fun set(next: AppRule) =
        graph.settings.changeProfile { p ->
            p.copy(
                rules =
                    if (next == AppRule()) p.rules - app.packageName
                    else p.rules + (app.packageName to next)
            )
        }
    val held = view.perApp[app.packageName]
    Panel(padding = 10.dp) {
        AppRow(app, detail = held?.let { "${Formats.whole(it.packets.toLong())} paket ditahan" }) {
            val verb = if (profile.allowOnly) "Izinkan" else "Blokir"
            RuleToggle(
                Icons.Rounded.Wifi,
                "$verb Wi-Fi untuk ${app.label}",
                rule.wifi,
                profile.allowOnly,
            ) {
                set(rule.copy(wifi = it))
            }
            RuleToggle(
                Icons.Rounded.SignalCellularAlt,
                "$verb data seluler untuk ${app.label}",
                rule.mobile,
                profile.allowOnly,
            ) {
                set(rule.copy(mobile = it))
            }
            if (!profile.allowOnly)
                RuleToggle(
                    Icons.Rounded.BedtimeOff,
                    "Blokir ${app.label} saat layar mati",
                    rule.background,
                    false,
                ) {
                    set(rule.copy(background = it))
                }
        }
    }
}

@Composable
private fun RuleToggle(
    icon: ImageVector,
    label: String,
    on: Boolean,
    allow: Boolean,
    onChange: (Boolean) -> Unit,
) {
    val tone = if (allow) Tone.SUCCESS else Tone.ERROR
    IconToggleButton(on, onChange) {
        Icon(
            icon,
            label,
            Modifier.clip(MaterialTheme.shapes.small)
                .then(if (on) Modifier.background(tone.background) else Modifier)
                .padding(8.dp)
                .size(20.dp),
            tint = if (on) tone.foreground else MaterialTheme.colorScheme.outline,
        )
    }
}

@Composable
private fun TrafficRow(packageName: String, target: String, first: String, second: String) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        when (packageName) {
            FirewallService.NAMES -> IconBadge(Icons.Rounded.Dns, Tone.NEUTRAL, 34.dp)
            FirewallService.UNKNOWN -> IconBadge(Icons.Rounded.Block, Tone.NEUTRAL, 34.dp)
            else -> AppIcon(packageName, 34.dp)
        }
        Column(Modifier.weight(1f)) {
            Text(
                when (packageName) {
                    FirewallService.NAMES -> "Permintaan nama situs"
                    FirewallService.UNKNOWN -> "Aplikasi tidak dikenali"
                    else -> remember(packageName) { graph.apps.label(packageName) }
                },
                style = MaterialTheme.typography.titleSmall,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                target,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(first, style = MaterialTheme.typography.labelMedium)
            Text(
                second,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun ProfilesCard(profiles: List<FirewallProfile>, index: Int) {
    var adding by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf(false) }
    val s = graph.settings
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Profil aturan", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            IconButton({ adding = true }) { Icon(Icons.Rounded.Add, "Tambah profil") }
            if (profiles.size > 1)
                IconButton({ removing = true }) { Icon(Icons.Rounded.Delete, "Hapus profil ini") }
        }
        Text(
            "Simpan beberapa susunan aturan, misalnya untuk kerja dan malam hari.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(10.dp))
        Chips(
            profiles.indices.toList(),
            index,
            { s.firewallProfile.value = it },
            { profiles[it].name },
        )
        Spacer(Modifier.height(10.dp))
        Pill("${profiles.getOrElse(index) { profiles.first() }.rules.size} aturan")
    }
    if (adding)
        InputDialog(
            "Profil baru",
            "Nama profil",
            "Buat",
            { name ->
                s.firewallProfiles.update { it + s.currentProfile.copy(name = name) }
                s.firewallProfile.value = s.firewallProfiles.value.lastIndex
            },
            { adding = false },
            detail = "Aturan dari profil yang aktif ikut disalin.",
        )
    if (removing)
        ConfirmDialog(
            "Hapus profil ini?",
            "Semua aturannya ikut terhapus.",
            "Hapus",
            {
                s.firewallProfile.value = 0
                s.firewallProfiles.update { l -> l.filterIndexed { i, _ -> i != index } }
            },
            { removing = false },
            danger = true,
        )
}
