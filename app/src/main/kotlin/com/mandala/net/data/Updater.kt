package com.mandala.net.data

import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.os.Build
import androidx.core.content.ContextCompat
import com.mandala.core.update.Release
import com.mandala.core.update.Releases
import com.mandala.net.BuildConfig
import com.mandala.net.Graph
import com.mandala.net.platform.Notifications
import com.mandala.net.service.CallCenter
import com.mandala.net.service.InstallReceiver
import com.mandala.net.service.UpdateService
import com.mandala.net.ui.Screen
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.withContext
import okhttp3.Request

enum class UpdatePhase {
    IDLE,
    CHECKING,
    CURRENT,
    AVAILABLE,
    DOWNLOADING,
    READY,
    INSTALLING,
}

data class UpdateView(
    val phase: UpdatePhase = UpdatePhase.IDLE,
    val release: Release? = null,
    val received: Long = 0,
    val total: Long = 0,
    val bytesPerSecond: Long = 0,
    val problem: String? = null,
) {
    val fraction: Float
        get() = if (total > 0) (received.toFloat() / total).coerceIn(0f, 1f) else 0f

    val waiting: Boolean
        get() = release != null && phase != UpdatePhase.CURRENT
}

/** Mencari rilis baru di GitHub, mengunduhnya, memeriksanya, lalu memasangnya. */
class Updater(private val graph: Graph) {
    private val context = graph.context
    private val folder = File(context.filesDir, "pembaruan")
    private val state = MutableStateFlow(UpdateView())
    private val checking = Mutex()
    val flow: StateFlow<UpdateView> = state.asStateFlow()

    /** Lembar pembaruan terbuka. */
    val sheet = MutableStateFlow(false)

    private val busy: Boolean
        get() =
            state.value.phase in
                listOf(UpdatePhase.DOWNLOADING, UpdatePhase.READY, UpdatePhase.INSTALLING)

    /** Dipanggil saat aplikasi dibuka; paling sering sekali tiap enam jam. */
    fun checkIfDue() {
        val since = System.currentTimeMillis() - graph.settings.updateCheckedAt.value.toLongOrZero()
        if (!graph.settings.updateAuto.value || since in 0 until CHECK_EVERY_MS) return
        graph.scope.launch { check() }
    }

    private fun String.toLongOrZero() = toLongOrNull() ?: 0

    /** Mengembalikan rilis yang lebih baru, atau null. */
    suspend fun check(): Release? {
        if (busy || !checking.tryLock()) return state.value.release
        val before = state.value
        try {
            state.value = before.copy(phase = UpdatePhase.CHECKING, problem = null)
            val latest = withContext(Dispatchers.IO) { latest() }
            graph.settings.updateCheckedAt.value = System.currentTimeMillis().toString()
            val fresh = latest?.takeIf { Releases.isNewer(it.version, BuildConfig.VERSION_NAME) }
            if (fresh == null) {
                state.value = UpdateView(UpdatePhase.CURRENT)
                folder.deleteRecursively()
                return null
            }
            // Unduhan yang sudah selesai sebelum aplikasi ditutup langsung siap dipasang.
            val ready =
                withContext(Dispatchers.IO) {
                    val f = file(fresh)
                    f.exists() && runCatching { verify(f, fresh) }.isSuccess
                }
            state.value =
                UpdateView(
                    if (ready) UpdatePhase.READY else UpdatePhase.AVAILABLE,
                    fresh,
                    total = fresh.bytes,
                )
            return fresh
        } catch (e: CancellationException) {
            state.value = before
            throw e
        } catch (_: IOException) {
            state.value = failed(before, "GitHub tidak bisa dihubungi. Periksa internet Anda.")
        } catch (_: IllegalArgumentException) {
            state.value = failed(before, "Data rilis dari GitHub tidak dikenali.")
        } finally {
            checking.unlock()
        }
        return null
    }

    private fun failed(before: UpdateView, message: String) =
        before.copy(
            phase = if (before.release != null) UpdatePhase.AVAILABLE else UpdatePhase.IDLE,
            problem = message,
        )

    private fun latest(): Release? {
        val api =
            Request.Builder()
                .url("https://api.github.com/repos/$REPO/releases/latest")
                .header("Accept", "application/vnd.github+json")
                .build()
        graph.http.newCall(api).execute().use { r ->
            if (r.isSuccessful) return Releases.parse(r.body.string())
            if (r.code == 404) return null
        }
        // API dibatasi per alamat IP, dan banyak HP berbagi satu IP operator.
        val page = Request.Builder().url("https://github.com/$REPO/releases/latest").head().build()
        graph.http.newBuilder().followRedirects(false).build().newCall(page).execute().use { r ->
            val target = r.header("Location") ?: throw IOException("HTTP ${r.code}")
            return Releases.fromRedirect(target)
        }
    }

    fun startDownload() {
        val v = state.value
        if (v.release == null || v.phase != UpdatePhase.AVAILABLE) return
        state.update { it.copy(phase = UpdatePhase.DOWNLOADING, problem = null, received = 0) }
        runCatching {
            ContextCompat.startForegroundService(
                context,
                Intent(context, UpdateService::class.java),
            )
        }
            .onFailure {
                state.update {
                    it.copy(phase = UpdatePhase.AVAILABLE, problem = "Unduhan tidak bisa dimulai.")
                }
            }
    }

    fun cancelDownload() {
        UpdateService.current?.cancelDownload()
    }

    private fun file(r: Release) = File(folder, "Mandala-${r.version}.apk")

    /** Dijalankan oleh [UpdateService]. Unduhan yang terputus dilanjutkan dari bagian terakhir. */
    internal suspend fun download() =
        withContext(Dispatchers.IO) {
            val release = state.value.release ?: return@withContext
            val target = file(release)
            val part = File(folder, target.name + ".bagian")
            try {
                folder.mkdirs()
                folder.listFiles()?.forEach { if (it != part) it.delete() }
                fetch(release, part)
                verify(part, release)
                if (!part.renameTo(target)) throw IOException("Berkas tidak bisa disimpan")
                state.update { it.copy(phase = UpdatePhase.READY, bytesPerSecond = 0) }
                Notifications.alert(
                    context,
                    READY_ID,
                    "Mandala ${release.version} siap dipasang",
                    "Buka Mandala lalu ketuk Pasang.",
                    Screen.HOME,
                )
            } catch (e: CancellationException) {
                state.update {
                    it.copy(phase = UpdatePhase.AVAILABLE, bytesPerSecond = 0, problem = null)
                }
                throw e
            } catch (e: BadFile) {
                part.delete()
                stopped(e.message!!)
            } catch (_: IOException) {
                stopped("Unduhan terputus. Ketuk Unduh untuk melanjutkan.")
            }
        }

    private fun stopped(message: String) = state.update {
        it.copy(phase = UpdatePhase.AVAILABLE, bytesPerSecond = 0, problem = message)
    }

    private suspend fun fetch(release: Release, part: File) {
        val have = part.length()
        if (release.bytes in 1..have) {
            if (have == release.bytes) return
            part.delete()
        }
        val from = part.length()
        val request =
            Request.Builder()
                .url(release.url)
                .apply { if (from > 0) header("Range", "bytes=$from-") }
                .build()
        graph.http.newCall(request).execute().use { r ->
            if (r.code == 416) throw BadFile("Berkas unduhan berubah. Unduh ulang.")
            if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
            val resumed = r.code == 206
            var done = if (resumed) from else 0L
            val length = r.body.contentLength()
            val total = if (length > 0) done + length else release.bytes
            var windowAt = System.nanoTime()
            var windowBytes = 0L
            java.io.FileOutputStream(part, resumed).use { out ->
                val source = r.body.byteStream()
                val buffer = ByteArray(64 * 1024)
                while (true) {
                    currentCoroutineContext().ensureActive()
                    val n = source.read(buffer)
                    if (n < 0) break
                    out.write(buffer, 0, n)
                    done += n
                    windowBytes += n
                    val now = System.nanoTime()
                    if (now - windowAt >= 400_000_000L) {
                        val rate = windowBytes * 1_000_000_000L / (now - windowAt)
                        state.update {
                            it.copy(received = done, total = total, bytesPerSecond = rate)
                        }
                        windowAt = now
                        windowBytes = 0
                    }
                }
            }
            if (total > 0 && done < total) throw IOException("Terputus")
            state.update { it.copy(received = done, total = maxOf(total, done)) }
        }
    }

    private class BadFile(message: String) : Exception(message)

    /** Berkas harus utuh, aplikasi yang sama, dan ditandatangani kunci yang sama. */
    private fun verify(file: File, release: Release) {
        if (release.sha256 != null) {
            val digest = MessageDigest.getInstance("SHA-256")
            file.inputStream().use { input ->
                val buffer = ByteArray(64 * 1024)
                while (true) {
                    val n = input.read(buffer)
                    if (n < 0) break
                    digest.update(buffer, 0, n)
                }
            }
            val hash = digest.digest().joinToString("") { "%02x".format(it) }
            if (!hash.equals(release.sha256, true)) throw BadFile("Berkas rusak. Unduh ulang.")
        }
        val pm = context.packageManager
        @Suppress("DEPRECATION")
        val flag =
            if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES
            else PackageManager.GET_SIGNATURES
        val apk =
            pm.getPackageArchiveInfo(file.path, flag) ?: throw BadFile("Berkas pembaruan rusak.")
        val own = pm.getPackageInfo(context.packageName, flag)
        if (apk.packageName != own.packageName) throw BadFile("Berkas ini bukan Mandala.")
        val signers = apk.signers()
        if (signers.isEmpty() || signers != own.signers())
            throw BadFile("Tanda tangan pembaruan tidak cocok, jadi pemasangan dibatalkan.")
    }

    @Suppress("DEPRECATION")
    private fun PackageInfo.signers(): Set<Signature> =
        (if (Build.VERSION.SDK_INT >= 28) signingInfo?.apkContentsSigners else signatures)
            .orEmpty()
            .toSet()

    /** Mengembalikan pesan bila belum bisa dipasang. */
    fun install(): String? {
        val v = state.value
        val release = v.release ?: return null
        if (v.phase != UpdatePhase.READY) return null
        if (CallCenter.flow.value.any { it.live } || graph.redial.flow.value.running)
            return "Selesaikan dulu telepon yang sedang berjalan."
        state.update { it.copy(phase = UpdatePhase.INSTALLING, problem = null) }
        graph.scope.launch(Dispatchers.IO) {
            try {
                val file = file(release)
                verify(file, release)
                commit(file)
            } catch (e: Exception) {
                installFailed(e.message ?: "Android menolak pemasangan.")
            }
        }
        return null
    }

    private fun commit(file: File) {
        val installer = context.packageManager.packageInstaller
        installer.mySessions.forEach { runCatching { installer.abandonSession(it.sessionId) } }
        val params =
            PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                setAppPackageName(context.packageName)
                setSize(file.length())
                // Android 12 ke atas boleh memperbarui tanpa dialog bila Mandala yang memasangnya.
                if (Build.VERSION.SDK_INT >= 31)
                    setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
            }
        val id = installer.createSession(params)
        installer.openSession(id).use { session ->
            session.openWrite("mandala.apk", 0, file.length()).use { out ->
                file.inputStream().use { it.copyTo(out, 64 * 1024) }
                session.fsync(out)
            }
            val flags =
                PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
            val result =
                PendingIntent.getBroadcast(
                    context,
                    id,
                    Intent(context, InstallReceiver::class.java),
                    flags,
                )
            session.commit(result.intentSender)
        }
    }

    internal fun installFailed(message: String?) {
        // Berkasnya tetap ada, jadi pemasangan bisa dicoba lagi tanpa mengunduh ulang.
        state.update { it.copy(phase = UpdatePhase.READY, problem = message) }
    }

    /** Membersihkan berkas setelah versi baru berjalan. */
    fun onReplaced() {
        folder.deleteRecursively()
        Notifications.cancel(context, READY_ID)
        Notifications.alert(
            context,
            DONE_ID,
            "Mandala sudah diperbarui",
            "Sekarang memakai versi ${BuildConfig.VERSION_NAME}.",
            Screen.HOME,
        )
        graph.log(EventKind.SYSTEM, "Aplikasi diperbarui", "Versi ${BuildConfig.VERSION_NAME}")
    }

    fun announce(release: Release) =
        Notifications.alert(
            context,
            READY_ID,
            "Mandala ${release.version} tersedia",
            "Ketuk untuk melihat isinya dan mengunduhnya.",
            Screen.HOME,
        )

    companion object {
        const val REPO = "brodans/mandala"
        private const val CHECK_EVERY_MS = 6 * 3600_000L
        private const val READY_ID = 3001
        private const val DONE_ID = 3002
    }
}
