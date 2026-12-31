package com.mandala.net.ui.phone

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.ContactsContract
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Backspace
import androidx.compose.material.icons.automirrored.rounded.CallMade
import androidx.compose.material.icons.automirrored.rounded.CallMissed
import androidx.compose.material.icons.automirrored.rounded.CallReceived
import androidx.compose.material.icons.automirrored.rounded.Message
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Contacts
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.cell.Operators
import com.mandala.core.phone.BlockMode
import com.mandala.core.phone.NumberRule
import com.mandala.core.phone.Numbers
import com.mandala.core.phone.T9
import com.mandala.core.text.Formats
import com.mandala.net.data.CallEntry
import com.mandala.net.data.CallHistory
import com.mandala.net.data.CallKind
import com.mandala.net.data.Contact
import com.mandala.net.graph
import com.mandala.net.platform.Access
import com.mandala.net.platform.Special
import com.mandala.net.platform.copyText
import com.mandala.net.platform.openFirst
import com.mandala.net.service.CallCenter
import com.mandala.net.ui.LocalMessenger
import com.mandala.net.ui.LocalNavigator
import com.mandala.net.ui.Screen
import com.mandala.net.ui.components.AccessNotice
import com.mandala.net.ui.components.CardList
import com.mandala.net.ui.components.Chips
import com.mandala.net.ui.components.ConfirmDialog
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.Page
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SearchField
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Segments
import com.mandala.net.ui.components.Sheet
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberAccessRequest
import com.mandala.net.ui.components.rememberDialerRequest
import com.mandala.net.ui.components.rememberResumeCount
import com.mandala.net.ui.rememberNow
import com.mandala.net.ui.theme.LocalStatus
import com.mandala.net.ui.theme.tabular
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

enum class PhoneTab(val label: String) {
    KEYPAD("Papan angka"),
    RECENT("Riwayat"),
    CONTACTS("Kontak"),
}

/** Menelepon dengan izin yang diperiksa dulu, dan pesan bila ditolak. */
@Composable
fun rememberCaller(): (String) -> Unit {
    val context = LocalContext.current
    val messenger = LocalMessenger.current
    var waiting by remember { mutableStateOf<String?>(null) }
    fun call(number: String) {
        CallCenter.place(context, number)?.let { messenger.show(it) }
    }
    val request = rememberAccessRequest {
        val n = waiting
        waiting = null
        if (n != null) {
            if (Access.PHONE.granted(context)) call(n)
            else messenger.show("Izin Telepon dibutuhkan untuk menelepon")
        }
    }
    return { number ->
        if (Access.PHONE.granted(context)) call(number)
        else {
            waiting = number
            request(listOf(Access.PHONE))
        }
    }
}

@Composable
fun PhoneScreen() {
    val nav = LocalNavigator.current
    var tab by rememberSaveable { mutableStateOf(PhoneTab.KEYPAD) }
    var number by rememberSaveable { mutableStateOf("") }
    var clearing by remember { mutableStateOf(false) }
    LaunchedEffect(nav.dial) {
        nav.dial?.let {
            tab = PhoneTab.KEYPAD
            number = it
            nav.dial = null
        }
    }
    Page(
        "Telepon",
        actions = {
            if (tab == PhoneTab.RECENT)
                IconButton({ clearing = true }) {
                    Icon(Icons.Rounded.DeleteSweep, "Hapus semua riwayat")
                }
            IconButton({ nav.go(Screen.REDIAL) }) { Icon(Icons.Rounded.Repeat, "Telepon ulang") }
            IconButton({ nav.go(Screen.GUARD) }) { Icon(Icons.Rounded.Block, "Blokir panggilan") }
        },
    ) { inner ->
        Column(
            Modifier.fillMaxSize().padding(inner),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Segments(
                PhoneTab.entries,
                tab,
                { tab = it },
                { it.label },
                Modifier.widthIn(max = 720.dp).padding(horizontal = 16.dp, vertical = 4.dp),
            )
            when (tab) {
                PhoneTab.KEYPAD -> KeypadTab(number) { number = it }
                PhoneTab.RECENT -> RecentTab()
                PhoneTab.CONTACTS -> ContactsTab()
            }
        }
    }
    if (clearing)
        ConfirmDialog(
            "Hapus semua riwayat?",
            "Riwayat panggilan di HP ini dihapus dan tidak bisa dikembalikan.",
            "Hapus",
            graph.calls::clear,
            { clearing = false },
            danger = true,
        )
}

@Composable
private fun DialerNotice() {
    val context = LocalContext.current
    val resumed = rememberResumeCount()
    val request = rememberDialerRequest { resumed.intValue++ }
    val isDefault = remember(resumed.intValue) { Special.isDefaultDialer(context) }
    if (!isDefault)
        Notice(
            "Mandala belum menjadi aplikasi Telepon",
            "Layar panggilan, telepon ulang, dan blokir panggilan butuh ini.",
            Icons.Rounded.Phone,
            action = "Aktifkan",
            onAction = request,
        )
}

private data class Suggestion(val contact: Contact, val number: String, val score: Int)

@Composable
private fun KeypadTab(number: String, onNumber: (String) -> Unit) {
    val context = LocalContext.current
    val contacts by graph.contacts.all.collectAsStateWithLifecycle()
    val recent by graph.calls.all.collectAsStateWithLifecycle()
    val call = rememberCaller()
    val suggestions by
        remember(number) {
            derivedStateOf {
                if (number.isEmpty() || Numbers.isCode(number)) emptyList()
                else
                    contacts
                        .flatMap { c ->
                            c.numbers.mapNotNull { n ->
                                T9.match(number, c.name, n.number)?.let {
                                    Suggestion(c, n.number, it.score)
                                }
                            }
                        }
                        .sortedWith(
                            compareBy({ it.score }, { !it.contact.starred }, { it.contact.name })
                        )
                        .take(20)
            }
        }

    Column(Modifier.fillMaxSize().widthIn(max = 520.dp)) {
        Box(Modifier.weight(1f).fillMaxWidth()) {
            if (suggestions.isEmpty())
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (number.isEmpty()) DialerNotice() else NumberHint(number)
                }
            else
                LazyColumn(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)) {
                    items(suggestions, key = { "${it.contact.id}/${it.number}" }) { s ->
                        PersonRow(
                            s.contact.name,
                            s.contact.initials,
                            s.contact.photo,
                            Numbers.pretty(s.number),
                            { call(s.number) },
                        ) {
                            IconButton({ onNumber(Numbers.clean(s.number)) }) {
                                Icon(Icons.Rounded.Edit, "Pakai nomor ini")
                            }
                        }
                    }
                }
        }
        NumberDisplay(number, onNumber)
        Keypad(
            onKey = { if (number.length < 40) onNumber(number + it) },
            modifier = Modifier.padding(horizontal = 20.dp),
            onLong = { key ->
                when (key) {
                    '0' -> onNumber("$number+").let { true }
                    '1' ->
                        if (number.isEmpty()) {
                            CallCenter.voicemail(context)
                            true
                        } else false
                    '*' -> onNumber("$number,").let { true }
                    else -> false
                }
            },
        )
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val nav = LocalNavigator.current
            Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                IconButton(
                    {
                        nav.redialTo = number to ""
                        nav.go(Screen.REDIAL)
                    },
                    enabled = number.isNotEmpty(),
                ) {
                    Icon(Icons.Rounded.Repeat, "Telepon ulang nomor ini")
                }
            }
            FilledIconButton(
                {
                    if (number.isNotEmpty()) call(number)
                    // Tekan panggil saat kosong mengisi nomor keluar terakhir.
                    else
                        recent
                            .firstOrNull { it.kind == CallKind.OUTGOING }
                            ?.let { onNumber(Numbers.clean(it.number)) }
                },
                Modifier.weight(1f).heightIn(min = 60.dp),
                shape = MaterialTheme.shapes.extraLarge,
                colors =
                    IconButtonDefaults.filledIconButtonColors(
                        containerColor = Color(0xFF12A150),
                        contentColor = Color.White,
                    ),
            ) {
                Icon(Icons.Rounded.Call, "Panggil", Modifier.size(28.dp))
            }
            Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                if (number.isNotEmpty())
                    BackspaceButton({ onNumber(number.dropLast(1)) }, { onNumber("") })
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun BackspaceButton(onClick: () -> Unit, onLong: () -> Unit) {
    Box(
        Modifier.size(52.dp)
            .clip(MaterialTheme.shapes.large)
            .combinedClickable(
                onClick = onClick,
                onLongClick = onLong,
                onLongClickLabel = "Hapus semua",
            ),
        contentAlignment = Alignment.Center,
    ) {
        Icon(Icons.AutoMirrored.Rounded.Backspace, "Hapus satu angka")
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun NumberDisplay(number: String, onNumber: (String) -> Unit) {
    val context = LocalContext.current
    fun paste() {
        val clip =
            context
                .getSystemService(ClipboardManager::class.java)
                .primaryClip
                ?.getItemAt(0)
                ?.coerceToText(context)
                ?.toString()
                .orEmpty()
        val clean = Numbers.clean(clip)
        if (clean.isNotEmpty()) onNumber(clean.take(40))
    }
    Text(
        number
            .ifEmpty { "Ketik nomor atau nama" }
            .let { if (number.isEmpty()) it else Numbers.pretty(number) },
        Modifier.fillMaxWidth()
            .combinedClickable(
                onClick = {},
                onLongClick = ::paste,
                onLongClickLabel = "Tempel nomor",
            )
            .padding(horizontal = 20.dp, vertical = 10.dp),
        style =
            if (number.isEmpty()) MaterialTheme.typography.titleMedium
            else MaterialTheme.typography.headlineMedium.tabular,
        color =
            if (number.isEmpty()) MaterialTheme.colorScheme.outline
            else MaterialTheme.colorScheme.onSurface,
        textAlign = TextAlign.Center,
        maxLines = 1,
        overflow = TextOverflow.StartEllipsis,
    )
}

/** Asal nomor dan arti kode layanan selama diketik. */
@Composable
private fun NumberHint(number: String) {
    val context = LocalContext.current
    val code =
        remember(number) {
            (Operators.standard + Operators.all.flatMap { it.services }).firstOrNull {
                it.code == number
            }
        }
    val origin = listOfNotNull(Numbers.kind(number), Numbers.origin(number)).joinToString(" · ")
    when {
        code != null -> RowItem(code.title, detail = code.detail, icon = Icons.Rounded.Info)
        origin.isNotEmpty() ->
            RowItem(origin, detail = "Belum ada di kontak", icon = Icons.Rounded.Info)
    }
    if (!Numbers.isCode(number) && number.length >= 5)
        RowItem(
            "Simpan ke kontak",
            icon = Icons.Rounded.PersonAdd,
            onClick = { context.saveContact(number) },
        )
}

private fun Context.saveContact(number: String) =
    openFirst(
        Intent(Intent.ACTION_INSERT_OR_EDIT)
            .setType(ContactsContract.Contacts.CONTENT_ITEM_TYPE)
            .putExtra(ContactsContract.Intents.Insert.PHONE, number)
    )

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun PersonRow(
    name: String,
    initials: String,
    photo: Uri?,
    detail: String,
    onClick: () -> Unit,
    onLong: (() -> Unit)? = null,
    extra: @Composable (() -> Unit)? = null,
    trailing: @Composable () -> Unit = {},
) {
    Row(
        Modifier.fillMaxWidth()
            .clip(MaterialTheme.shapes.medium)
            .combinedClickable(onClick = onClick, onLongClick = onLong)
            .heightIn(min = 64.dp)
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Avatar(name, initials, photo)
        Column(Modifier.weight(1f)) {
            Text(
                name,
                style = MaterialTheme.typography.titleSmall,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                extra?.invoke()
                Text(
                    detail,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        trailing()
    }
}

private enum class RecentFilter(val label: String, val kinds: Set<CallKind>) {
    ALL("Semua", CallKind.entries.toSet()),
    MISSED("Tak terjawab", setOf(CallKind.MISSED)),
    INCOMING("Masuk", setOf(CallKind.INCOMING)),
    OUTGOING("Keluar", setOf(CallKind.OUTGOING)),
    BLOCKED("Ditolak", setOf(CallKind.REJECTED, CallKind.BLOCKED)),
}

private val dayFormat = DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("id-ID"))
private val timeFormat = DateTimeFormatter.ofPattern("HH.mm")

fun dayLabel(at: Long): String {
    val day = Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault()).toLocalDate()
    val today = LocalDate.now()
    return when (day) {
        today -> "Hari ini"
        today.minusDays(1) -> "Kemarin"
        else -> day.format(dayFormat)
    }
}

fun timeLabel(at: Long): String =
    Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault()).format(timeFormat)

@Composable
private fun RecentTab() {
    val list by graph.calls.all.collectAsStateWithLifecycle()
    val now by rememberNow(30_000)
    val call = rememberCaller()
    var filter by rememberSaveable { mutableStateOf(RecentFilter.ALL) }
    var opened by remember { mutableStateOf<CallEntry?>(null) }
    val context = LocalContext.current
    LaunchedEffect(Unit) { graph.calls.markMissedRead() }
    val days =
        remember(list, filter) {
            list.filter { it.kind in filter.kinds }.groupBy { dayLabel(it.at) }
        }
    CardList {
        item { Chips(RecentFilter.entries, filter, { filter = it }, { it.label }) }
        item { AccessNotice(Access.CALL_LOG) }
        if (days.isEmpty() && Access.CALL_LOG.granted(context))
            item {
                EmptyState(
                    Icons.Rounded.History,
                    "Belum ada panggilan",
                    "Panggilan yang masuk dan keluar tampil di sini.",
                )
            }
        days.forEach { (day, entries) ->
            item(day) { SectionTitle(day) }
            items(entries, key = { it.ids.first() }) { e ->
                val name =
                    e.name
                        ?: if (e.number.isBlank()) "Nomor disembunyikan"
                        else Numbers.pretty(e.number)
                val initials =
                    remember(name) {
                        if (e.name == null) ""
                        else
                            name
                                .split(' ')
                                .mapNotNull { it.firstOrNull()?.takeIf(Char::isLetter) }
                                .take(2)
                                .joinToString("")
                                .uppercase()
                    }
                PersonRow(
                    if (e.count > 1) "$name (${e.count})" else name,
                    initials,
                    e.photo,
                    listOfNotNull(
                            timeLabel(e.at),
                            if (now - e.at < 3_600_000) Formats.ago(e.at, now) else null,
                            if (e.seconds > 0) Formats.duration(e.seconds) else e.kind.label,
                        )
                        .joinToString(" · "),
                    { if (e.number.isNotBlank()) call(e.number) },
                    { opened = e },
                    extra = { KindIcon(e.kind) },
                ) {
                    IconButton({ opened = e }) {
                        Icon(
                            Icons.Rounded.Info,
                            "Rincian $name",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
    opened?.let { e -> CallSheet(e.name, e.number, e, { opened = null }) }
}

@Composable
private fun KindIcon(kind: CallKind) {
    val status = LocalStatus.current
    val (icon, tint) =
        when (kind) {
            CallKind.INCOMING,
            CallKind.VOICEMAIL -> Icons.AutoMirrored.Rounded.CallReceived to status.info
            CallKind.OUTGOING -> Icons.AutoMirrored.Rounded.CallMade to status.success
            CallKind.MISSED ->
                Icons.AutoMirrored.Rounded.CallMissed to MaterialTheme.colorScheme.error
            CallKind.REJECTED,
            CallKind.BLOCKED -> Icons.Rounded.Block to MaterialTheme.colorScheme.error
        }
    Icon(icon, kind.label, Modifier.size(15.dp), tint = tint)
}

/** Tindakan untuk satu nomor. */
@Composable
fun CallSheet(
    name: String?,
    number: String,
    entry: CallEntry?,
    onDismiss: () -> Unit,
    contact: Contact? = null,
) {
    val context = LocalContext.current
    val nav = LocalNavigator.current
    val messenger = LocalMessenger.current
    val call = rememberCaller()
    val rules by graph.settings.callRules.flow.collectAsStateWithLifecycle()
    val blocked = rules.blocked.any { Numbers.same(it.pattern, number) || it.pattern == number }
    fun act(block: () -> Unit) {
        onDismiss()
        block()
    }
    Sheet(
        name ?: if (number.isBlank()) "Nomor disembunyikan" else Numbers.pretty(number),
        onDismiss,
    ) {
        val origin = listOfNotNull(Numbers.kind(number), Numbers.origin(number)).joinToString(" · ")
        if (name != null || origin.isNotEmpty())
            Text(
                listOf(if (name != null) Numbers.pretty(number) else "", origin)
                    .filter { it.isNotEmpty() }
                    .joinToString(" · "),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        Column {
            if (number.isNotBlank()) {
                val numbers = contact?.numbers?.takeIf { it.size > 1 }
                if (numbers != null)
                    numbers.forEach { n ->
                        RowItem(
                            Numbers.pretty(n.number),
                            detail = n.type,
                            icon = Icons.Rounded.Call,
                            tone = Tone.SUCCESS,
                            onClick = { act { call(n.number) } },
                        )
                    }
                else
                    RowItem(
                        "Panggil",
                        icon = Icons.Rounded.Call,
                        tone = Tone.SUCCESS,
                        onClick = { act { call(number) } },
                    )
                RowItem(
                    "Telepon ulang sampai diangkat",
                    icon = Icons.Rounded.Repeat,
                    onClick = {
                        act {
                            nav.redialTo = number to name.orEmpty()
                            nav.go(Screen.REDIAL)
                        }
                    },
                )
                RowItem(
                    "Kirim pesan",
                    icon = Icons.AutoMirrored.Rounded.Message,
                    onClick = {
                        act {
                            context.openFirst(
                                Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", number, null))
                            )
                        }
                    },
                )
                RowItem(
                    "Salin nomor",
                    icon = Icons.Rounded.ContentCopy,
                    tone = Tone.NEUTRAL,
                    onClick = { act { context.copyText("Nomor", number) } },
                )
            }
            if (contact != null)
                RowItem(
                    "Buka kontak",
                    icon = Icons.Rounded.Contacts,
                    tone = Tone.NEUTRAL,
                    onClick = {
                        act { context.openFirst(Intent(Intent.ACTION_VIEW, contact.uri)) }
                    },
                )
            else if (name == null && number.isNotBlank())
                RowItem(
                    "Simpan ke kontak",
                    icon = Icons.Rounded.PersonAdd,
                    tone = Tone.NEUTRAL,
                    onClick = { act { context.saveContact(number) } },
                )
            if (number.isNotBlank())
                RowItem(
                    if (blocked) "Buka blokir" else "Blokir nomor",
                    icon = Icons.Rounded.Block,
                    tone = Tone.ERROR,
                    onClick = {
                        act {
                            if (blocked) unblock(context, number)
                            else block(context, number, name.orEmpty())
                            messenger.show(if (blocked) "Blokir dibuka" else "Nomor diblokir")
                        }
                    },
                )
            if (entry != null)
                RowItem(
                    "Hapus dari riwayat",
                    icon = Icons.Rounded.Delete,
                    tone = Tone.ERROR,
                    onClick = { act { graph.calls.delete(entry) } },
                )
        }
    }
}

/** Memblokir di Mandala dan di daftar blokir Android sekaligus. */
fun block(context: Context, number: String, label: String) {
    graph.settings.callRules.update { r ->
        r.copy(
            blocked =
                r.blocked.filterNot { Numbers.same(it.pattern, number) } +
                    NumberRule(Numbers.clean(number), label),
            mode = if (r.mode == BlockMode.OFF) BlockMode.LIST_ONLY else r.mode,
        )
    }
    CallHistory.blockInSystem(context, number)
}

fun unblock(context: Context, number: String) {
    graph.settings.callRules.update { r ->
        r.copy(
            blocked =
                r.blocked.filterNot { it.pattern == number || Numbers.same(it.pattern, number) }
        )
    }
    CallHistory.unblockInSystem(context, number)
}

@Composable
private fun ContactsTab() {
    val contacts by graph.contacts.all.collectAsStateWithLifecycle()
    var query by rememberSaveable { mutableStateOf("") }
    var opened by remember { mutableStateOf<Contact?>(null) }
    val context = LocalContext.current
    val shown =
        remember(contacts, query) {
            if (query.isBlank()) contacts
            else
                contacts
                    .mapNotNull { c ->
                        c.numbers
                            .mapNotNull { T9.matchText(query, c.name, it.number) }
                            .minOrNull()
                            ?.let { it to c }
                    }
                    .sortedBy { it.first }
                    .map { it.second }
        }
    val groups =
        remember(shown, query) {
            if (query.isNotBlank()) mapOf("Hasil" to shown)
            else {
                val starred = shown.filter { it.starred }
                (if (starred.isEmpty()) emptyMap() else mapOf("Favorit" to starred)) +
                    shown.groupBy {
                        it.name.firstOrNull()?.uppercaseChar()?.takeIf(Char::isLetter)?.toString()
                            ?: "#"
                    }
            }
        }
    CardList {
        item { SearchField(query, { query = it }, "Cari nama atau nomor") }
        item { AccessNotice(Access.CONTACTS, graph.contacts::refresh) }
        item {
            RowItem(
                "Kontak baru",
                icon = Icons.Rounded.PersonAdd,
                chevron = false,
                onClick = {
                    context.openFirst(
                        Intent(Intent.ACTION_INSERT, ContactsContract.Contacts.CONTENT_URI)
                    )
                },
            )
        }
        if (shown.isEmpty() && Access.CONTACTS.granted(context))
            item {
                EmptyState(
                    Icons.Rounded.Contacts,
                    "Tidak ada kontak",
                    if (query.isBlank()) "Kontak di HP ini tampil di sini."
                    else "Coba nama atau nomor lain.",
                )
            }
        groups.forEach { (title, list) ->
            if (list.isNotEmpty()) item("judul-$title") { SectionTitle(title) }
            items(list, key = { "$title/${it.id}" }) { c ->
                PersonRow(
                    c.name,
                    c.initials,
                    c.photo,
                    c.numbers.joinToString(", ") { Numbers.pretty(it.number) },
                    { opened = c },
                )
            }
        }
    }
    opened?.let { c -> CallSheet(c.name, c.numbers.first().number, null, { opened = null }, c) }
}
