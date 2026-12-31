package com.mandala.core.cell

import kotlin.math.roundToInt

/** Pita LTE menurut 3GPP TS 36.101 tabel 5.7.3-1. Frekuensi dalam MHz. */
data class LteBand(
    val number: Int,
    val name: String,
    val downlinkLow: Double,
    val offset: Int,
    val last: Int,
    val uplinkLow: Double,
    val tdd: Boolean = false,
) {
    fun downlink(earfcn: Int): Double = downlinkLow + 0.1 * (earfcn - offset)

    fun uplink(earfcn: Int): Double =
        if (tdd) downlink(earfcn) else uplinkLow + 0.1 * (earfcn - offset)
}

/** Pita NR menurut 3GPP TS 38.101-1 tabel 5.2-1. */
data class NrBand(
    val number: Int,
    val name: String,
    val downlinkLow: Double,
    val downlinkHigh: Double,
    val tdd: Boolean,
)

data class Channel(
    val band: String,
    val downlinkMhz: Double,
    val uplinkMhz: Double?,
    val duplex: String,
) {
    val label: String
        get() = "$band · ${downlinkMhz.roundToInt()} MHz"
}

object CellBands {
    val lte: List<LteBand> =
        listOf(
            LteBand(1, "2100", 2110.0, 0, 599, 1920.0),
            LteBand(2, "1900 PCS", 1930.0, 600, 1199, 1850.0),
            LteBand(3, "1800 DCS", 1805.0, 1200, 1949, 1710.0),
            LteBand(4, "1700/2100 AWS", 2110.0, 1950, 2399, 1710.0),
            LteBand(5, "850", 869.0, 2400, 2649, 824.0),
            LteBand(7, "2600", 2620.0, 2750, 3449, 2500.0),
            LteBand(8, "900", 925.0, 3450, 3799, 880.0),
            LteBand(11, "1500", 1475.9, 4750, 4949, 1427.9),
            LteBand(12, "700 a", 729.0, 5010, 5179, 699.0),
            LteBand(13, "700 c", 746.0, 5180, 5279, 777.0),
            LteBand(14, "700 PS", 758.0, 5280, 5379, 788.0),
            LteBand(17, "700 b", 734.0, 5730, 5849, 704.0),
            LteBand(18, "800 bawah", 860.0, 5850, 5999, 815.0),
            LteBand(19, "800 atas", 875.0, 6000, 6149, 830.0),
            LteBand(20, "800 DD", 791.0, 6150, 6449, 832.0),
            LteBand(21, "1500 atas", 1495.9, 6450, 6599, 1447.9),
            LteBand(25, "1900+", 1930.0, 8040, 8689, 1850.0),
            LteBand(26, "850+", 859.0, 8690, 9039, 814.0),
            LteBand(28, "700 APT", 758.0, 9210, 9659, 703.0),
            LteBand(30, "2300 WCS", 2350.0, 9770, 9869, 2305.0),
            LteBand(31, "450", 462.5, 9870, 9919, 452.5),
            LteBand(34, "2000 TDD", 2010.0, 36200, 36349, 2010.0, true),
            LteBand(38, "2600 TDD", 2570.0, 37750, 38249, 2570.0, true),
            LteBand(39, "1900 TDD", 1880.0, 38250, 38649, 1880.0, true),
            LteBand(40, "2300 TDD", 2300.0, 38650, 39649, 2300.0, true),
            LteBand(41, "2500 TDD", 2496.0, 39650, 41589, 2496.0, true),
            LteBand(42, "3500 TDD", 3400.0, 41590, 43589, 3400.0, true),
            LteBand(43, "3700 TDD", 3600.0, 43590, 45589, 3600.0, true),
            LteBand(48, "3500 CBRS", 3550.0, 55240, 56739, 3550.0, true),
            LteBand(66, "1700/2100 AWS+", 2110.0, 66436, 67335, 1710.0),
            LteBand(71, "600", 617.0, 68586, 68935, 663.0),
        )

    val nr: List<NrBand> =
        listOf(
            NrBand(1, "2100", 2110.0, 2170.0, false),
            NrBand(3, "1800", 1805.0, 1880.0, false),
            NrBand(5, "850", 869.0, 894.0, false),
            NrBand(7, "2600", 2620.0, 2690.0, false),
            NrBand(8, "900", 925.0, 960.0, false),
            NrBand(20, "800", 791.0, 821.0, false),
            NrBand(28, "700 APT", 758.0, 803.0, false),
            NrBand(38, "2600 TDD", 2570.0, 2620.0, true),
            NrBand(40, "2300 TDD", 2300.0, 2400.0, true),
            NrBand(41, "2500 TDD", 2496.0, 2690.0, true),
            NrBand(71, "600", 617.0, 652.0, false),
            // n78 ada di dalam n77, jadi diperiksa lebih dulu.
            NrBand(78, "3500 TDD", 3300.0, 3800.0, true),
            NrBand(77, "3700 TDD", 3300.0, 4200.0, true),
            NrBand(79, "4700 TDD", 4400.0, 5000.0, true),
            NrBand(258, "26 GHz", 24_250.0, 27_500.0, true),
            NrBand(257, "28 GHz", 26_500.0, 29_500.0, true),
            NrBand(260, "39 GHz", 37_000.0, 40_000.0, true),
        )

    /** Pita yang dipakai operator Indonesia. */
    val indonesiaLte = setOf(1, 3, 5, 8, 40)
    val indonesiaNr = setOf(1, 3, 40, 78)

    fun lteOf(earfcn: Int): Channel? {
        val b = lte.firstOrNull { earfcn in it.offset..it.last } ?: return null
        return Channel(
            "B${b.number}",
            b.downlink(earfcn),
            b.uplink(earfcn),
            if (b.tdd) "TDD" else "FDD",
        )
    }

    /** TS 38.104 pasal 5.4.2.1: raster frekuensi global. */
    fun nrMhz(arfcn: Int): Double? =
        when (arfcn) {
            in 0..599_999 -> arfcn * 0.005
            in 600_000..2_016_666 -> 3000 + (arfcn - 600_000) * 0.015
            in 2_016_667..3_279_165 -> 24_250.08 + (arfcn - 2_016_667) * 0.06
            else -> null
        }

    /**
     * [reported] adalah pita yang disebut modem; lebih dipercaya daripada tebakan dari frekuensi.
     */
    fun nrOf(arfcn: Int, reported: Int? = null): Channel? {
        val mhz = nrMhz(arfcn)?.takeIf { it > 400 } ?: return null
        val b =
            nr.firstOrNull { it.number == reported }
                ?: nr.firstOrNull { mhz in it.downlinkLow..it.downlinkHigh }
        val name = b?.let { "n${it.number}" } ?: reported?.let { "n$it" } ?: return null
        return Channel(name, mhz, null, if (b?.tdd == false) "FDD" else "TDD")
    }

    fun wcdmaOf(uarfcn: Int): Channel? =
        when (uarfcn) {
            in 10562..10838 -> Channel("B1", uarfcn / 5.0, uarfcn / 5.0 - 190, "FDD")
            in 9662..9938 -> Channel("B2", uarfcn / 5.0, uarfcn / 5.0 - 80, "FDD")
            in 4357..4458 -> Channel("B5", uarfcn / 5.0, uarfcn / 5.0 - 45, "FDD")
            in 2937..3088 -> Channel("B8", 340 + uarfcn / 5.0, 295 + uarfcn / 5.0, "FDD")
            else -> null
        }

    fun gsmOf(arfcn: Int): Channel? {
        val (band, up, gap) =
            when (arfcn) {
                in 0..124 -> Triple("GSM 900", 890 + 0.2 * arfcn, 45.0)
                in 975..1023 -> Triple("E-GSM 900", 890 + 0.2 * (arfcn - 1024), 45.0)
                in 128..251 -> Triple("GSM 850", 824.2 + 0.2 * (arfcn - 128), 45.0)
                in 512..885 -> Triple("DCS 1800", 1710.2 + 0.2 * (arfcn - 512), 95.0)
                else -> return null
            }
        return Channel(band, up + gap, up, "FDD")
    }

    /** eNodeB dan nomor sektor dari ECI 28 bit. */
    fun enb(ci: Int): Pair<Int, Int>? =
        if (ci in 1..268_435_454) ci shr 8 to (ci and 0xFF) else null

    /** Panjang gNodeB berbeda tiap operator; 24 bit dipakai mayoritas jaringan. */
    fun gnb(nci: Long, bits: Int = 24): Pair<Long, Long>? =
        if (nci in 1..68_719_476_734L) (nci shr (36 - bits)) to (nci and ((1L shl (36 - bits)) - 1))
        else null
}
