package com.mandala.net.ui.home

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.VpnLock
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.mandala.net.R
import com.mandala.net.platform.Access
import com.mandala.net.platform.Special
import com.mandala.net.ui.components.IconBadge
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.PrimaryButton
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SecondaryButton
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberAccessRequest
import com.mandala.net.ui.components.rememberDialerRequest
import com.mandala.net.ui.components.rememberResumeCount
import com.mandala.net.ui.theme.LocalStatus
import kotlinx.coroutines.launch

/** Perkenalan tiga langkah: isi aplikasi, izin, lalu aplikasi Telepon default. */
@Composable
fun WelcomeScreen(onDone: () -> Unit) {
    val pager = rememberPagerState { 3 }
    val scope = rememberCoroutineScope()
    fun next() = scope.launch {
        if (pager.currentPage < 2) pager.animateScrollToPage(pager.currentPage + 1) else onDone()
    }
    BackHandler(pager.currentPage > 0) {
        scope.launch { pager.animateScrollToPage(pager.currentPage - 1) }
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 12.dp),
            horizontalArrangement = Arrangement.End,
        ) {
            TextButton(onDone) { Text("Lewati") }
        }
        HorizontalPager(pager, Modifier.weight(1f)) { page ->
            Column(
                Modifier.fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                when (page) {
                    0 -> Intro()
                    1 -> Permissions()
                    else -> DefaultDialer()
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().padding(24.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                repeat(3) { i ->
                    val on = i == pager.currentPage
                    Box(
                        Modifier.height(8.dp)
                            .width(if (on) 24.dp else 8.dp)
                            .clip(CircleShape)
                            .background(
                                if (on) MaterialTheme.colorScheme.primary
                                else MaterialTheme.colorScheme.outlineVariant
                            )
                    )
                }
            }
            PrimaryButton(if (pager.currentPage == 2) "Mulai" else "Lanjut", { next() })
        }
    }
}

@Composable
private fun Heading(title: String, detail: String) {
    Text(title, style = MaterialTheme.typography.headlineMedium)
    Text(
        detail,
        style = MaterialTheme.typography.bodyLarge,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun Intro() {
    Image(painterResource(R.drawable.logo_mandala), null, Modifier.padding(top = 12.dp).size(96.dp))
    Heading("Selamat datang di Mandala", "Satu aplikasi untuk telepon, jaringan, dan lokasi.")
    listOf(
            Triple(
                Icons.Rounded.Phone,
                "Telepon ulang otomatis",
                "Menelepon sampai diangkat dan tahu persis kapan tersambung",
            ),
            Triple(
                Icons.Rounded.VpnLock,
                "VPN dan firewall",
                "Server siap pakai, dan internet diatur per aplikasi",
            ),
            Triple(
                Icons.Rounded.Speed,
                "Tes kecepatan dan Wi-Fi",
                "Hasil dari server M-Lab, mesin tes kecepatan Google",
            ),
            Triple(
                Icons.Rounded.Place,
                "Joystick lokasi",
                "Bergerak mengikuti jalan, juga di Google Maps",
            ),
        )
        .forEach { (icon, title, detail) -> Feature(icon, title, detail) }
}

@Composable
private fun Feature(icon: ImageVector, title: String, detail: String) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconBadge(icon)
        Column {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(
                detail,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun Permissions() {
    val context = LocalContext.current
    val resumed = rememberResumeCount()
    val request = rememberAccessRequest { resumed.intValue++ }
    Heading(
        "Izin yang dipakai",
        "Semua boleh ditolak. Fitur yang membutuhkannya akan meminta lagi saat dibuka.",
    )
    Panel {
        Access.entries
            .filter { it.permissions.isNotEmpty() }
            .forEach { access ->
                val granted = remember(resumed.intValue) { access.granted(context) }
                RowItem(
                    access.title,
                    detail = access.why,
                    onClick = if (granted) null else ({ request(listOf(access)) }),
                    trailing =
                        if (granted)
                            ({
                                Icon(
                                    Icons.Rounded.CheckCircle,
                                    "Sudah diizinkan",
                                    tint = LocalStatus.current.success,
                                )
                            })
                        else null,
                )
            }
    }
    SecondaryButton("Izinkan semua", { request(Access.entries) }, Modifier.fillMaxWidth())
}

@Composable
private fun DefaultDialer() {
    val context = LocalContext.current
    val resumed = rememberResumeCount()
    val request = rememberDialerRequest { resumed.intValue++ }
    val isDefault = remember(resumed.intValue) { Special.isDefaultDialer(context) }
    IconBadge(Icons.Rounded.Phone, Tone.SUCCESS, 72.dp, Modifier.padding(top = 12.dp))
    Heading(
        "Jadikan aplikasi Telepon",
        "Android hanya memberi tahu kapan panggilan diangkat kepada aplikasi Telepon default. Tanpa ini, telepon ulang dan blokir panggilan tidak bisa bekerja.",
    )
    Text(
        "Anda bisa kembali ke aplikasi lama kapan saja lewat Setelan Android, Aplikasi default.",
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    if (isDefault)
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Rounded.CheckCircle, null, tint = LocalStatus.current.success)
            Text(
                "Mandala sudah menjadi aplikasi Telepon",
                style = MaterialTheme.typography.titleSmall,
            )
        }
    else SecondaryButton("Pilih Mandala", request, Modifier.fillMaxWidth(), Icons.Rounded.Phone)
}
