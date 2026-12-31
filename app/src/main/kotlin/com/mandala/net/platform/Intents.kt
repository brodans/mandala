package com.mandala.net.platform

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PersistableBundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File

/** Membuka layar pertama yang tersedia; false bila tidak satu pun ada. */
fun Context.openFirst(vararg intents: Intent): Boolean = intents.any { intent ->
    runCatching { startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
}

fun Context.toast(text: String) = Toast.makeText(this, text, Toast.LENGTH_SHORT).show()

fun Context.copyText(label: String, text: String, secret: Boolean = false) {
    val clip = ClipData.newPlainText(label, text)
    if (secret && Build.VERSION.SDK_INT >= 33)
        clip.description.extras =
            PersistableBundle().apply { putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true) }
    getSystemService(ClipboardManager::class.java).setPrimaryClip(clip)
    // Android 13 ke atas sudah menampilkan tandanya sendiri.
    if (Build.VERSION.SDK_INT < 33) toast("Disalin")
}

fun Context.shareText(title: String, text: String) {
    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
    openFirst(Intent.createChooser(send, title))
}

fun Context.shareFile(name: String, mime: String, content: String) {
    val dir = File(cacheDir, "bagikan").apply { mkdirs() }
    val file = File(dir, name.replace(Regex("""[^\w.\- ]"""), "_")).apply { writeText(content) }
    val uri = FileProvider.getUriForFile(this, "$packageName.berkas", file)
    val send =
        Intent(Intent.ACTION_SEND)
            .setType(mime)
            .putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = ClipData.newRawUri(name, uri)
    openFirst(Intent.createChooser(send, name))
}

fun Context.openWeb(url: String) = openFirst(Intent(Intent.ACTION_VIEW, Uri.parse(url)))

fun Context.vibrate(ms: Long) {
    val vibrator =
        if (Build.VERSION.SDK_INT >= 31)
            getSystemService(VibratorManager::class.java).defaultVibrator
        else @Suppress("DEPRECATION") getSystemService(Vibrator::class.java)
    vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
}
