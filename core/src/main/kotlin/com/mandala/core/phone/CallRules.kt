package com.mandala.core.phone

import kotlinx.serialization.Serializable

enum class BlockMode(val label: String, val detail: String) {
    OFF("Mati", "Semua panggilan masuk berdering"),
    LIST_ONLY("Daftar blokir", "Hanya nomor dan awalan yang Anda tulis"),
    UNKNOWN("Bukan kontak", "Nomor di luar kontak ditolak"),
    ALL("Semua", "Hanya nomor pengecualian yang boleh masuk"),
}

enum class BlockAction(val label: String) {
    REJECT("Tolak"),
    SILENCE("Bisukan"),
}

@Serializable
data class NumberRule(val pattern: String, val label: String = "") {
    /** Pola berakhiran * berarti awalan, misalnya 0809*. */
    val prefix: Boolean
        get() = pattern.trim().endsWith("*")

    fun matches(number: String): Boolean {
        val p = pattern.trim().trimEnd('*')
        if (p.isEmpty()) return false
        return if (prefix)
            Numbers.canonical(number).startsWith(prefixOf(p)) ||
                Numbers.clean(number).startsWith(Numbers.clean(p))
        else Numbers.same(number, p)
    }

    private fun prefixOf(p: String): String {
        val c = Numbers.clean(p)
        return when {
            c.startsWith("+") -> c.drop(1)
            c.startsWith("0") && c.length > 1 -> "62" + c.drop(1)
            else -> c
        }
    }
}

@Serializable
data class CallRules(
    val mode: BlockMode = BlockMode.OFF,
    val blockHidden: Boolean = false,
    val action: BlockAction = BlockAction.REJECT,
    val blocked: List<NumberRule> = emptyList(),
    val allowed: List<NumberRule> = emptyList(),
    /** Nomor yang sama menelepon lagi dalam waktu ini tetap diloloskan; 0 berarti mati. */
    val repeatMinutes: Int = 0,
    val scheduleOn: Boolean = false,
    val startMinute: Int = 22 * 60,
    val endMinute: Int = 6 * 60,
    val notify: Boolean = true,
)

data class IncomingCall(
    val number: String,
    val hidden: Boolean,
    val inContacts: Boolean,
    val minuteOfDay: Int,
    /** Waktu sejak panggilan sebelumnya dari nomor ini, null bila belum pernah. */
    val sinceLastMs: Long? = null,
)

data class Verdict(val block: Boolean, val reason: String)

object CallGuard {
    fun active(rules: CallRules, minute: Int): Boolean {
        if (!rules.scheduleOn) return true
        val a = rules.startMinute
        val b = rules.endMinute
        return if (a <= b) minute in a until b else minute >= a || minute < b
    }

    fun decide(rules: CallRules, call: IncomingCall): Verdict {
        fun pass(why: String) = Verdict(false, why)
        fun block(why: String) = Verdict(true, why)

        if (call.number.isNotBlank() && rules.allowed.any { it.matches(call.number) })
            return pass("Nomor pengecualian")
        // Daftar blokir berlaku kapan pun, tidak ikut jadwal.
        if (rules.mode != BlockMode.OFF && call.number.isNotBlank()) {
            rules.blocked
                .firstOrNull { it.matches(call.number) }
                ?.let {
                    return block(
                        if (it.prefix) "Awalan ${it.pattern} diblokir" else "Nomor diblokir"
                    )
                }
        }
        if (!active(rules, call.minuteOfDay)) return pass("Di luar jadwal")
        if (call.hidden)
            return if (rules.blockHidden) block("Nomor disembunyikan")
            else decideMode(rules, call, true)
        return decideMode(rules, call, false)
    }

    private fun decideMode(rules: CallRules, call: IncomingCall, hidden: Boolean): Verdict {
        val repeat =
            !hidden &&
                rules.repeatMinutes > 0 &&
                call.sinceLastMs != null &&
                call.sinceLastMs <= rules.repeatMinutes * 60_000L
        return when (rules.mode) {
            BlockMode.OFF -> Verdict(false, "Penyaring mati")
            BlockMode.LIST_ONLY -> Verdict(false, "Tidak ada di daftar blokir")
            BlockMode.UNKNOWN ->
                when {
                    call.inContacts -> Verdict(false, "Ada di kontak")
                    repeat -> Verdict(false, "Menelepon berulang")
                    else -> Verdict(true, "Bukan kontak")
                }
            BlockMode.ALL ->
                if (repeat) Verdict(false, "Menelepon berulang")
                else Verdict(true, "Semua panggilan diblokir")
        }
    }
}
