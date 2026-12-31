package com.mandala.net

import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.mandala.core.redial.Outcome
import com.mandala.core.redial.RedialPlan
import com.mandala.core.redial.RedialState
import com.mandala.net.platform.Special
import com.mandala.net.service.CallCenter
import com.mandala.net.service.CallPhase
import com.mandala.net.ui.Screen
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** Memainkan panggilan sungguhan lewat modem emulator. */
@RunWith(AndroidJUnit4::class)
class CallTest {
    private val s = Stage

    @Before
    fun prepare() {
        graph.settings.onboarded.value = true
        s.open(Screen.HOME)
    }

    @After
    fun tidy() {
        graph.redial.stop()
        CallCenter.flow.value.filter { it.live }.forEach { CallCenter.hangUp(it.id) }
        SystemClock.sleep(1_500)
    }

    @Test
    fun outgoingCallIsShownAndAnswered() {
        assertTrue("Mandala bukan aplikasi Telepon", Special.isDefaultDialer(s.context))
        assertNull(CallCenter.place(s.context, "0215550101"))
        s.until("panggilan keluar tampil", 15_000) {
            CallCenter.flow.value.any {
                it.phase == CallPhase.DIALING || it.phase == CallPhase.ACTIVE
            }
        }
        s.shot("panggilan-memanggil")
        s.note("gsm list: " + s.modem("gsm list"))
        s.modem("gsm accept 0215550101")
        s.until("panggilan tersambung", 15_000) {
            CallCenter.flow.value.any { it.phase == CallPhase.ACTIVE }
        }
        SystemClock.sleep(1_500)
        s.shot("panggilan-tersambung")
        val id = CallCenter.flow.value.first { it.live }.id
        CallCenter.toggleHold(id)
        s.until("panggilan ditahan", 10_000) {
            CallCenter.flow.value.any { it.phase == CallPhase.HOLDING }
        }
        s.shot("panggilan-ditahan")
        CallCenter.toggleHold(id)
        s.until("panggilan lanjut", 10_000) {
            CallCenter.flow.value.any { it.phase == CallPhase.ACTIVE }
        }
        CallCenter.hangUp(id)
        s.until("panggilan berakhir", 10_000) { CallCenter.flow.value.none { it.live } }
    }

    @Test
    fun incomingCallRingsAndCanBeAnswered() {
        s.modem("gsm call 0215550102")
        s.until("panggilan masuk", 15_000) {
            CallCenter.flow.value.any { it.phase == CallPhase.RINGING }
        }
        SystemClock.sleep(1_500)
        s.shot("panggilan-masuk")
        CallCenter.answer(CallCenter.flow.value.first { it.live }.id)
        s.until("panggilan masuk diangkat", 10_000) {
            CallCenter.flow.value.any { it.phase == CallPhase.ACTIVE }
        }
        s.modem("gsm cancel 0215550102")
        s.until("lawan bicara menutup", 10_000) { CallCenter.flow.value.none { it.live } }
    }

    @Test
    fun blockedNumberDoesNotRing() {
        val rules = graph.settings.callRules
        val before = rules.value
        rules.value =
            before.copy(
                mode = com.mandala.core.phone.BlockMode.LIST_ONLY,
                blocked = listOf(com.mandala.core.phone.NumberRule("0215550103")),
            )
        try {
            val count = graph.blockedCalls.flow.value.size
            s.modem("gsm call 0215550103")
            s.until("panggilan diblokir tercatat", 15_000) {
                graph.blockedCalls.flow.value.size > count
            }
            assertTrue(CallCenter.flow.value.none { it.phase == CallPhase.RINGING })
        } finally {
            rules.value = before
            s.modem("gsm cancel 0215550103")
        }
    }

    /** Percobaan pertama gagal karena tidak ada sinyal, percobaan berikutnya tersambung. */
    @Test
    fun redialTriesAgainThenStopsWhenAnswered() {
        val plan = RedialPlan("0215550104", ringSeconds = 20, delaySeconds = 8, maxAttempts = 6)
        fun state() = graph.redial.flow.value.state
        s.note("modem mati: " + s.modem("gsm voice searching"))
        try {
            SystemClock.sleep(4_000)
            assertNull(graph.redial.start(plan))
            s.until("percobaan gagal lalu menunggu", 45_000) { state() is RedialState.Waiting }
            s.open(Screen.REDIAL)
            s.shot("redial-jeda")
        } finally {
            s.modem("gsm voice home")
        }
        s.until("percobaan berikutnya diangkat", 60_000) { state() is RedialState.Talking }
        SystemClock.sleep(2_000)
        s.shot("redial-diangkat")
        assertTrue("Panggilan terputus", CallCenter.flow.value.any { it.phase == CallPhase.ACTIVE })
        CallCenter.hangUp(CallCenter.flow.value.first { it.live }.id)
        s.until("telepon ulang selesai", 15_000) { !graph.redial.flow.value.running }
        val attempts = graph.redial.flow.value.attempts
        s.note("redial: " + attempts.joinToString { "${it.index}:${it.outcome}:${it.note}" })
        assertTrue(attempts.size >= 2)
        assertEquals(Outcome.ANSWERED, attempts.last().outcome)
        assertTrue(attempts.dropLast(1).none { it.outcome == Outcome.ANSWERED })
    }
}
