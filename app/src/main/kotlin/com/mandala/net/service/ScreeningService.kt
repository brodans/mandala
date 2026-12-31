package com.mandala.net.service

import android.os.Build
import android.telecom.Call
import android.telecom.CallScreeningService
import android.telecom.TelecomManager
import com.mandala.core.phone.BlockAction
import com.mandala.core.phone.CallGuard
import com.mandala.core.phone.IncomingCall
import com.mandala.core.phone.Numbers
import com.mandala.net.data.BlockedCall
import com.mandala.net.graph
import com.mandala.net.platform.Notifications
import com.mandala.net.ui.Screen
import java.time.LocalTime

/** Menyaring panggilan masuk sebelum HP berdering. Android memberi waktu lima detik. */
class ScreeningService : CallScreeningService() {
    override fun onScreenCall(details: Call.Details) {
        if (
            Build.VERSION.SDK_INT >= 29 && details.callDirection != Call.Details.DIRECTION_INCOMING
        ) {
            respondToCall(details, CallResponse.Builder().build())
            return
        }
        val rules = graph.settings.callRules.value
        val number = details.handle?.schemeSpecificPart.orEmpty()
        val contact = graph.contacts.find(number)
        val time = LocalTime.now()
        val verdict =
            CallGuard.decide(
                rules,
                IncomingCall(
                    number = number,
                    hidden =
                        number.isBlank() ||
                            details.handlePresentation != TelecomManager.PRESENTATION_ALLOWED,
                    inContacts = contact != null,
                    minuteOfDay = time.hour * 60 + time.minute,
                    sinceLastMs =
                        graph.calls.lastFrom(number)?.let { System.currentTimeMillis() - it },
                ),
            )
        val response = CallResponse.Builder()
        val silence = verdict.block && rules.action == BlockAction.SILENCE
        if (silence && Build.VERSION.SDK_INT >= 29) response.setSilenceCall(true)
        else if (verdict.block)
            response.setDisallowCall(true).setRejectCall(true).setSkipNotification(true)
        respondToCall(details, response.build())

        if (verdict.block) {
            graph.blockedCalls.add(
                BlockedCall(number, contact?.name.orEmpty(), verdict.reason, silence)
            )
            if (rules.notify) {
                val who =
                    contact?.name
                        ?: if (number.isBlank()) "Nomor disembunyikan" else Numbers.pretty(number)
                val title = if (silence) "Panggilan dibisukan" else "Panggilan ditolak"
                Notifications.alert(
                    this,
                    1000 + number.hashCode() % 500,
                    title,
                    "$who · ${verdict.reason}",
                    Screen.GUARD,
                )
            }
        }
    }
}
