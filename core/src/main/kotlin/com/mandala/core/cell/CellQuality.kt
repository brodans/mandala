package com.mandala.core.cell

enum class Quality(val label: String, val bars: Int) {
    EXCELLENT("Sangat baik", 4),
    GOOD("Baik", 3),
    FAIR("Cukup", 2),
    POOR("Lemah", 1),
    NONE("Tidak ada sinyal", 0),
}

enum class Radio(val label: String, val short: String) {
    NR("5G NR", "5G"),
    LTE("4G LTE", "4G"),
    WCDMA("3G WCDMA", "3G"),
    GSM("2G GSM", "2G"),
}

/** Ambang yang lazim dipakai teknisi lapangan. Nilai kosong berarti modem tidak melaporkannya. */
object CellQuality {
    fun ofPower(radio: Radio, dbm: Int?): Quality {
        if (dbm == null) return Quality.NONE
        val (a, b, c, d) =
            when (radio) {
                Radio.NR -> listOf(-80, -90, -100, -120)
                Radio.LTE -> listOf(-85, -95, -105, -120)
                Radio.WCDMA -> listOf(-75, -85, -95, -110)
                Radio.GSM -> listOf(-70, -85, -95, -108)
            }
        return when {
            dbm >= a -> Quality.EXCELLENT
            dbm >= b -> Quality.GOOD
            dbm >= c -> Quality.FAIR
            dbm >= d -> Quality.POOR
            else -> Quality.NONE
        }
    }

    fun ofRsrq(db: Int?): Quality =
        when {
            db == null -> Quality.NONE
            db >= -10 -> Quality.EXCELLENT
            db >= -15 -> Quality.GOOD
            db >= -19 -> Quality.FAIR
            else -> Quality.POOR
        }

    fun ofSinr(db: Int?): Quality =
        when {
            db == null -> Quality.NONE
            db >= 20 -> Quality.EXCELLENT
            db >= 13 -> Quality.GOOD
            db >= 0 -> Quality.FAIR
            else -> Quality.POOR
        }

    fun ofWifi(rssi: Int?): Quality =
        when {
            rssi == null -> Quality.NONE
            rssi >= -55 -> Quality.EXCELLENT
            rssi >= -67 -> Quality.GOOD
            rssi >= -75 -> Quality.FAIR
            rssi >= -90 -> Quality.POOR
            else -> Quality.NONE
        }

    /** Posisi jarum 0..1 pada rentang yang masuk akal bagi tiap teknologi. */
    fun fraction(radio: Radio, dbm: Int): Float {
        val (low, high) =
            when (radio) {
                Radio.NR,
                Radio.LTE -> -130 to -60
                Radio.WCDMA -> -115 to -55
                Radio.GSM -> -110 to -50
            }
        return ((dbm - low).toFloat() / (high - low)).coerceIn(0f, 1f)
    }

    fun wifiFraction(rssi: Int): Float = ((rssi + 95) / 65f).coerceIn(0f, 1f)

    /** Satu kalimat saran dari dua ukuran utama. */
    fun advice(power: Quality, clean: Quality): String =
        when {
            power == Quality.NONE -> "Di luar jangkauan. Pindah ke tempat lebih terbuka."
            clean == Quality.NONE -> "Kekuatan sinyal ${power.label.lowercase()}."
            power.bars >= 3 && clean.bars >= 3 ->
                "Kuat dan bersih. Cocok untuk panggilan video dan gim."
            power.bars >= 3 -> "Sinyal kuat, tetapi menara ramai atau ada gangguan."
            clean.bars >= 3 -> "Sinyal jauh, tetapi bersih. Internet masih lancar."
            else -> "Lemah dan terganggu. Dekati jendela atau pindah tempat."
        }
}
