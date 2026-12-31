package com.mandala.net.data

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.util.LruCache
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.toBitmap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.withContext

data class AppEntry(val packageName: String, val label: String, val uid: Int, val system: Boolean)

/** Aplikasi terpasang yang memakai internet. */
class AppCatalog(private val context: Context, scope: CoroutineScope) {
    private val pm = context.packageManager
    private val icons = LruCache<String, Bitmap>(200)

    val all: StateFlow<List<AppEntry>?> = callbackFlow {
        val receiver =
            object : BroadcastReceiver() {
                override fun onReceive(c: Context, i: Intent) {
                    trySend(Unit)
                }
            }
        val filter =
            IntentFilter().apply {
                addAction(Intent.ACTION_PACKAGE_ADDED)
                addAction(Intent.ACTION_PACKAGE_REMOVED)
                addDataScheme("package")
            }
        ContextCompat.registerReceiver(context, receiver, filter, ContextCompat.RECEIVER_EXPORTED)
        trySend(Unit)
        awaitClose { context.unregisterReceiver(receiver) }
    }
        .conflate()
        .map<Unit, List<AppEntry>?> { load() }
        .flowOn(Dispatchers.IO)
        .stateIn(scope, SharingStarted.WhileSubscribed(60_000), null)

    fun load(): List<AppEntry> =
        pm.getInstalledApplications(0)
            .filter {
                it.packageName != context.packageName &&
                    pm.checkPermission(android.Manifest.permission.INTERNET, it.packageName) ==
                        PackageManager.PERMISSION_GRANTED
            }
            .map {
                val system =
                    it.flags and ApplicationInfo.FLAG_SYSTEM != 0 &&
                        pm.getLaunchIntentForPackage(it.packageName) == null
                AppEntry(it.packageName, it.loadLabel(pm).toString(), it.uid, system)
            }
            .sortedBy { it.label.lowercase() }

    fun label(packageName: String): String = runCatching {
        pm.getApplicationInfo(packageName, 0).loadLabel(pm).toString()
    }
        .getOrDefault(packageName)

    fun packageOf(uid: Int): String? = runCatching {
        pm.getPackagesForUid(uid)?.firstOrNull()
    }
        .getOrNull()

    suspend fun icon(packageName: String): Bitmap? =
        icons[packageName]
            ?: withContext(Dispatchers.IO) {
                runCatching { pm.getApplicationIcon(packageName).toBitmap(96, 96) }
                    .getOrNull()
                    ?.also {
                        icons.put(packageName, it)
                    }
            }
}
