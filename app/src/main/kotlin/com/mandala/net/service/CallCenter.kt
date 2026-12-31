package com.mandala.net.service

import android.annotation.SuppressLint
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.DisconnectCause
import android.telecom.PhoneAccount
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager
import android.telecom.VideoProfile
import com.mandala.core.phone.Numbers
import com.mandala.net.data.Contact
import com.mandala.net.graph
import com.mandala.net.platform.Special
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class CallPhase(val label: String) {
    SELECT_SIM("Pilih kartu SIM"),
    CONNECTING("Menyambungkan"),
    DIALING("Memanggil"),
    RINGING("Panggilan masuk"),
    ACTIVE("Tersambung"),
    HOLDING("Ditahan"),
    ENDING("Menutup"),
    ENDED("Berakhir"),
}

data class CallView(
    val id: Int,
    val phase: CallPhase,
    val number: String,
    val hidden: Boolean,
    val contact: Contact?,
    val incoming: Boolean,
    val connectedAt: Long,
    val sim: String?,
    val conference: Boolean,
    val members: List<String>,
    val canHold: Boolean,
    val canMerge: Boolean,
    val canSwap: Boolean,
    val emergency: Boolean,
    val endReason: String?,
    val redial: Boolean,
) {
    val title: String
        get() =
            when {
                conference -> "Panggilan grup"
                contact != null -> contact.name
                hidden || number.isBlank() -> "Nomor disembunyikan"
                else -> Numbers.pretty(number)
            }

    val live: Boolean
        get() = phase != CallPhase.ENDED && phase != CallPhase.ENDING
}

enum class AudioRoute(val label: String, val mask: Int) {
    EARPIECE("Telepon", CallAudioState.ROUTE_EARPIECE),
    SPEAKER("Speaker", CallAudioState.ROUTE_SPEAKER),
    HEADSET("Headset", CallAudioState.ROUTE_WIRED_HEADSET),
    BLUETOOTH("Bluetooth", CallAudioState.ROUTE_BLUETOOTH),
}

data class AudioView(
    val muted: Boolean = false,
    val route: AudioRoute = AudioRoute.EARPIECE,
    val available: List<AudioRoute> = listOf(AudioRoute.EARPIECE, AudioRoute.SPEAKER),
)

data class SimAccount(val handle: PhoneAccountHandle, val label: String, val number: String) {
    val id: String
        get() = handle.id
}

/**
 * Keadaan semua panggilan. Diisi oleh [PhoneCallService] yang diikat sistem selama Mandala menjadi
 * aplikasi Telepon default. Semua fungsi dipanggil dari main thread.
 */
@SuppressLint("StaticFieldLeak")
object CallCenter {
    private val views = MutableStateFlow<List<CallView>>(emptyList())
    private val sound = MutableStateFlow(AudioView())
    private val calls = LinkedHashMap<Int, Call>()
    private val contacts = HashMap<Int, Contact?>()
    private val redials = HashSet<Int>()

    val flow: StateFlow<List<CallView>> = views.asStateFlow()
    val audio: StateFlow<AudioView> = sound.asStateFlow()
    var service: PhoneCallService? = null

    private fun idOf(call: Call) = System.identityHashCode(call)

    private val callback =
        object : Call.Callback() {
            override fun onStateChanged(call: Call, state: Int) {
                graph.redial.onCallState(idOf(call), phaseOf(call), call.details)
                publish()
            }

            override fun onDetailsChanged(call: Call, details: Call.Details) = publish()

            override fun onConferenceableCallsChanged(call: Call, others: MutableList<Call>) =
                publish()

            override fun onChildrenChanged(call: Call, children: MutableList<Call>) = publish()

            override fun onParentChanged(call: Call, parent: Call?) = publish()

            override fun onPostDialWait(call: Call, remaining: String) {
                // Tanda tunggu pada nomor: digit sisanya langsung dikirim.
                call.postDialContinue(true)
            }
        }

    fun add(call: Call) {
        val id = idOf(call)
        calls[id] = call
        call.registerCallback(callback)
        if (graph.redial.claims(id, numberOf(call), isIncoming(call))) redials += id
        graph.redial.onCallState(id, phaseOf(call), call.details)
        lookup(id, numberOf(call))
        publish()
    }

    fun remove(call: Call) {
        val id = idOf(call)
        call.unregisterCallback(callback)
        graph.redial.onCallState(id, CallPhase.ENDED, call.details)
        calls.remove(id)
        contacts.remove(id)
        redials.remove(id)
        publish()
    }

    fun clear() {
        calls.values.forEach { it.unregisterCallback(callback) }
        calls.clear()
        contacts.clear()
        redials.clear()
        publish()
    }

    private fun lookup(id: Int, number: String) {
        if (number.isBlank()) return
        graph.scope.launch(Dispatchers.IO) {
            val found = graph.contacts.find(number) ?: return@launch
            launch(Dispatchers.Main) {
                if (id in calls) {
                    contacts[id] = found
                    publish()
                }
            }
        }
    }

    private fun publish() {
        views.value = calls.values.filter { it.parent == null }.map(::view)
        service?.onViews(views.value)
    }

    private fun view(call: Call): CallView {
        val d = call.details
        val id = idOf(call)
        val number = numberOf(call)
        val phase = phaseOf(call)
        return CallView(
            id = id,
            phase = phase,
            number = number,
            hidden = d.handlePresentation != TelecomManager.PRESENTATION_ALLOWED,
            contact = contacts[id],
            incoming = isIncoming(call),
            connectedAt = d.connectTimeMillis,
            sim =
                service
                    ?.let { sims(it) }
                    ?.takeIf { it.size > 1 }
                    ?.firstOrNull { it.handle == d.accountHandle }
                    ?.label,
            conference = d.hasProperty(Call.Details.PROPERTY_CONFERENCE),
            members =
                call.children.map { c ->
                    graph.contacts.takeIf { it.allowed }?.find(numberOf(c))?.name
                        ?: Numbers.pretty(numberOf(c))
                },
            canHold = d.can(Call.Details.CAPABILITY_HOLD) || phase == CallPhase.HOLDING,
            canMerge =
                call.conferenceableCalls.isNotEmpty() ||
                    d.can(Call.Details.CAPABILITY_MERGE_CONFERENCE),
            canSwap =
                d.can(Call.Details.CAPABILITY_SWAP_CONFERENCE) ||
                    calls.values.count { it.parent == null && phaseOf(it) in HELD } > 1,
            emergency =
                Build.VERSION.SDK_INT >= 29 &&
                    d.hasProperty(Call.Details.PROPERTY_EMERGENCY_CALLBACK_MODE),
            endReason = d.disconnectCause?.let(::reason),
            redial = id in redials,
        )
    }

    private val HELD = setOf(CallPhase.ACTIVE, CallPhase.HOLDING)

    @Suppress("DEPRECATION")
    fun phaseOf(call: Call): CallPhase =
        when (if (Build.VERSION.SDK_INT >= 31) call.details.state else call.state) {
            Call.STATE_SELECT_PHONE_ACCOUNT -> CallPhase.SELECT_SIM
            Call.STATE_DIALING,
            Call.STATE_PULLING_CALL -> CallPhase.DIALING
            Call.STATE_RINGING,
            Call.STATE_SIMULATED_RINGING -> CallPhase.RINGING
            Call.STATE_ACTIVE,
            Call.STATE_AUDIO_PROCESSING -> CallPhase.ACTIVE
            Call.STATE_HOLDING -> CallPhase.HOLDING
            Call.STATE_DISCONNECTING -> CallPhase.ENDING
            Call.STATE_DISCONNECTED -> CallPhase.ENDED
            else -> CallPhase.CONNECTING
        }

    private fun numberOf(call: Call): String =
        (call.details.gatewayInfo?.originalAddress ?: call.details.handle)
            ?.schemeSpecificPart
            .orEmpty()

    @Suppress("DEPRECATION")
    private fun isIncoming(call: Call): Boolean =
        if (Build.VERSION.SDK_INT >= 29)
            call.details.callDirection == Call.Details.DIRECTION_INCOMING
        else call.state == Call.STATE_RINGING

    fun reason(cause: DisconnectCause): String? =
        when (cause.code) {
            DisconnectCause.BUSY -> "Nomor sedang sibuk"
            DisconnectCause.REJECTED -> "Panggilan ditolak"
            DisconnectCause.MISSED -> "Tidak terjawab"
            DisconnectCause.CANCELED -> "Dibatalkan"
            DisconnectCause.RESTRICTED -> "Panggilan dibatasi"
            DisconnectCause.ERROR -> cause.label?.toString()?.ifBlank { null } ?: "Gagal tersambung"
            DisconnectCause.LOCAL,
            DisconnectCause.REMOTE -> "Panggilan berakhir"
            else -> null
        }

    // Tindakan pengguna

    fun answer(id: Int) = calls[id]?.answer(VideoProfile.STATE_AUDIO_ONLY) ?: Unit

    fun reject(id: Int, message: String? = null) =
        calls[id]?.reject(message != null, message) ?: Unit

    fun hangUp(id: Int) {
        val call = calls[id] ?: return
        if (phaseOf(call) == CallPhase.RINGING) call.reject(false, null) else call.disconnect()
    }

    fun toggleHold(id: Int) {
        val call = calls[id] ?: return
        if (phaseOf(call) == CallPhase.HOLDING) call.unhold() else call.hold()
    }

    /** Menukar panggilan aktif dengan yang ditahan. */
    fun swap() {
        val top = calls.values.filter { it.parent == null }
        top.firstOrNull { it.details.can(Call.Details.CAPABILITY_SWAP_CONFERENCE) }
            ?.let {
                return it.swapConference()
            }
        top.firstOrNull { phaseOf(it) == CallPhase.HOLDING }?.unhold()
    }

    fun merge() {
        val top = calls.values.filter { it.parent == null }
        val main = top.firstOrNull { phaseOf(it) == CallPhase.ACTIVE } ?: return
        val other = main.conferenceableCalls.firstOrNull()
        if (other != null) main.conference(other) else main.mergeConference()
    }

    fun tone(id: Int, digit: Char) {
        calls[id]?.run {
            playDtmfTone(digit)
            stopDtmfTone()
        }
    }

    fun startTone(id: Int, digit: Char) = calls[id]?.playDtmfTone(digit) ?: Unit

    fun stopTone(id: Int) = calls[id]?.stopDtmfTone() ?: Unit

    fun chooseSim(id: Int, sim: SimAccount, always: Boolean) =
        calls[id]?.phoneAccountSelected(sim.handle, always) ?: Unit

    fun mute(on: Boolean) = service?.setMuted(on) ?: Unit

    @Suppress("DEPRECATION")
    fun route(route: AudioRoute) = service?.setAudioRoute(route.mask) ?: Unit

    @Suppress("DEPRECATION")
    fun onAudio(state: CallAudioState) {
        val mask = state.supportedRouteMask
        sound.update {
            AudioView(
                muted = state.isMuted,
                route =
                    AudioRoute.entries.firstOrNull { it.mask == state.route }
                        ?: AudioRoute.EARPIECE,
                available = AudioRoute.entries.filter { it.mask and mask != 0 },
            )
        }
    }

    // Menelepon

    @SuppressLint("MissingPermission")
    fun sims(context: Context): List<SimAccount> = runCatching {
        val telecom = context.getSystemService(TelecomManager::class.java)
        telecom.callCapablePhoneAccounts.mapNotNull { handle ->
            val account: PhoneAccount = telecom.getPhoneAccount(handle) ?: return@mapNotNull null
            SimAccount(
                handle,
                account.label.toString(),
                account.address?.schemeSpecificPart.orEmpty(),
            )
        }
    }
        .getOrDefault(emptyList())

    /** Mengembalikan pesan kesalahan, atau null bila sistem menerima panggilan. */
    @SuppressLint("MissingPermission")
    fun place(
        context: Context,
        number: String,
        simId: String? = null,
        speaker: Boolean = false,
    ): String? {
        val clean = Numbers.clean(number)
        if (clean.isEmpty()) return "Nomor kosong"
        val telecom = context.getSystemService(TelecomManager::class.java)
        val wanted = simId ?: graph.settings.preferredSim.value.ifBlank { null }
        val extras = Bundle()
        sims(context)
            .firstOrNull { it.id == wanted }
            ?.let {
                extras.putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, it.handle)
            }
        if (speaker) extras.putBoolean(TelecomManager.EXTRA_START_CALL_WITH_SPEAKERPHONE, true)
        return try {
            telecom.placeCall(Uri.fromParts(PhoneAccount.SCHEME_TEL, clean, null), extras)
            null
        } catch (_: SecurityException) {
            if (Special.isDefaultDialer(context)) "Izin Telepon belum diberikan"
            else "Izin Telepon belum diberikan dan Mandala belum menjadi aplikasi Telepon"
        } catch (e: RuntimeException) {
            e.message ?: "Sistem menolak panggilan"
        }
    }

    fun voicemail(context: Context): String? = runCatching {
        context
            .getSystemService(TelecomManager::class.java)
            .placeCall(Uri.fromParts(PhoneAccount.SCHEME_VOICEMAIL, "", null), Bundle())
    }
        .exceptionOrNull()
        ?.let { "Pesan suara tidak tersedia" }
}
