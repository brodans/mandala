package com.mandala.net.data

import android.content.ContentValues
import android.content.Context
import android.content.SharedPreferences
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json

val AppJson = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
    coerceInputValues = true
}

/** Satu setelan yang tersimpan permanen dan bisa diamati. */
class Pref<T>(
    private val prefs: SharedPreferences,
    private val key: String,
    private val default: T,
    private val encode: (T) -> String,
    private val decode: (String) -> T,
) {
    private val state = MutableStateFlow(read())
    val flow: StateFlow<T> = state.asStateFlow()

    var value: T
        get() = state.value
        set(v) {
            state.value = v
            prefs.edit().putString(key, encode(v)).apply()
        }

    fun update(change: (T) -> T) {
        value = change(value)
    }

    /** Setelan rusak diganti bawaan agar aplikasi tetap terbuka. */
    private fun read(): T =
        prefs.getString(key, null)?.let { raw ->
            runCatching { decode(raw) }
                .onFailure { Log.w("Mandala", "Setelan $key rusak", it) }
                .getOrNull()
        } ?: default
}

class PrefFile(context: Context, name: String) {
    private val prefs = context.getSharedPreferences(name, Context.MODE_PRIVATE)

    fun bool(key: String, default: Boolean) =
        Pref(prefs, key, default, { it.toString() }, { it.toBooleanStrict() })

    fun int(key: String, default: Int) =
        Pref(prefs, key, default, { it.toString() }, { it.toInt() })

    fun text(key: String, default: String) = Pref(prefs, key, default, { it }, { it })

    fun <T : Enum<T>> choice(key: String, default: T, entries: List<T>) =
        Pref(prefs, key, default, { it.name }, { raw -> entries.first { it.name == raw } })

    fun <T> json(key: String, default: T, serializer: KSerializer<T>) =
        Pref(
            prefs,
            key,
            default,
            { AppJson.encodeToString(serializer, it) },
            { AppJson.decodeFromString(serializer, it) },
        )
}

/** Basis data catatan. Setiap baris berisi jenis, waktu, dan isi JSON. */
class RecordDb(context: Context) : SQLiteOpenHelper(context, "mandala.db", null, 1) {
    override fun onConfigure(db: SQLiteDatabase) {
        db.enableWriteAheadLogging()
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            "CREATE TABLE records (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL)"
        )
        db.execSQL("CREATE INDEX records_kind ON records (kind, at DESC)")
    }

    override fun onUpgrade(db: SQLiteDatabase, old: Int, new: Int) = Unit
}

data class Record<T>(val id: Long, val at: Long, val value: T)

/** Riwayat satu jenis catatan, terbaru di depan, dengan jumlah terbatas. */
class Journal<T>(
    private val db: RecordDb,
    private val scope: CoroutineScope,
    private val kind: String,
    private val serializer: KSerializer<T>,
    private val limit: Int = 500,
) {
    private val state = MutableStateFlow<List<Record<T>>>(emptyList())
    private val lock = Mutex()
    val flow: StateFlow<List<Record<T>>> = state.asStateFlow()

    init {
        scope.launch(Dispatchers.IO) { lock.withLock { state.value = load() } }
    }

    fun add(value: T, at: Long = System.currentTimeMillis()) {
        scope.launch(Dispatchers.IO) {
            lock.withLock {
                val row =
                    ContentValues().apply {
                        put("kind", kind)
                        put("at", at)
                        put("body", AppJson.encodeToString(serializer, value))
                    }
                val id = db.writableDatabase.insert("records", null, row)
                state.update { (listOf(Record(id, at, value)) + it).take(limit) }
                db.writableDatabase.execSQL(
                    "DELETE FROM records WHERE kind = ? AND id NOT IN (SELECT id FROM records WHERE kind = ? ORDER BY at DESC, id DESC LIMIT $limit)",
                    arrayOf(kind, kind),
                )
            }
        }
    }

    fun remove(id: Long) {
        scope.launch(Dispatchers.IO) {
            lock.withLock {
                db.writableDatabase.delete("records", "id = ?", arrayOf(id.toString()))
                state.update { list -> list.filter { it.id != id } }
            }
        }
    }

    fun clear() {
        scope.launch(Dispatchers.IO) {
            lock.withLock {
                db.writableDatabase.delete("records", "kind = ?", arrayOf(kind))
                state.value = emptyList()
            }
        }
    }

    private fun load(): List<Record<T>> =
        db.readableDatabase
            .rawQuery(
                "SELECT id, at, body FROM records WHERE kind = ? ORDER BY at DESC, id DESC LIMIT $limit",
                arrayOf(kind),
            )
            .use { c ->
                buildList {
                    while (c.moveToNext()) runCatching {
                        AppJson.decodeFromString(serializer, c.getString(2))
                    }
                        .onSuccess { add(Record(c.getLong(0), c.getLong(1), it)) }
                }
            }
}
