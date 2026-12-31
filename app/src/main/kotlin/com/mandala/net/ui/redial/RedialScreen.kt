package com.mandala.net.ui.redial

import android.content.Intent
import android.provider.ContactsContract
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContract
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BookmarkAdd
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Contacts
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.phone.Numbers
import com.mandala.core.redial.Attempt
import com.mandala.core.redial.FinishReason
import com.mandala.core.redial.Outcome
import com.mandala.core.redial.RedialPlan
import com.mandala.core.redial.RedialState
import com.mandala.core.text.Formats
import com.mandala.net.graph
import com.mandala.net.platform.Access
import com.mandala.net.platform.Special
import com.mandala.net.platform.openFirst
import com.mandala.net.service.CallCenter
import com.mandala.net.service.RedialView
import com.mandala.net.ui.LocalMessenger
import com.mandala.net.ui.LocalNavigator
import com.mandala.net.ui.components.AccessNotice
import com.mandala.net.ui.components.ArcMeter
import com.mandala.net.ui.components.Chips
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.HeroPanel
import com.mandala.net.ui.components.ListPage
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.NumberSlider
import com.mandala.net.ui.components.Panel
import com.mandala.net.ui.components.Pill
import com.mandala.net.ui.components.PrimaryButton
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SecondaryButton
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Stat
import com.mandala.net.ui.components.SwitchItem
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberAccessRequest
import com.mandala.net.ui.components.rememberDialerRequest
import com.mandala.net.ui.components.rememberResumeCount
import com.mandala.net.ui.home.DarkPill
import com.mandala.net.ui.phone.dayLabel
import com.mandala.net.ui.phone.timeLabel
import com.mandala.net.ui.theme.Brand
import com.mandala.net.ui.theme.tabular

/** Mengambil satu nomor dari aplikasi Kontak tanpa perlu izin membaca semua kontak. */
class PickNumber : ActivityResultContract<Unit, android.net.Uri?>() {
    override fun createIntent(context: android.content.Context, input: Unit): Intent =
        Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI)

    override fun parseResult(resultCode: Int, intent: Intent?): android.net.Uri? = intent?.data
}

private fun readPicked(
    context: android.content.Context,
    uri: android.net.Uri,
): Pair<String, String>? = runCatching {
    context.contentResolver
        .query(
            uri,
            arrayOf(
                ContactsContract.CommonDataKinds.Phone.NUMBER,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ),
            null,
            null,
            null,
        )
        ?.use { c ->
            if (c.moveToFirst()) Numbers.clean(c.getString(0)) to c.getString(1).orEmpty() else null
        }
}
    .getOrNull()

@Composable
fun RedialScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val nav = LocalNavigator.current
    val messenger = LocalMessenger.current
    val view by graph.redial.flow.collectAsStateWithLifecycle()
    val plan by graph.settings.redialPlan.flow.collectAsStateWithLifecycle()
    val sessions by graph.redials.flow.collectAsStateWithLifecycle()
    val resumed = rememberResumeCount()
    val dialer = rememberDialerRequest { resumed.intValue++ }
    val isDefault = remember(resumed.intValue) { Special.isDefaultDialer(context) }
    val request = rememberAccessRequest { graph.redial.start(plan)?.let { messenger.show(it) } }
    val edit: ((RedialPlan) -> RedialPlan) -> Unit = graph.settings.redialPlan::update

    LaunchedEffect(nav.redialTo) {
        nav.redialTo?.let { (number, name) ->
            edit { it.copy(number = Numbers.clean(number), name = name) }
            nav.redialTo = null
        }
    }

    ListPage("Telepon ulang", onBack) {
        if (view.state !is RedialState.Idle) item { LiveCard(view) }
        if (!isDefault)
            item {
                Notice(
                    "Jadikan Mandala aplikasi Telepon",
                    "Hanya aplikasi Telepon yang diberi tahu Android saat panggilan diangkat. Tanpa ini, panggilan yang sudah diangkat bisa terputus.",
                    Icons.Rounded.Phone,
                    action = "Aktifkan",
                    onAction = dialer,
                )
            }
        if (!view.running) {
            item { TargetCard(plan, edit) }
            item { TimingCard(plan, edit) }
            item { OptionsCard(plan, edit) }
            item {
                PrimaryButton(
                    "Mulai telepon ulang",
                    { request(listOf(Access.PHONE, Access.NOTIFICATIONS)) },
                    Modifier.fillMaxWidth(),
                    Icons.Rounded.Repeat,
                    enabled = isDefault && plan.number.isNotBlank(),
                )
            }
        }
        if (view.attempts.isNotEmpty()) item { AttemptsCard("Percobaan sesi ini", view.attempts) }
        item {
            SectionTitle("Riwayat", if (sessions.isEmpty()) null else "Hapus", graph.redials::clear)
        }
        if (sessions.isEmpty())
            item {
                EmptyState(
                    Icons.Rounded.History,
                    "Belum ada riwayat",
                    "Hasil setiap telepon ulang disimpan di sini.",
                )
            }
        sessions.take(20).forEach { r ->
            item(r.id) {
                var open by remember { mutableStateOf(false) }
                Panel(padding = 12.dp) {
                    RowItem(
                        r.value.plan.title,
                        detail =
                            "${dayLabel(r.at)} ${timeLabel(r.at)} · ${r.value.attempts.size} percobaan",
                        icon =
                            if (r.value.reason == FinishReason.ANSWERED) Icons.Rounded.CheckCircle
                            else Icons.Rounded.Repeat,
                        tone =
                            if (r.value.reason == FinishReason.ANSWERED) Tone.SUCCESS
                            else Tone.NEUTRAL,
                        chevron = false,
                        onClick = { open = !open },
                        trailing = {
                            Pill(
                                if (r.value.reason == FinishReason.ANSWERED) "Diangkat"
                                else r.value.reason.label,
                                if (r.value.reason == FinishReason.ANSWERED) Tone.SUCCESS
                                else Tone.NEUTRAL,
                            )
                        },
                    )
                    if (open) {
                        AttemptRows(r.value.attempts)
                        Row {
                            SecondaryButton(
                                "Pakai lagi",
                                { edit { r.value.plan } },
                                Modifier.weight(1f),
                            )
                            IconButton({ graph.redials.remove(r.id) }) {
                                Icon(Icons.Rounded.Delete, "Hapus riwayat ini")
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun RedialState.color(): Color =
    when (this) {
        is RedialState.Talking -> Brand.Mint
        is RedialState.Ringing,
        is RedialState.Placing -> Brand.Sky
        is RedialState.Waiting -> Color(0xFFF7C878)
        is RedialState.Finished ->
            if (reason == FinishReason.ANSWERED) Brand.Mint else Color(0xFFA2AEC6)
        else -> Color(0xFFA2AEC6)
    }

@Composable
private fun LiveCard(view: RedialView) {
    HeroPanel {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            Box(Modifier.size(116.dp), contentAlignment = Alignment.Center) {
                ArcMeter(view.fraction, view.state.color(), Modifier.size(116.dp), stroke = 9.dp)
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    val seconds = view.remainingSeconds
                    Text(
                        when {
                            view.state is RedialState.Talking ->
                                Formats.clock(view.elapsedSeconds ?: 0)
                            seconds != null -> seconds.toString()
                            else -> view.attempts.size.toString()
                        },
                        style =
                            (if (view.state is RedialState.Talking)
                                    MaterialTheme.typography.titleLarge
                                else MaterialTheme.typography.displaySmall)
                                .tabular,
                    )
                    Text(
                        when {
                            view.state is RedialState.Talking -> "bicara"
                            seconds != null -> "detik"
                            else -> "percobaan"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.7f),
                    )
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(view.headline, style = MaterialTheme.typography.titleLarge)
                Text(
                    view.plan?.title.orEmpty(),
                    style = MaterialTheme.typography.bodyMedium,
                    color = Color.White.copy(alpha = 0.8f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    view.summary,
                    style = MaterialTheme.typography.bodySmall.tabular,
                    color = Color.White.copy(alpha = 0.65f),
                )
                val finished = view.state as? RedialState.Finished
                if (!finished?.detail.isNullOrBlank())
                    Text(
                        finished!!.detail,
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFFFFB4AB),
                    )
                if (view.pausing && view.state !is RedialState.Paused)
                    DarkPill("Berhenti setelah panggilan ini")
            }
        }
        if (view.running) {
            Spacer(Modifier.height(16.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (view.state !is RedialState.Talking)
                    SecondaryDark(
                        if (view.pausing) "Lanjut" else "Jeda",
                        if (view.pausing) Icons.Rounded.PlayArrow else Icons.Rounded.Pause,
                        Modifier.weight(1f),
                    ) {
                        if (view.pausing) graph.redial.resume() else graph.redial.pause()
                    }
                if (view.state is RedialState.Waiting)
                    SecondaryDark(
                        "Ulangi",
                        Icons.Rounded.Call,
                        Modifier.weight(1f),
                        graph.redial::redialNow,
                    )
                SecondaryDark("Stop", Icons.Rounded.Stop, Modifier.weight(1f), graph.redial::stop)
            }
        }
    }
}

@Composable
private fun SecondaryDark(
    text: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    Row(
        modifier
            .clip(MaterialTheme.shapes.medium)
            .background(Color.White.copy(alpha = 0.12f))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, null, Modifier.size(18.dp), tint = Color.White)
        Spacer(Modifier.width(6.dp))
        Text(text, style = MaterialTheme.typography.labelLarge, color = Color.White, maxLines = 1)
    }
}

@Composable
private fun TargetCard(plan: RedialPlan, edit: ((RedialPlan) -> RedialPlan) -> Unit) {
    val context = LocalContext.current
    val presets by graph.settings.redialPresets.flow.collectAsStateWithLifecycle()
    val picker =
        rememberLauncherForActivityResult(PickNumber()) { uri ->
            uri?.let { readPicked(context, it) }
                ?.let { (n, name) -> edit { it.copy(number = n, name = name) } }
        }
    val sims = remember { CallCenter.sims(context) }
    Panel {
        Text("Nomor tujuan", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            plan.number,
            { v ->
                edit {
                    it.copy(
                        number = v.filter { c -> c.isDigit() || c in "+*#, ;" }.take(40),
                        name = "",
                    )
                }
            },
            Modifier.fillMaxWidth(),
            label = { Text(plan.name.ifBlank { "Nomor telepon" }) },
            singleLine = true,
            trailingIcon = {
                IconButton({ runCatching { picker.launch(Unit) } }) {
                    Icon(Icons.Rounded.Contacts, "Pilih dari kontak")
                }
            },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
            shape = MaterialTheme.shapes.medium,
            supportingText = {
                listOfNotNull(Numbers.kind(plan.number), Numbers.origin(plan.number))
                    .joinToString(" · ")
                    .ifBlank { null }
                    ?.let { Text(it) }
            },
        )
        if (sims.size > 1) {
            Spacer(Modifier.height(8.dp))
            Text("Kartu SIM", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(6.dp))
            val options = listOf<String?>(null) + sims.map { it.id }
            Chips(
                options,
                plan.simId,
                { id -> edit { it.copy(simId = id) } },
                { id -> sims.firstOrNull { it.id == id }?.label ?: "Bawaan" },
            )
        }
        if (presets.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            Chips(presets, presets.firstOrNull { it == plan }, { p -> edit { p } }, { it.title })
        }
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val saved = presets.any { it.number == plan.number }
            SecondaryButton(
                if (saved) "Hapus dari favorit" else "Simpan ke favorit",
                {
                    graph.settings.redialPresets.update { l ->
                        if (saved) l.filter { it.number != plan.number } else l + plan
                    }
                },
                Modifier.fillMaxWidth(),
                if (saved) Icons.Rounded.Delete else Icons.Rounded.BookmarkAdd,
                enabled = plan.number.isNotBlank(),
            )
        }
    }
}

@Composable
private fun TimingCard(plan: RedialPlan, edit: ((RedialPlan) -> RedialPlan) -> Unit) {
    Panel {
        Text("Waktu", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(10.dp))
        NumberSlider(
            "Tahan dering",
            plan.ringSeconds,
            { v -> edit { it.copy(ringSeconds = v) } },
            5..90,
            { "$it dtk" },
            "Diputus bila belum diangkat selama ini",
            step = 5,
        )
        NumberSlider(
            "Jeda antarpanggilan",
            plan.delaySeconds,
            { v -> edit { it.copy(delaySeconds = v) } },
            1..120,
            { "$it dtk" },
            "Beri jeda agar operator tidak menolak",
        )
        NumberSlider(
            "Jeda sambung",
            plan.setupSeconds,
            { v -> edit { it.copy(setupSeconds = v) } },
            0..15,
            { "$it dtk" },
            "Waktu jaringan mencari HP tujuan, ditambahkan ke tahan dering. Naikkan bila panggilan diputus terlalu cepat",
        )
        NumberSlider(
            "Batas percobaan",
            plan.maxAttempts,
            { v -> edit { it.copy(maxAttempts = v) } },
            0..100,
            { if (it == 0) "Tanpa batas" else "$it kali" },
            step = 5,
        )
        NumberSlider(
            "Bicara tersingkat",
            plan.minTalkSeconds,
            { v -> edit { it.copy(minTalkSeconds = v) } },
            0..30,
            { if (it == 0) "Mati" else "$it dtk" },
            "Panggilan yang tersambung lebih singkat dari ini diulang, misalnya karena dijawab kotak suara",
        )
    }
}

@Composable
private fun OptionsCard(plan: RedialPlan, edit: ((RedialPlan) -> RedialPlan) -> Unit) {
    val context = LocalContext.current
    val overlay by graph.settings.redialOverlay.flow.collectAsStateWithLifecycle()
    val resumed = rememberResumeCount()
    val allowed = remember(resumed.intValue) { Special.canOverlay(context) }
    Panel {
        SwitchItem(
            "Speaker otomatis",
            plan.speaker,
            { v -> edit { it.copy(speaker = v) } },
            "Suara keluar lewat speaker sejak menelepon",
        )
        SwitchItem(
            "Getar saat diangkat",
            plan.vibrateOnAnswer,
            { v -> edit { it.copy(vibrateOnAnswer = v) } },
        )
        SwitchItem(
            "Kendali mengambang",
            overlay && allowed,
            { on ->
                graph.settings.redialOverlay.value = on
                if (on && !allowed) context.openFirst(Special.overlayIntent(context))
            },
            "Status dan tombol jeda di atas aplikasi lain",
        )
    }
    AccessNotice(Access.PHONE)
}

fun Outcome.tone(): Tone =
    when (this) {
        Outcome.ANSWERED -> Tone.SUCCESS
        Outcome.BUSY,
        Outcome.TOO_SHORT -> Tone.WARNING
        Outcome.REJECTED,
        Outcome.FAILED -> Tone.ERROR
        else -> Tone.NEUTRAL
    }

@Composable
private fun AttemptsCard(title: String, attempts: List<Attempt>) {
    Panel {
        Text(title, style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(8.dp))
        Row {
            Stat("Percobaan", attempts.size.toString(), Modifier.weight(1f))
            Stat(
                "Sibuk",
                attempts.count { it.outcome == Outcome.BUSY }.toString(),
                Modifier.weight(1f),
            )
            Stat(
                "Rata-rata tunggu",
                (attempts.map { it.ringMs }.average() / 1000).toInt().toString(),
                Modifier.weight(1f),
                "dtk",
            )
        }
        Spacer(Modifier.height(8.dp))
        AttemptRows(attempts)
    }
}

@Composable
private fun AttemptRows(attempts: List<Attempt>) {
    attempts.takeLast(30).reversed().forEach { a ->
        Row(
            Modifier.fillMaxWidth().padding(vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                "${a.index}",
                Modifier.width(28.dp),
                style = MaterialTheme.typography.labelLarge.tabular,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                listOfNotNull(
                        "tunggu ${a.ringMs / 1000} dtk",
                        if (a.talkMs > 0) "bicara ${Formats.duration(a.talkMs / 1000)}" else null,
                    )
                    .joinToString(" · "),
                Modifier.weight(1f),
                style = MaterialTheme.typography.bodySmall,
            )
            Pill(a.outcome.label, a.outcome.tone())
        }
    }
}

/** Kendali kecil di atas aplikasi lain. */
@Composable
fun RedialBubble(drag: Modifier) {
    val view by graph.redial.flow.collectAsStateWithLifecycle()
    if (!view.running) return
    Row(
        drag.clip(CircleShape).background(Brand.InkSoft).padding(8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
            ArcMeter(view.fraction, view.state.color(), Modifier.size(48.dp), stroke = 4.dp)
            Text(
                (view.remainingSeconds ?: view.attempt).toString(),
                style = MaterialTheme.typography.labelLarge.tabular,
                color = Color.White,
            )
        }
        Column(Modifier.width(112.dp)) {
            Text(
                view.headline,
                style = MaterialTheme.typography.labelMedium,
                color = Color.White,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                "Percobaan ${view.attempt}",
                style = MaterialTheme.typography.labelSmall,
                color = Color.White.copy(alpha = 0.7f),
                maxLines = 1,
            )
        }
        if (view.state !is RedialState.Talking)
            BubbleButton(
                if (view.pausing) Icons.Rounded.PlayArrow else Icons.Rounded.Pause,
                if (view.pausing) "Lanjutkan" else "Jeda",
                Color.White.copy(alpha = 0.14f),
            ) {
                if (view.pausing) graph.redial.resume() else graph.redial.pause()
            }
        BubbleButton(Icons.Rounded.Stop, "Hentikan", Color(0xFFE5383B), graph.redial::stop)
    }
}

@Composable
private fun BubbleButton(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    color: Color,
    onClick: () -> Unit,
) {
    Box(
        Modifier.size(44.dp).clip(CircleShape).background(color).clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, label, Modifier.size(20.dp), tint = Color.White)
    }
}
