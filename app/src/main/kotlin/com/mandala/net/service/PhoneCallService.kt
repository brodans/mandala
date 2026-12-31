package com.mandala.net.service

import android.app.Notification
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.InCallService
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import androidx.core.graphics.drawable.IconCompat
import com.mandala.core.text.Formats
import com.mandala.net.platform.Notifications
import com.mandala.net.ui.Screen
import com.mandala.net.ui.phone.InCallActivity

/** Diikat sistem setiap kali ada panggilan, selama Mandala menjadi aplikasi Telepon default. */
class PhoneCallService : InCallService() {
    private var shownFor = 0
    private var foreground = false
    private var lastKey = ""

    override fun onCreate() {
        super.onCreate()
        CallCenter.service = this
    }

    override fun onDestroy() {
        CallCenter.clear()
        CallCenter.service = null
        Notifications.cancel(this, Notifications.ID_CALL)
        super.onDestroy()
    }

    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        CallCenter.add(call)
        val view = CallCenter.flow.value.lastOrNull() ?: return
        // Selama telepon ulang, layar baru dibuka saat diangkat agar tidak muncul terus-menerus.
        if (!view.incoming && !view.redial) openScreen()
    }

    override fun onCallRemoved(call: Call) {
        super.onCallRemoved(call)
        CallCenter.remove(call)
    }

    @Deprecated("Diganti CallEndpoint di Android 14, tetapi tetap berlaku di semua versi")
    override fun onCallAudioStateChanged(state: CallAudioState?) {
        @Suppress("DEPRECATION") super.onCallAudioStateChanged(state)
        state?.let(CallCenter::onAudio)
    }

    override fun onBringToForeground(showDialpad: Boolean) = openScreen()

    fun openScreen() {
        runCatching { startActivity(InCallActivity.intent(this)) }
    }

    fun onViews(views: List<CallView>) {
        val main =
            views.firstOrNull { it.phase == CallPhase.RINGING } ?: views.firstOrNull { it.live }
        if (main == null) {
            if (foreground) stopForeground(STOP_FOREGROUND_REMOVE)
            foreground = false
            Notifications.cancel(this, Notifications.ID_CALL)
            shownFor = 0
            lastKey = ""
            return
        }
        val key = "${main.id}/${main.phase}/${main.title}/${views.size}"
        if (key == lastKey) return
        lastKey = key
        if (main.redial && main.phase != CallPhase.ACTIVE && main.phase != CallPhase.HOLDING) return
        show(main)
    }

    private fun show(view: CallView) {
        val ringing = view.phase == CallPhase.RINGING
        val styled = build(view, ringing, styled = true)
        if (!ringing || shownFor != view.id) shownFor = view.id
        val type =
            if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL else 0
        foreground = Notifications.startForeground(this, Notifications.ID_CALL, styled, type)
        // Gaya panggilan hanya boleh dipakai layanan latar depan atau intent layar penuh.
        if (!foreground)
            Notifications.show(
                this,
                Notifications.ID_CALL,
                if (ringing) styled else build(view, false, styled = false),
            )
    }

    private fun build(view: CallView, ringing: Boolean, styled: Boolean): Notification {
        val open =
            PendingIntent.getActivity(
                this,
                1,
                InCallActivity.intent(this),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        val person =
            Person.Builder()
                .setName(view.title)
                .setImportant(true)
                .apply {
                    view.contact?.photo?.let(::photo)?.let {
                        setIcon(IconCompat.createWithBitmap(it))
                    }
                }
                .build()
        val hangUp = CallActionReceiver.intent(this, CallActionReceiver.HANG_UP, view.id)
        val builder =
            Notifications.builder(
                    this,
                    if (ringing) Notifications.INCOMING else Notifications.ONGOING_CALL,
                    Screen.PHONE,
                )
                .setContentIntent(open)
                .setOngoing(true)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setContentTitle(view.title)
                .setContentText(listOfNotNull(view.phase.label, view.sim).joinToString(" · "))
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        if (ringing) {
            builder.setPriority(NotificationCompat.PRIORITY_MAX).setFullScreenIntent(open, true)
            val answer = CallActionReceiver.intent(this, CallActionReceiver.ANSWER, view.id)
            builder.setStyle(NotificationCompat.CallStyle.forIncomingCall(person, hangUp, answer))
        } else {
            if (view.connectedAt > 0)
                builder.setWhen(view.connectedAt).setUsesChronometer(true).setShowWhen(true)
            if (styled)
                builder.setStyle(NotificationCompat.CallStyle.forOngoingCall(person, hangUp))
            else builder.addAction(0, "Tutup", hangUp)
        }
        return builder.build()
    }

    @Suppress("DEPRECATION")
    private fun photo(uri: Uri): Bitmap? = runCatching {
        if (Build.VERSION.SDK_INT >= 28)
            ImageDecoder.decodeBitmap(ImageDecoder.createSource(contentResolver, uri)) { d, _, _ ->
                d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            }
        else MediaStore.Images.Media.getBitmap(contentResolver, uri)
    }
        .getOrNull()
}

/** Tombol pada notifikasi panggilan. */
class CallActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getIntExtra(ID, 0)
        when (intent.action) {
            ANSWER -> {
                CallCenter.answer(id)
                CallCenter.service?.openScreen()
            }
            HANG_UP -> CallCenter.hangUp(id)
        }
    }

    companion object {
        const val ANSWER = "com.mandala.net.JAWAB"
        const val HANG_UP = "com.mandala.net.TUTUP"
        private const val ID = "id"

        fun intent(context: Context, action: String, id: Int): PendingIntent =
            PendingIntent.getBroadcast(
                context,
                id,
                Intent(context, CallActionReceiver::class.java).setAction(action).putExtra(ID, id),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
    }
}

/** Ringkasan durasi yang dipakai layar dan notifikasi. */
fun CallView.elapsed(now: Long): String? =
    if (connectedAt > 0 && (phase == CallPhase.ACTIVE || phase == CallPhase.HOLDING))
        Formats.clock((now - connectedAt).coerceAtLeast(0) / 1000)
    else null
