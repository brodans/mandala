package com.mandala.core.device

/** Nama dagang chip dari kode model. Hanya nama; angka teknis selalu dibaca dari perangkat. */
object SocCatalog {
    private val names =
        linkedMapOf(
            "sm8850" to "Snapdragon 8 Elite Gen 5",
            "sm8750" to "Snapdragon 8 Elite",
            "sm8735" to "Snapdragon 8s Gen 4",
            "sm8650" to "Snapdragon 8 Gen 3",
            "sm8635" to "Snapdragon 8s Gen 3",
            "sm8550" to "Snapdragon 8 Gen 2",
            "sm8475" to "Snapdragon 8+ Gen 1",
            "sm8450" to "Snapdragon 8 Gen 1",
            "sm8350" to "Snapdragon 888",
            "sm8250" to "Snapdragon 865",
            "sm8150" to "Snapdragon 855",
            "sdm845" to "Snapdragon 845",
            "msm8998" to "Snapdragon 835",
            "sm7675" to "Snapdragon 7+ Gen 3",
            "sm7635" to "Snapdragon 7s Gen 3",
            "sm7550" to "Snapdragon 7 Gen 3",
            "sm7475" to "Snapdragon 7+ Gen 2",
            "sm7450" to "Snapdragon 7 Gen 1",
            "sm7435" to "Snapdragon 7s Gen 2",
            "sm7325" to "Snapdragon 778G",
            "sm7250" to "Snapdragon 765G",
            "sm7225" to "Snapdragon 750G",
            "sm7150" to "Snapdragon 730",
            "sm7125" to "Snapdragon 720G",
            "sm6450" to "Snapdragon 6 Gen 1",
            "sm6375" to "Snapdragon 695",
            "sm6350" to "Snapdragon 690",
            "sm6225" to "Snapdragon 680",
            "sm6150" to "Snapdragon 675",
            "sm6125" to "Snapdragon 665",
            "sm6115" to "Snapdragon 662",
            "sm4450" to "Snapdragon 4 Gen 2",
            "sm4350" to "Snapdragon 480",
            "sm4250" to "Snapdragon 460",
            "sdm710" to "Snapdragon 710",
            "sdm660" to "Snapdragon 660",
            "sdm636" to "Snapdragon 636",
            "sdm450" to "Snapdragon 450",
            "msm8953" to "Snapdragon 625",
            "msm8937" to "Snapdragon 430",
            "mt6991" to "Dimensity 9400",
            "mt6989" to "Dimensity 9300",
            "mt6985" to "Dimensity 9200",
            "mt6983" to "Dimensity 9000",
            "mt6897" to "Dimensity 8300",
            "mt6896" to "Dimensity 8200",
            "mt6895" to "Dimensity 8100",
            "mt6893" to "Dimensity 1200",
            "mt6886" to "Dimensity 7200",
            "mt6877" to "Dimensity 900",
            "mt6853" to "Dimensity 720",
            "mt6835" to "Dimensity 6100+",
            "mt6833" to "Dimensity 700",
            "mt6789" to "Helio G99",
            "mt6785" to "Helio G90T",
            "mt6781" to "Helio G96",
            "mt6769" to "Helio G80",
            "mt6768" to "Helio G85",
            "mt6765" to "Helio P35",
            "mt6762" to "Helio P22",
            "s5e9945" to "Exynos 2400",
            "s5e9925" to "Exynos 2200",
            "s5e9840" to "Exynos 2100",
            "s5e8845" to "Exynos 1480",
            "s5e8835" to "Exynos 1380",
            "s5e8825" to "Exynos 1280",
            "s5e3830" to "Exynos 850",
            "gs101" to "Google Tensor",
            "gs201" to "Google Tensor G2",
            "zuma" to "Google Tensor G3",
            "ums9230" to "Unisoc T606",
            "ums512" to "Unisoc T618",
        )

    fun name(model: String): String? {
        val m = model.lowercase()
        return names.entries.firstOrNull { it.key in m }?.value
    }

    /** Nama inti ARM dari pasangan implementer dan part di /proc/cpuinfo. */
    private val cores =
        mapOf(
            0xd03 to "Cortex-A53",
            0xd04 to "Cortex-A35",
            0xd05 to "Cortex-A55",
            0xd07 to "Cortex-A57",
            0xd08 to "Cortex-A72",
            0xd09 to "Cortex-A73",
            0xd0a to "Cortex-A75",
            0xd0b to "Cortex-A76",
            0xd0d to "Cortex-A77",
            0xd41 to "Cortex-A78",
            0xd44 to "Cortex-X1",
            0xd46 to "Cortex-A510",
            0xd47 to "Cortex-A710",
            0xd48 to "Cortex-X2",
            0xd4d to "Cortex-A715",
            0xd4e to "Cortex-X3",
            0xd80 to "Cortex-A520",
            0xd81 to "Cortex-A720",
            0xd82 to "Cortex-X4",
            0xd85 to "Cortex-X925",
            0xd87 to "Cortex-A725",
        )

    fun coreName(implementer: Int, part: Int): String? =
        when (implementer) {
            0x41 -> cores[part]
            0x51 ->
                when (part) {
                    0x001 -> "Oryon"
                    0x800,
                    0x802,
                    0x804 -> "Kryo Gold"
                    0x801,
                    0x803,
                    0x805 -> "Kryo Silver"
                    else -> "Kryo"
                }
            else -> null
        }

    /** Ringkasan inti dari isi /proc/cpuinfo, misalnya "4× Cortex-A78, 4× Cortex-A55". */
    fun coreSummary(cpuinfo: String): String? {
        var implementer: Int? = null
        val found = mutableListOf<String>()
        cpuinfo.lineSequence().forEach { line ->
            val key = line.substringBefore(':').trim().lowercase()
            val value = line.substringAfter(':', "").trim().removePrefix("0x")
            when (key) {
                "cpu implementer" -> implementer = value.toIntOrNull(16)
                "cpu part" -> {
                    val part = value.toIntOrNull(16)
                    if (implementer != null && part != null)
                        coreName(implementer!!, part)?.let(found::add)
                }
            }
        }
        if (found.isEmpty()) return null
        return found
            .groupingBy { it }
            .eachCount()
            .entries
            .reversed()
            .joinToString(", ") { "${it.value}× ${it.key}" }
    }
}
