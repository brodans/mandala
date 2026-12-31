package com.mandala.core.wifi

enum class Security(val label: String, val grade: Int) {
    OPEN("Terbuka", 0),
    WEP("WEP", 1),
    WPA("WPA", 2),
    WPA2("WPA2", 4),
    WPA2_WPA3("WPA2/WPA3", 5),
    WPA3("WPA3", 6),
    OWE("Terbuka terenkripsi (OWE)", 4),
    ENTERPRISE("Enterprise", 5);

    companion object {
        /** Membaca ScanResult.capabilities, misalnya [WPA2-PSK-CCMP][ESS][WPS]. */
        fun parse(capabilities: String): Security {
            val c = capabilities.uppercase()
            val sae = "SAE" in c
            val psk = "PSK" in c.replace("FT/PSK", "PSK")
            return when {
                "EAP" in c || "SUITE" in c -> ENTERPRISE
                sae && psk -> WPA2_WPA3
                sae -> WPA3
                "OWE" in c -> OWE
                "WPA2" in c || "RSN" in c -> WPA2
                "WPA" in c -> WPA
                "WEP" in c -> WEP
                else -> OPEN
            }
        }
    }
}

enum class Severity {
    GOOD,
    NOTE,
    WARNING,
    DANGER,
}

data class Finding(val severity: Severity, val title: String, val detail: String)

/** Memeriksa keamanan satu jaringan dari hasil pindai. Tidak mengirim apa pun ke jaringan. */
object WifiAudit {
    fun check(target: AccessPoint, all: List<AccessPoint>): List<Finding> = buildList {
        when (target.security) {
            Security.OPEN ->
                add(
                    Finding(
                        Severity.DANGER,
                        "Tanpa sandi",
                        "Orang di sekitar bisa membaca lalu lintas yang tidak terenkripsi. Nyalakan VPN bila harus dipakai.",
                    )
                )
            Security.WEP ->
                add(
                    Finding(
                        Severity.DANGER,
                        "WEP sudah usang",
                        "Sandinya bisa dibongkar dalam hitungan menit. Ganti ke WPA2 atau WPA3.",
                    )
                )
            Security.WPA ->
                add(
                    Finding(
                        Severity.WARNING,
                        "WPA generasi pertama",
                        "Memakai TKIP yang lemah. Ganti ke WPA2 atau WPA3.",
                    )
                )
            Security.WPA2 ->
                add(
                    Finding(
                        Severity.GOOD,
                        "WPA2",
                        "Aman bila sandinya panjang dan tidak mudah ditebak.",
                    )
                )
            Security.WPA2_WPA3 ->
                add(
                    Finding(
                        Severity.GOOD,
                        "WPA2/WPA3",
                        "Perangkat baru memakai WPA3, yang lama tetap bisa masuk.",
                    )
                )
            Security.WPA3 -> add(Finding(Severity.GOOD, "WPA3", "Perlindungan terbaik saat ini."))
            Security.OWE ->
                add(
                    Finding(
                        Severity.NOTE,
                        "Terbuka terenkripsi",
                        "Lalu lintas dilindungi, tetapi pemilik jaringan tidak dibuktikan.",
                    )
                )
            Security.ENTERPRISE ->
                add(Finding(Severity.GOOD, "Enterprise", "Setiap orang masuk dengan akun sendiri."))
        }
        if (target.wps)
            add(
                Finding(
                    Severity.WARNING,
                    "WPS menyala",
                    "PIN WPS bisa ditebak. Matikan WPS di pengaturan router.",
                )
            )
        if (target.capabilities.contains("TKIP", true) && target.security.grade >= 4)
            add(
                Finding(
                    Severity.NOTE,
                    "TKIP masih diizinkan",
                    "Pilih AES/CCMP saja agar lebih aman dan cepat.",
                )
            )
        if (target.hidden)
            add(
                Finding(
                    Severity.NOTE,
                    "Nama disembunyikan",
                    "Tidak menambah keamanan, dan HP Anda akan menyebut namanya di mana-mana.",
                )
            )
        twins(target, all)
            .takeIf { it.isNotEmpty() }
            ?.let { list ->
                add(
                    Finding(
                        Severity.WARNING,
                        "Ada nama kembar dengan keamanan berbeda",
                        "${list.size} pemancar lain memakai nama \"${target.ssid}\" dengan perlindungan lebih lemah. Bisa jadi jaringan tiruan.",
                    )
                )
            }
    }

    /** Pemancar bernama sama tetapi lebih lemah perlindungannya, ciri jaringan tiruan. */
    fun twins(target: AccessPoint, all: List<AccessPoint>): List<AccessPoint> =
        if (target.hidden) emptyList()
        else
            all.filter {
                it.bssid != target.bssid &&
                    it.ssid == target.ssid &&
                    it.security.grade < target.security.grade - 1
            }

    fun score(findings: List<Finding>): Int =
        findings
            .fold(100) { s, f ->
                s -
                    when (f.severity) {
                        Severity.DANGER -> 70
                        Severity.WARNING -> 25
                        Severity.NOTE -> 8
                        Severity.GOOD -> 0
                    }
            }
            .coerceIn(0, 100)
}
