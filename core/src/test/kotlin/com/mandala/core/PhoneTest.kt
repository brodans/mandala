package com.mandala.core

import com.mandala.core.phone.BlockMode
import com.mandala.core.phone.CallGuard
import com.mandala.core.phone.CallRules
import com.mandala.core.phone.IncomingCall
import com.mandala.core.phone.NumberRule
import com.mandala.core.phone.Numbers
import com.mandala.core.phone.T9
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class NumbersTest {
    @Test
    fun `bentuk nomor`() {
        assertEquals("+6281234567890", Numbers.clean("+62 812-3456-7890"))
        assertEquals("0812-3456-7890", Numbers.pretty("081234567890"))
        assertEquals("+62 812-3456-7890", Numbers.pretty("+6281234567890"))
        assertEquals("0812-3456-78901", Numbers.pretty("0812345678901"))
        assertEquals("021-5550-101", Numbers.pretty("0215550101"))
        assertEquals("+62 21-5550-1234", Numbers.pretty("+622155501234"))
        assertEquals("*123#", Numbers.pretty("*123#"))
        assertEquals("112", Numbers.pretty("112"))
    }

    @Test
    fun `nomor yang sama`() {
        assertTrue(Numbers.same("081234567890", "+62 812-3456-7890"))
        assertFalse(Numbers.same("081234567890", "081234567891"))
        assertFalse(Numbers.same("112", "0112"))
        assertFalse(Numbers.same("", ""))
    }

    @Test
    fun `asal nomor`() {
        assertEquals("Telkomsel", Numbers.origin("0812 3456 7890"))
        assertEquals("Tri", Numbers.origin("+62895123456"))
        assertEquals("Surabaya", Numbers.origin("0315345678"))
        assertEquals("Malang", Numbers.origin("0341551234"))
        assertNull(Numbers.origin("+14155550100"))
        assertNull(Numbers.origin("112"))
    }
}

class T9Test {
    @Test
    fun `mencari dari tombol angka`() {
        assertEquals(0..3, assertNotNull(T9.match("2834", "Budi Santoso", "0812")).nameRange)
        assertEquals(5..7, assertNotNull(T9.match("726", "Budi Santoso", "0812")).nameRange)
        assertNotNull(T9.match("27", "Budi Santoso", "0899"))
        assertEquals(3, T9.match("0812", "Zz", "+6281234")?.score)
        assertNull(T9.match("999", "Budi", "0812"))
    }

    @Test
    fun `mencari dari teks`() {
        assertEquals(0, T9.matchText("bu", "Budi", "1"))
        assertEquals(1, T9.matchText("san", "Budi Santoso", "1"))
        assertEquals(3, T9.matchText("0812", "Budi", "081234"))
        assertNull(T9.matchText("x", "Budi", "081234"))
    }
}

class CallGuardTest {
    private fun call(
        number: String = "081234567890",
        hidden: Boolean = false,
        known: Boolean = false,
        minute: Int = 600,
        last: Long? = null,
    ) = IncomingCall(number, hidden, known, minute, last)

    private fun blocks(r: CallRules, c: IncomingCall) = CallGuard.decide(r, c).block

    @Test
    fun `mode penyaring`() {
        assertFalse(blocks(CallRules(BlockMode.OFF), call()))
        assertTrue(blocks(CallRules(BlockMode.UNKNOWN), call()))
        assertFalse(blocks(CallRules(BlockMode.UNKNOWN), call(known = true)))
        assertTrue(blocks(CallRules(BlockMode.ALL), call(known = true)))
    }

    @Test
    fun `pengecualian mengalahkan semuanya`() {
        val r =
            CallRules(
                BlockMode.ALL,
                allowed = listOf(NumberRule("+6281234567890")),
                blocked = listOf(NumberRule("0812*")),
            )
        assertFalse(blocks(r, call()))
    }

    @Test
    fun `awalan dan nomor persis`() {
        val r =
            CallRules(
                BlockMode.LIST_ONLY,
                blocked = listOf(NumberRule("0809*"), NumberRule("085700001111")),
            )
        assertTrue(blocks(r, call("0809123456")))
        assertTrue(blocks(r, call("+62809123456")))
        assertTrue(blocks(r, call("+6285700001111")))
        assertFalse(blocks(r, call()))
        assertFalse(NumberRule("*").matches("0812"))
    }

    @Test
    fun `nomor tersembunyi`() {
        assertTrue(blocks(CallRules(BlockMode.OFF, blockHidden = true), call("", hidden = true)))
        assertFalse(blocks(CallRules(BlockMode.LIST_ONLY), call("", hidden = true)))
    }

    @Test
    fun `jadwal melewati tengah malam`() {
        val r =
            CallRules(
                BlockMode.UNKNOWN,
                scheduleOn = true,
                startMinute = 22 * 60,
                endMinute = 6 * 60,
            )
        assertTrue(blocks(r, call(minute = 23 * 60)))
        assertTrue(blocks(r, call(minute = 5 * 60)))
        assertFalse(blocks(r, call(minute = 12 * 60)))
    }

    @Test
    fun `panggilan berulang diloloskan`() {
        val r = CallRules(BlockMode.UNKNOWN, repeatMinutes = 3)
        assertTrue(blocks(r, call(last = null)))
        assertFalse(blocks(r, call(last = 60_000)))
        assertTrue(blocks(r, call(last = 600_000)))
    }
}
