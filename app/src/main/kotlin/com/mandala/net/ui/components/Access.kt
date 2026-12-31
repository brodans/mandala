package com.mandala.net.ui.components

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.net.VpnService
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableIntState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.app.ActivityCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.mandala.net.graph
import com.mandala.net.platform.Access
import com.mandala.net.platform.Special
import com.mandala.net.platform.openFirst

tailrec fun Context.activity(): Activity? =
    when (this) {
        is Activity -> this
        is ContextWrapper -> baseContext.activity()
        else -> null
    }

/** Angka yang naik setiap kali layar kembali terlihat, supaya status izin dibaca ulang. */
@Composable
fun rememberResumeCount(): MutableIntState {
    val count = remember { mutableIntStateOf(0) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { count.intValue++ }
    return count
}

/**
 * Meminta beberapa kelompok izin; membuka Setelan bila Android tidak mau menampilkan dialog lagi.
 */
@Composable
fun rememberAccessRequest(onResult: () -> Unit = {}): (List<Access>) -> Unit {
    val context = LocalContext.current
    var asked by remember { mutableStateOf<List<Access>>(emptyList()) }
    val launcher =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
            result ->
            val activity = context.activity()
            val stuck =
                activity != null &&
                    result.isNotEmpty() &&
                    result.values.none { it } &&
                    result.keys.none {
                        ActivityCompat.shouldShowRequestPermissionRationale(activity, it)
                    }
            if (stuck && asked.any { !it.granted(context) })
                context.openFirst(Special.appIntent(context))
            graph.contacts.refresh()
            graph.calls.refresh()
            onResult()
        }
    return { list ->
        asked = list
        val need = list.filter { !it.granted(context) }.flatMap { it.permissions }.distinct()
        if (need.isEmpty()) onResult() else launcher.launch(need.toTypedArray())
    }
}

/** Kartu permintaan izin; tidak tampil bila izinnya sudah ada. */
@Composable
fun AccessNotice(access: Access, onGranted: () -> Unit = {}) {
    val context = LocalContext.current
    val resumed = rememberResumeCount()
    val granted = remember(resumed.intValue) { access.granted(context) }
    val request = rememberAccessRequest {
        resumed.intValue++
        if (access.granted(context)) onGranted()
    }
    if (!granted)
        Notice(
            "Izin ${access.title.lowercase()} dibutuhkan",
            access.why + ".",
            Icons.Rounded.Lock,
            action = "Izinkan",
        ) {
            request(listOf(access))
        }
}

/** Izin yang belum diberikan, dibaca ulang setiap kali layar kembali tampil. */
@Composable
fun rememberMissing(vararg wanted: Access): List<Access> {
    val context = LocalContext.current
    val resumed = rememberResumeCount()
    return remember(resumed.intValue, *wanted) { wanted.filterNot { it.granted(context) } }
}

/** Menjalankan sesuatu setelah pengguna menyetujui dialog VPN Android. */
@Composable
fun rememberVpnRequest(onDenied: () -> Unit = {}): (() -> Unit) -> Unit {
    val context = LocalContext.current
    var next by remember { mutableStateOf<(() -> Unit)?>(null) }
    val launcher =
        rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
            if (it.resultCode == Activity.RESULT_OK) next?.invoke() else onDenied()
            next = null
        }
    return { action ->
        val intent: Intent? = runCatching { VpnService.prepare(context) }.getOrNull()
        if (intent == null) action()
        else {
            next = action
            launcher.launch(intent)
        }
    }
}

/** Meminta Mandala dijadikan aplikasi Telepon default. */
@Composable
fun rememberDialerRequest(onResult: (Boolean) -> Unit = {}): () -> Unit {
    val context = LocalContext.current
    val launcher =
        rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
            graph.contacts.refresh()
            graph.calls.refresh()
            onResult(Special.isDefaultDialer(context))
        }
    return {
        val intent = Special.dialerIntent(context)
        if (intent == null)
            context.openFirst(Intent(android.provider.Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS))
        else
            runCatching { launcher.launch(intent) }
                .onFailure {
                    context.openFirst(
                        Intent(android.provider.Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)
                    )
                }
    }
}
