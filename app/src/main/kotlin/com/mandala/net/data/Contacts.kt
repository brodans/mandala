package com.mandala.net.data

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.BlockedNumberContract
import android.provider.CallLog
import android.provider.ContactsContract
import android.provider.ContactsContract.CommonDataKinds.Phone
import androidx.core.content.ContextCompat
import com.mandala.core.phone.Numbers
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class PhoneNumber(val number: String, val type: String)

data class Contact(
    val id: Long,
    val lookup: String,
    val name: String,
    val photo: Uri?,
    val starred: Boolean,
    val numbers: List<PhoneNumber>,
) {
    val uri: Uri
        get() = ContactsContract.Contacts.getLookupUri(id, lookup)

    val initials: String
        get() =
            name
                .split(' ')
                .filter { it.firstOrNull()?.isLetter() == true }
                .let { w ->
                    (listOfNotNull(w.firstOrNull()) + listOfNotNull(w.drop(1).lastOrNull()))
                        .joinToString("") {
                            it.take(1).uppercase()
                        }
                }
}

/** Mengirim sinyal awal lalu setiap kali isi [uri] berubah. */
private fun Context.watch(uri: Uri): Flow<Unit> = callbackFlow {
    val observer =
        object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(self: Boolean) {
                trySend(Unit)
            }
        }
    runCatching { contentResolver.registerContentObserver(uri, true, observer) }
    trySend(Unit)
    awaitClose { contentResolver.unregisterContentObserver(observer) }
}
    .conflate()

class Contacts(private val context: Context, scope: CoroutineScope) {
    private val kick = MutableStateFlow(0)

    val all: StateFlow<List<Contact>> =
        combine(context.watch(ContactsContract.Contacts.CONTENT_URI), kick) { _, _ -> load() }
            .flowOn(Dispatchers.IO)
            .stateIn(scope, SharingStarted.WhileSubscribed(30_000), emptyList())

    val allowed: Boolean
        get() =
            ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CONTACTS) ==
                PackageManager.PERMISSION_GRANTED

    /** Dipanggil setelah izin diberikan. */
    fun refresh() {
        kick.value++
    }

    private fun load(): List<Contact> {
        if (!allowed) return emptyList()
        val columns =
            arrayOf(
                Phone.CONTACT_ID,
                Phone.LOOKUP_KEY,
                Phone.DISPLAY_NAME_PRIMARY,
                Phone.PHOTO_THUMBNAIL_URI,
                Phone.STARRED,
                Phone.NUMBER,
                Phone.TYPE,
                Phone.LABEL,
            )
        val out = LinkedHashMap<Long, Contact>()
        context.contentResolver
            .query(
                Phone.CONTENT_URI,
                columns,
                null,
                null,
                "${Phone.SORT_KEY_PRIMARY} COLLATE LOCALIZED",
            )
            ?.use { c ->
                while (c.moveToNext()) {
                    val id = c.getLong(0)
                    val number = c.getString(5) ?: continue
                    val type =
                        Phone.getTypeLabel(context.resources, c.getInt(6), c.getString(7))
                            .toString()
                    val old = out[id]
                    out[id] =
                        if (old == null)
                            Contact(
                                id,
                                c.getString(1).orEmpty(),
                                c.getString(2) ?: number,
                                c.getString(3)?.let(Uri::parse),
                                c.getInt(4) == 1,
                                listOf(PhoneNumber(number, type)),
                            )
                        else if (old.numbers.any { Numbers.same(it.number, number) }) old
                        else old.copy(numbers = old.numbers + PhoneNumber(number, type))
                }
            }
        return out.values.toList()
    }

    /** Pencarian langsung ke sistem, cepat walau daftar belum dimuat. */
    fun find(number: String): Contact? {
        if (!allowed || number.isBlank()) return null
        val uri =
            Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(number),
            )
        val columns =
            arrayOf(
                ContactsContract.PhoneLookup.CONTACT_ID,
                ContactsContract.PhoneLookup.LOOKUP_KEY,
                ContactsContract.PhoneLookup.DISPLAY_NAME,
                ContactsContract.PhoneLookup.PHOTO_URI,
                ContactsContract.PhoneLookup.STARRED,
            )
        return runCatching {
            context.contentResolver.query(uri, columns, null, null, null)?.use { c ->
                if (!c.moveToFirst()) null
                else
                    Contact(
                        c.getLong(0),
                        c.getString(1).orEmpty(),
                        c.getString(2) ?: number,
                        c.getString(3)?.let(Uri::parse),
                        c.getInt(4) == 1,
                        listOf(PhoneNumber(number, "")),
                    )
            }
        }
            .getOrNull()
    }
}

enum class CallKind(val label: String) {
    INCOMING("Masuk"),
    OUTGOING("Keluar"),
    MISSED("Tak terjawab"),
    REJECTED("Ditolak"),
    BLOCKED("Diblokir"),
    VOICEMAIL("Pesan suara"),
}

data class CallEntry(
    val ids: List<Long>,
    val number: String,
    val name: String?,
    val photo: Uri?,
    val kind: CallKind,
    val at: Long,
    val seconds: Long,
    val sim: String?,
    val count: Int,
)

class CallHistory(private val context: Context, private val scope: CoroutineScope) {
    private val kick = MutableStateFlow(0)

    val all: StateFlow<List<CallEntry>> =
        combine(context.watch(CallLog.Calls.CONTENT_URI), kick) { _, _ -> load() }
            .map(::group)
            .flowOn(Dispatchers.IO)
            .stateIn(scope, SharingStarted.WhileSubscribed(30_000), emptyList())

    val allowed: Boolean
        get() =
            ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CALL_LOG) ==
                PackageManager.PERMISSION_GRANTED

    fun refresh() {
        kick.value++
    }

    private fun load(): List<CallEntry> {
        if (!allowed) return emptyList()
        val columns =
            arrayOf(
                CallLog.Calls._ID,
                CallLog.Calls.NUMBER,
                CallLog.Calls.CACHED_NAME,
                CallLog.Calls.CACHED_PHOTO_URI,
                CallLog.Calls.TYPE,
                CallLog.Calls.DATE,
                CallLog.Calls.DURATION,
                CallLog.Calls.PHONE_ACCOUNT_ID,
            )
        val out = mutableListOf<CallEntry>()
        context.contentResolver
            .query(CallLog.Calls.CONTENT_URI, columns, null, null, "${CallLog.Calls.DATE} DESC")
            ?.use { c ->
                while (c.moveToNext() && out.size < LIMIT) out +=
                    CallEntry(
                        ids = listOf(c.getLong(0)),
                        number = c.getString(1).orEmpty(),
                        name = c.getString(2)?.ifBlank { null },
                        photo = c.getString(3)?.let(Uri::parse),
                        kind =
                            when (c.getInt(4)) {
                                CallLog.Calls.INCOMING_TYPE,
                                CallLog.Calls.ANSWERED_EXTERNALLY_TYPE -> CallKind.INCOMING
                                CallLog.Calls.OUTGOING_TYPE -> CallKind.OUTGOING
                                CallLog.Calls.REJECTED_TYPE -> CallKind.REJECTED
                                CallLog.Calls.BLOCKED_TYPE -> CallKind.BLOCKED
                                CallLog.Calls.VOICEMAIL_TYPE -> CallKind.VOICEMAIL
                                else -> CallKind.MISSED
                            },
                        at = c.getLong(5),
                        seconds = c.getLong(6),
                        sim = c.getString(7),
                        count = 1,
                    )
            }
        return out
    }

    /** Panggilan beruntun ke nomor yang sama pada hari yang sama digabung. */
    private fun group(list: List<CallEntry>): List<CallEntry> {
        val out = mutableListOf<CallEntry>()
        list.forEach { e ->
            val last = out.lastOrNull()
            val joined =
                last != null &&
                    last.kind == e.kind &&
                    last.at / DAY == e.at / DAY &&
                    (last.number == e.number || Numbers.same(last.number, e.number))
            if (joined)
                out[out.lastIndex] = last!!.copy(ids = last.ids + e.ids, count = last.count + 1)
            else out += e
        }
        return out
    }

    /** Waktu panggilan masuk sebelumnya dari [number], untuk aturan panggilan berulang. */
    fun lastFrom(number: String): Long? =
        if (!allowed || number.isBlank()) null
        else
            runCatching {
                context.contentResolver
                    .query(
                        Uri.withAppendedPath(CallLog.Calls.CONTENT_FILTER_URI, Uri.encode(number)),
                        arrayOf(CallLog.Calls.DATE),
                        "${CallLog.Calls.TYPE} != ${CallLog.Calls.OUTGOING_TYPE}",
                        null,
                        "${CallLog.Calls.DATE} DESC",
                    )
                    ?.use { c -> if (c.moveToFirst()) c.getLong(0) else null }
            }
                .getOrNull()

    fun delete(entry: CallEntry) {
        scope.launch(Dispatchers.IO) {
            runCatching {
                entry.ids.forEach {
                    context.contentResolver.delete(
                        ContentUris.withAppendedId(CallLog.Calls.CONTENT_URI, it),
                        null,
                        null,
                    )
                }
            }
            refresh()
        }
    }

    fun clear() {
        scope.launch(Dispatchers.IO) {
            runCatching { context.contentResolver.delete(CallLog.Calls.CONTENT_URI, null, null) }
            refresh()
        }
    }

    fun markMissedRead() {
        scope.launch(Dispatchers.IO) {
            runCatching {
                val values =
                    android.content.ContentValues().apply {
                        put(CallLog.Calls.NEW, 0)
                        put(CallLog.Calls.IS_READ, 1)
                    }
                context.contentResolver.update(
                    CallLog.Calls.CONTENT_URI,
                    values,
                    "${CallLog.Calls.NEW} = 1 AND ${CallLog.Calls.TYPE} = ${CallLog.Calls.MISSED_TYPE}",
                    null,
                )
            }
        }
    }

    companion object {
        private const val LIMIT = 1_000
        private const val DAY = 86_400_000L

        /** Daftar blokir sistem hanya boleh diubah aplikasi Telepon default. */
        fun blockInSystem(context: Context, number: String): Boolean = runCatching {
            val values =
                android.content.ContentValues().apply {
                    put(BlockedNumberContract.BlockedNumbers.COLUMN_ORIGINAL_NUMBER, number)
                }
            context.contentResolver.insert(
                BlockedNumberContract.BlockedNumbers.CONTENT_URI,
                values,
            ) != null
        }
            .getOrDefault(false)

        fun unblockInSystem(context: Context, number: String): Boolean = runCatching {
            BlockedNumberContract.unblock(context, number) > 0
        }
            .getOrDefault(false)
    }
}
