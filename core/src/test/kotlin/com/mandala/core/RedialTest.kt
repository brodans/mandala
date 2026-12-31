package com.mandala.core

import com.mandala.core.redial.FinishReason
import com.mandala.core.redial.Outcome
import com.mandala.core.redial.RedialEffect
import com.mandala.core.redial.RedialEvent
import com.mandala.core.redial.RedialMachine
import com.mandala.core.redial.RedialPlan
import com.mandala.core.redial.RedialState
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertTrue

class RedialTest {
    private var time = 1_000_000L
    private val machine = RedialMachine { time }
    private val plan =
        RedialPlan("0812", ringSeconds = 20, setupSeconds = 4, delaySeconds = 5, maxAttempts = 3)

    private fun after(ms: Long, event: RedialEvent = RedialEvent.Tick): List<RedialEffect> {
        time += ms
        return machine.on(event)
    }

    private fun startRinging() {
        assertIs<RedialEffect.Place>(machine.on(RedialEvent.Start(plan)).single())
        after(1_000, RedialEvent.Dialing)
        assertIs<RedialState.Ringing>(machine.state)
    }

    @Test
    fun `dering ditahan sesuai setelan lalu diputus`() {
        startRinging()
        assertEquals(emptyList(), after(23_900))
        assertEquals(listOf(RedialEffect.HangUp), after(100))
        after(300, RedialEvent.Ended(Outcome.CANCELLED))
        // Mesin sendiri yang memutus, jadi hasilnya bukan "diputus sendiri".
        assertEquals(Outcome.NO_ANSWER, machine.attempts.single().outcome)
        assertIs<RedialState.Waiting>(machine.state)
    }

    @Test
    fun `menelepon ulang setelah jeda`() {
        startRinging()
        after(8_000, RedialEvent.Ended(Outcome.BUSY))
        assertEquals(emptyList(), after(4_900))
        assertIs<RedialEffect.Place>(after(100).single())
        assertEquals(RedialState.Placing(2, time), machine.state)
    }

    @Test
    fun `berhenti saat diangkat dan percakapan tidak pernah diputus`() {
        startRinging()
        assertEquals(listOf(RedialEffect.Answered), after(9_000, RedialEvent.Answered))
        repeat(100) { assertEquals(emptyList(), after(10_000)) }
        assertEquals(
            listOf(RedialEffect.Finish(FinishReason.ANSWERED)),
            after(0, RedialEvent.Ended(Outcome.CANCELLED)),
        )
        val a = machine.attempts.single()
        assertEquals(Outcome.ANSWERED, a.outcome)
        assertEquals(9_000, a.ringMs)
        assertEquals(1_000_000, a.talkMs)
    }

    @Test
    fun `diangkat tepat sebelum diputus tetap dianggap diangkat`() {
        startRinging()
        after(24_000)
        assertIs<RedialState.HangingUp>(machine.state)
        assertEquals(listOf(RedialEffect.Answered), after(100, RedialEvent.Answered))
        assertEquals(emptyList(), after(60_000))
    }

    @Test
    fun `memutus sendiri setelah tersambung tidak memicu telepon ulang`() {
        machine.on(RedialEvent.Start(plan.copy(minTalkSeconds = 5)))
        after(500, RedialEvent.Dialing)
        after(3_000, RedialEvent.Answered)
        after(2_000, RedialEvent.Ended(Outcome.CANCELLED))
        assertEquals(Outcome.ANSWERED, machine.attempts.single().outcome)
        assertIs<RedialState.Finished>(machine.state)
    }

    @Test
    fun `sambungan yang terlalu singkat diulang`() {
        machine.on(RedialEvent.Start(plan.copy(minTalkSeconds = 5)))
        after(500, RedialEvent.Dialing)
        after(3_000, RedialEvent.Answered)
        after(2_000, RedialEvent.Ended(Outcome.FAILED))
        assertEquals(Outcome.TOO_SHORT, machine.attempts.single().outcome)
        assertIs<RedialState.Waiting>(machine.state)
    }

    @Test
    fun `berhenti di batas percobaan`() {
        machine.on(RedialEvent.Start(plan))
        repeat(3) {
            after(1_000, RedialEvent.Dialing)
            after(1_000, RedialEvent.Ended(Outcome.BUSY))
            after(5_000)
        }
        assertEquals(RedialState.Finished(FinishReason.MAX_ATTEMPTS), machine.state)
        assertEquals(3, machine.attempts.size)
    }

    @Test
    fun `jeda saat berdering menunggu panggilan selesai`() {
        startRinging()
        machine.on(RedialEvent.Pause)
        assertTrue(machine.pausing)
        assertIs<RedialState.Ringing>(machine.state)
        after(24_000)
        after(500, RedialEvent.Ended(Outcome.NO_ANSWER))
        assertEquals(RedialState.Paused(2), machine.state)
        assertEquals(emptyList(), after(60_000))
        assertIs<RedialEffect.Place>(machine.on(RedialEvent.Resume).single())
    }

    @Test
    fun `memutus sendiri menjeda, bukan mengulang`() {
        startRinging()
        after(2_000, RedialEvent.Ended(Outcome.CANCELLED))
        assertEquals(RedialState.Paused(2), machine.state)
    }

    @Test
    fun `stop memutus dering tetapi tidak memutus percakapan`() {
        startRinging()
        assertEquals(
            listOf(RedialEffect.HangUp, RedialEffect.Finish(FinishReason.STOPPED)),
            machine.on(RedialEvent.Stop),
        )

        machine.on(RedialEvent.Start(plan))
        after(100, RedialEvent.Dialing)
        after(100, RedialEvent.Answered)
        assertEquals(
            listOf(RedialEffect.Finish(FinishReason.STOPPED)),
            machine.on(RedialEvent.Stop),
        )
    }

    @Test
    fun `perintah putus diulang bila diabaikan`() {
        startRinging()
        after(24_000)
        assertEquals(emptyList(), after(2_900))
        assertEquals(listOf(RedialEffect.HangUp), after(100))
    }

    @Test
    fun `jaringan yang diam dianggap gagal`() {
        machine.on(RedialEvent.Start(plan))
        assertEquals(listOf(RedialEffect.HangUp), after(RedialMachine.PLACE_TIMEOUT))
        assertEquals(Outcome.FAILED, machine.attempts.single().outcome)
        assertIs<RedialState.Waiting>(machine.state)
    }

    @Test
    fun `tanpa batas percobaan dan telepon sekarang`() {
        machine.on(RedialEvent.Start(plan.copy(maxAttempts = 0)))
        repeat(50) {
            after(10, RedialEvent.Dialing)
            after(10, RedialEvent.Ended(Outcome.BUSY))
            assertIs<RedialEffect.Place>(machine.on(RedialEvent.RedialNow).single())
        }
    }

    @Test
    fun `setelan di luar batas dirapikan`() {
        val p = RedialPlan("1", ringSeconds = 0, delaySeconds = 0, maxAttempts = -4).checked()
        assertEquals(listOf(5, 1, 0), listOf(p.ringSeconds, p.delaySeconds, p.maxAttempts))
    }
}
