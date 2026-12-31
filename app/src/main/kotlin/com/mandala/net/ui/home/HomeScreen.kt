package com.mandala.net.ui.home

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AirplanemodeActive
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.cell.CellQuality
import com.mandala.core.cell.Quality
import com.mandala.core.cell.Radio
import com.mandala.core.firewall.Link
import com.mandala.core.text.Formats
import com.mandala.net.BuildConfig
import com.mandala.net.R
import com.mandala.net.graph
import com.mandala.net.platform.Access
import com.mandala.net.platform.Special
import com.mandala.net.service.VpnStatus
import com.mandala.net.ui.LocalNavigator
import com.mandala.net.ui.Screen
import com.mandala.net.ui.components.AccessNotice
import com.mandala.net.ui.components.ArcMeter
import com.mandala.net.ui.components.CardList
import com.mandala.net.ui.components.HeroPanel
import com.mandala.net.ui.components.IconBadge
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.Pill
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Stat
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberDialerRequest
import com.mandala.net.ui.components.rememberMissing
import com.mandala.net.ui.components.rememberResumeCount
import com.mandala.net.ui.rememberNow
import com.mandala.net.ui.theme.Brand
import com.mandala.net.ui.theme.tabular
import com.mandala.net.ui.update.UpdateNotice

fun Quality.color(): Color =
    when (this) {
        Quality.EXCELLENT,
        Quality.GOOD -> Brand.Mint
        Quality.FAIR -> Color(0xFFF7C878)
        Quality.POOR -> Color(0xFFFF8A65)
        Quality.NONE -> Color(0xFF8D99AE)
    }

@Composable
fun HomeScreen() {
    val context = LocalContext.current
    val nav = LocalNavigator.current
    val resumed = rememberResumeCount()
    val dialer = rememberDialerRequest { resumed.intValue++ }
    val isDefault = remember(resumed.intValue) { Special.isDefaultDialer(context) }
    val update by graph.updater.flow.collectAsStateWithLifecycle()
    val missing = rememberMissing(Access.PHONE)
    Box(Modifier.statusBarsPadding()) {
        CardList {
            item { Header { nav.go(Screen.SETTINGS) } }
            if (update.waiting) item { UpdateNotice(update) }
            item { NetworkHero() }
            item { StatusRow() }
            if (!isDefault)
                item {
                    Notice(
                        "Mandala belum menjadi aplikasi Telepon",
                        "Telepon ulang dan blokir panggilan baru bekerja setelah ini diaktifkan.",
                        Icons.Rounded.Phone,
                        action = "Aktifkan",
                        onAction = dialer,
                    )
                }
            items(missing) { AccessNotice(it) }
            item { SectionTitle("Pintasan") }
            val shortcuts =
                listOf(
                    Screen.REDIAL,
                    Screen.SPEED,
                    Screen.WIFI,
                    Screen.SIGNAL,
                    Screen.GUARD,
                    Screen.FORCE,
                )
            items(shortcuts.chunked(2)) { pair ->
                Row(
                    Modifier.fillMaxWidth().height(IntrinsicSize.Max),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    pair.forEach {
                        FeatureCard(it, Modifier.weight(1f).fillMaxHeight()) { nav.go(it) }
                    }
                }
            }
            item { RecentPanel { nav.go(Screen.LOGS) } }
        }
    }
}

@Composable
private fun Header(onSettings: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().statusBarsPadding().padding(top = 8.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Image(painterResource(R.drawable.logo_mandala), null, Modifier.size(40.dp))
        Text("Mandala", Modifier.weight(1f), style = MaterialTheme.typography.headlineSmall)
        IconButton(onSettings) { Icon(Icons.Rounded.Settings, "Pengaturan") }
    }
}

/** Jaringan yang sedang dipakai, sinyalnya, dan lalu lintas saat ini. */
@Composable
private fun NetworkHero() {
    val nav = LocalNavigator.current
    val net by graph.network.state.collectAsStateWithLifecycle()
    val traffic by graph.network.traffic.collectAsStateWithLifecycle()
    val signal by graph.signal.state.collectAsStateWithLifecycle()
    val wifi by graph.wifi.state.collectAsStateWithLifecycle()
    val sim = signal.main
    val onWifi = net.link == Link.WIFI
    val dbm = if (onWifi) wifi.link?.rssi else sim?.dbm
    val radio = sim?.radio ?: Radio.LTE
    val quality = if (onWifi) CellQuality.ofWifi(dbm) else CellQuality.ofPower(radio, dbm)
    val fraction =
        dbm?.let { if (onWifi) CellQuality.wifiFraction(it) else CellQuality.fraction(radio, it) }
            ?: 0f

    HeroPanel(
        Modifier.clip(MaterialTheme.shapes.extraLarge).clickable {
            nav.go(if (onWifi) Screen.WIFI else Screen.SIGNAL)
        }
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            Box(Modifier.size(104.dp), contentAlignment = Alignment.Center) {
                ArcMeter(fraction, quality.color(), Modifier.size(104.dp), stroke = 9.dp)
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        dbm?.toString() ?: "–",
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
                    net.label,
                    style = MaterialTheme.typography.labelLarge,
                    color = Color.White.copy(alpha = 0.75f),
                )
                Text(
                    when {
                        signal.airplane && net.link == Link.NONE -> "Mode pesawat"
                        onWifi -> wifi.link?.ssid?.ifBlank { null } ?: "Terhubung"
                        else ->
                            sim?.operator?.ifBlank { null }
                                ?: if (net.link == Link.NONE) "Tidak terhubung" else "Terhubung"
                    },
                    style = MaterialTheme.typography.titleLarge,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    val badge = if (onWifi) wifi.link?.standard else sim?.networkLabel
                    if (!badge.isNullOrBlank()) DarkPill(badge)
                    if (dbm != null) DarkPill(quality.label)
                    if (signal.airplane)
                        Icon(Icons.Rounded.AirplanemodeActive, "Mode pesawat", Modifier.size(18.dp))
                }
            }
        }
        Spacer(Modifier.height(18.dp))
        Row {
            Stat(
                "Unduh",
                Formats.bytesPerSecond(traffic.down),
                Modifier.weight(1f),
                icon = Icons.Rounded.ArrowDownward,
                tint = Brand.Mint,
            )
            Stat(
                "Unggah",
                Formats.bytesPerSecond(traffic.up),
                Modifier.weight(1f),
                icon = Icons.Rounded.ArrowUpward,
                tint = Brand.Violet,
            )
        }
    }
}

@Composable
fun DarkPill(text: String, color: Color = Color.White) {
    Text(
        text,
        Modifier.clip(CircleShape)
            .background(color.copy(alpha = 0.14f))
            .padding(horizontal = 10.dp, vertical = 4.dp),
        style = MaterialTheme.typography.labelMedium,
        color = color,
        maxLines = 1,
    )
}

@Composable
private fun StatusRow() {
    val nav = LocalNavigator.current
    val vpn by graph.vpn.flow.collectAsStateWithLifecycle()
    val firewall by graph.firewall.flow.collectAsStateWithLifecycle()
    Row(
        Modifier.fillMaxWidth().height(IntrinsicSize.Max),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StatusCard(
            Screen.VPN,
            if (vpn.status == VpnStatus.ON) vpn.title else vpn.status.label,
            when {
                vpn.status == VpnStatus.ON -> Tone.SUCCESS
                vpn.active -> Tone.WARNING
                else -> Tone.NEUTRAL
            },
            Modifier.weight(1f).fillMaxHeight(),
        ) {
            nav.go(Screen.VPN)
        }
        StatusCard(
            Screen.FIREWALL,
            when {
                firewall.pausedByVpn -> "Dijeda selama VPN"
                firewall.running -> "${firewall.blockedApps.size} aplikasi diblokir"
                else -> "Mati"
            },
            when {
                firewall.running -> Tone.SUCCESS
                firewall.pausedByVpn -> Tone.WARNING
                else -> Tone.NEUTRAL
            },
            Modifier.weight(1f).fillMaxHeight(),
        ) {
            nav.go(Screen.FIREWALL)
        }
    }
}

@Composable
private fun StatusCard(
    screen: Screen,
    status: String,
    tone: Tone,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    Panel(modifier, onClick) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconBadge(screen.icon, tone, 36.dp)
            Spacer(Modifier.width(10.dp))
            Text(screen.title, style = MaterialTheme.typography.titleSmall)
        }
        Spacer(Modifier.height(10.dp))
        Text(
            status,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 2,
        )
    }
}

@Composable
private fun FeatureCard(screen: Screen, modifier: Modifier, onClick: () -> Unit) {
    Panel(modifier, onClick) {
        IconBadge(screen.icon, screen.tone, 40.dp)
        Spacer(Modifier.height(12.dp))
        Text(screen.title, style = MaterialTheme.typography.titleSmall)
        Text(
            screen.detail,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun RecentPanel(onAll: () -> Unit) {
    val events by graph.events.flow.collectAsStateWithLifecycle()
    val now by rememberNow(30_000)
    if (events.isEmpty()) return
    Column {
        SectionTitle("Kejadian terakhir", "Semua", onAll)
        Panel {
            events.take(4).forEach { e ->
                RowItem(
                    e.value.title,
                    detail = e.value.detail.ifBlank { null },
                    trailing = {
                        Text(
                            Formats.ago(e.at, now),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    },
                )
            }
        }
    }
}

@Composable
fun MoreScreen() {
    val nav = LocalNavigator.current
    ListPage("Lainnya") {
        Screen.groups.forEach { (title, screens) ->
            item(title) {
                Column {
                    SectionTitle(title)
                    Panel(padding = 12.dp) {
                        screens.forEach { s ->
                            RowItem(
                                s.title,
                                detail = s.detail,
                                icon = s.icon,
                                tone = s.tone,
                                onClick = { nav.go(s) },
                            )
                        }
                    }
                }
            }
        }
        item { Pill("Mandala ${BuildConfig.VERSION_NAME}") }
    }
}
