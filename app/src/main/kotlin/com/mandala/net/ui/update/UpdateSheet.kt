package com.mandala.net.ui.update

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.InstallMobile
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.text.Formats
import com.mandala.core.update.Releases
import com.mandala.net.BuildConfig
import com.mandala.net.R
import com.mandala.net.data.UpdatePhase
import com.mandala.net.data.UpdateView
import com.mandala.net.graph
import com.mandala.net.platform.openFirst
import com.mandala.net.ui.LocalMessenger
import com.mandala.net.ui.components.Bar
import com.mandala.net.ui.components.Notice
import com.mandala.net.ui.components.PrimaryButton
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SecondaryButton
import com.mandala.net.ui.components.Sheet
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.theme.tabular
import kotlinx.coroutines.launch

/** Memasang pembaruan; bila izin sumber belum ada, izinnya diminta lalu dilanjutkan sendiri. */
@Composable
private fun rememberInstall(): () -> Unit {
    val context = LocalContext.current
    val messenger = LocalMessenger.current
    var waiting by remember { mutableStateOf(false) }
    fun install() {
        graph.updater.install()?.let(messenger::show)
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        if (waiting) {
            waiting = false
            if (context.packageManager.canRequestPackageInstalls()) install()
            else messenger.show("Izinkan Mandala memasang aplikasi untuk memperbarui")
        }
    }
    return {
        if (context.packageManager.canRequestPackageInstalls()) install()
        else {
            waiting = true
            context.openFirst(
                Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${context.packageName}"),
                )
            )
        }
    }
}

/** Lembar berisi catatan rilis, kemajuan unduhan, dan tombol pasang. */
@Composable
fun UpdateSheet() {
    val open by graph.updater.sheet.collectAsStateWithLifecycle()
    val view by graph.updater.flow.collectAsStateWithLifecycle()
    val release = view.release
    if (!open || release == null) return
    val install = rememberInstall()
    Sheet("Pembaruan Mandala", { graph.updater.sheet.value = false }) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Image(painterResource(R.drawable.logo_mandala), null, Modifier.size(52.dp))
            Column(Modifier.weight(1f)) {
                Text("Versi ${release.version}", style = MaterialTheme.typography.titleMedium)
                Text(
                    listOfNotNull(
                            "Terpasang ${BuildConfig.VERSION_NAME}",
                            release.bytes.takeIf { it > 0 }?.let(Formats::bytes),
                        )
                        .joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        view.problem?.let {
            Notice("Belum berhasil", it, Icons.Rounded.ErrorOutline, tone = Tone.ERROR)
        }
        Progress(view)
        when (view.phase) {
            UpdatePhase.DOWNLOADING ->
                SecondaryButton("Batal", graph.updater::cancelDownload, Modifier.fillMaxWidth())
            UpdatePhase.READY,
            UpdatePhase.INSTALLING ->
                PrimaryButton(
                    if (view.phase == UpdatePhase.READY) "Pasang" else "Memasang",
                    install,
                    Modifier.fillMaxWidth(),
                    Icons.Rounded.InstallMobile,
                    busy = view.phase == UpdatePhase.INSTALLING,
                )
            else ->
                PrimaryButton(
                    "Unduh",
                    graph.updater::startDownload,
                    Modifier.fillMaxWidth(),
                    Icons.Rounded.Download,
                    busy = view.phase == UpdatePhase.CHECKING,
                )
        }
        if (release.notes.isNotBlank()) {
            Text("Yang baru", style = MaterialTheme.typography.titleSmall)
            Text(
                remember(release.notes) { Releases.plain(release.notes) },
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun Progress(view: UpdateView) {
    if (view.phase != UpdatePhase.DOWNLOADING) return
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Bar(view.fraction)
        Row {
            Text(
                "${Formats.bytes(view.received)} dari ${Formats.bytes(view.total)}",
                Modifier.weight(1f),
                style = MaterialTheme.typography.bodySmall.tabular,
            )
            Text(
                "${(view.fraction * 100).toInt()}% · ${Formats.bytesPerSecond(view.bytesPerSecond)}",
                style = MaterialTheme.typography.bodySmall.tabular,
            )
        }
    }
}

/** Kartu di beranda saat ada versi baru. */
@Composable
fun UpdateNotice(view: UpdateView) {
    val version = view.release?.version ?: return
    Notice(
        if (view.phase == UpdatePhase.READY) "Mandala $version siap dipasang"
        else "Mandala $version tersedia",
        if (view.phase == UpdatePhase.DOWNLOADING)
            "Mengunduh ${(view.fraction * 100).toInt()}% · ${Formats.bytes(view.total)}"
        else "Anda memakai versi ${BuildConfig.VERSION_NAME}.",
        Icons.Rounded.SystemUpdate,
        tone = Tone.INFO,
        action =
            when (view.phase) {
                UpdatePhase.READY -> "Pasang"
                UpdatePhase.DOWNLOADING -> "Lihat"
                else -> "Perbarui"
            },
        onAction = { graph.updater.sheet.value = true },
    )
}

/** Baris versi di Pengaturan. */
@Composable
fun UpdateRow() {
    val view by graph.updater.flow.collectAsStateWithLifecycle()
    val checkedAt by graph.settings.updateCheckedAt.flow.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val last = checkedAt.toLongOrNull()
    RowItem(
        "Mandala ${BuildConfig.VERSION_NAME}",
        detail =
            when {
                view.phase == UpdatePhase.CHECKING -> "Memeriksa pembaruan"
                view.waiting -> "Versi ${view.release?.version} tersedia"
                view.problem != null -> view.problem
                last != null ->
                    "Sudah terbaru · diperiksa ${Formats.ago(last, System.currentTimeMillis())}"
                else -> "Ketuk untuk memeriksa pembaruan"
            },
        icon = Icons.Rounded.SystemUpdate,
        tone = if (view.waiting) Tone.WARNING else Tone.SUCCESS,
        onClick = {
            if (view.waiting) graph.updater.sheet.value = true
            else
                scope.launch { if (graph.updater.check() != null) graph.updater.sheet.value = true }
        },
    )
}
