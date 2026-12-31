package com.mandala.net.service

import android.app.Service
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.content.IntentCompat
import com.mandala.core.text.Formats
import com.mandala.net.data.UpdatePhase
import com.mandala.net.data.UpdateView
import com.mandala.net.graph
import com.mandala.net.platform.Notifications
import com.mandala.net.ui.Screen
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Menjaga unduhan pembaruan tetap berjalan saat aplikasi ditinggalkan. */
class UpdateService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var work: Job? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        current = this
        val type =
            if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
        Notifications.startForeground(
            this,
            Notifications.ID_UPDATE,
            notification(graph.updater.flow.value),
            type,
        )
        if (intent?.action == CANCEL) {
            cancelDownload()
            return START_NOT_STICKY
        }
        if (work?.isActive == true) return START_NOT_STICKY
        work = scope.launch {
            val progress = launch {
                graph.updater.flow.collect {
                    if (it.phase == UpdatePhase.DOWNLOADING)
                        Notifications.show(
                            this@UpdateService,
                            Notifications.ID_UPDATE,
                            notification(it),
                        )
                }
            }
            try {
                graph.updater.download()
            } finally {
                progress.cancel()
                finish()
            }
        }
        return START_NOT_STICKY
    }

    fun cancelDownload() {
        val running = work
        if (running?.isActive == true) running.cancel() else finish()
    }

    /** Android 15 membatasi lama layanan unduhan. */
    override fun onTimeout(startId: Int, fgsType: Int) = cancelDownload()

    private fun finish() {
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        scope.cancel()
        if (current === this) current = null
        super.onDestroy()
    }

    private fun notification(v: UpdateView) =
        Notifications.ongoing(this, Notifications.UPDATE, Screen.HOME)
            .setContentTitle("Mengunduh Mandala ${v.release?.version.orEmpty()}")
            .setContentText(
                if (v.total > 0) "${Formats.bytes(v.received)} dari ${Formats.bytes(v.total)}"
                else "Memulai unduhan"
            )
            .setProgress(100, (v.fraction * 100).toInt(), v.received == 0L)
            .addAction(
                0,
                "Batal",
                Notifications.service(this, UpdateService::class.java, CANCEL, 61),
            )
            .build()

    companion object {
        private const val CANCEL = "com.mandala.net.UNDUHAN_BATAL"

        @Volatile
        var current: UpdateService? = null
            private set
    }
}

/** Hasil pemasangan dari Android. */
class InstallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (
            val status =
                intent.getIntExtra(
                    PackageInstaller.EXTRA_STATUS,
                    PackageInstaller.STATUS_FAILURE,
                )
        ) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val dialog =
                    IntentCompat.getParcelableExtra(
                        intent,
                        Intent.EXTRA_INTENT,
                        Intent::class.java,
                    )
                val opened = runCatching {
                    context.startActivity(dialog!!.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                }
                    .isSuccess
                if (!opened) graph.updater.installFailed("Dialog pemasangan tidak bisa dibuka.")
            }
            PackageInstaller.STATUS_SUCCESS -> Unit
            PackageInstaller.STATUS_FAILURE_ABORTED ->
                graph.updater.installFailed("Pemasangan dibatalkan.")
            PackageInstaller.STATUS_FAILURE_STORAGE ->
                graph.updater.installFailed("Ruang penyimpanan tidak cukup.")
            PackageInstaller.STATUS_FAILURE_CONFLICT,
            PackageInstaller.STATUS_FAILURE_INCOMPATIBLE ->
                graph.updater.installFailed("Pembaruan ini tidak cocok dengan HP Anda.")
            else ->
                graph.updater.installFailed(
                    intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
                        ?: "Android menolak pemasangan ($status)."
                )
        }
    }
}

/** Pemeriksaan pembaruan di latar belakang, dua kali sehari. */
class UpdateJob : JobService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    override fun onStartJob(params: JobParameters): Boolean {
        scope.launch {
            val found = graph.updater.check()
            // Satu versi cukup diberitahukan sekali.
            if (found != null && graph.settings.updateAnnounced.value != found.version) {
                graph.settings.updateAnnounced.value = found.version
                graph.updater.announce(found)
            }
            jobFinished(params, false)
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        scope.cancel()
        return true
    }

    companion object {
        private const val ID = 701

        fun sync(context: Context) {
            val scheduler = context.getSystemService(JobScheduler::class.java)
            if (!graph.settings.updateAuto.value) {
                scheduler.cancel(ID)
                return
            }
            if (scheduler.getPendingJob(ID) != null) return
            scheduler.schedule(
                JobInfo.Builder(ID, ComponentName(context, UpdateJob::class.java))
                    .setPeriodic(12 * 3600_000L)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .build()
            )
        }
    }
}
