package com.mandala.core.cell

data class ServiceCode(val title: String, val code: String, val detail: String)

data class MobileOperator(
    val name: String,
    val codes: Set<String>,
    val services: List<ServiceCode>,
)

/** Kode layanan umum operator Indonesia. Kode dapat berubah sewaktu-waktu oleh operator. */
object Operators {
    val all: List<MobileOperator> =
        listOf(
            MobileOperator(
                "Telkomsel",
                setOf("51010"),
                listOf(
                    ServiceCode("Pulsa dan masa aktif", "*888#", "Sisa pulsa dan kuota"),
                    ServiceCode("Beli paket", "*363#", "Menu paket internet dan telepon"),
                    ServiceCode("Nomor saya", "*808#", "Menampilkan nomor kartu ini"),
                ),
            ),
            MobileOperator(
                "Indosat",
                setOf("51001", "51021"),
                listOf(
                    ServiceCode("Pulsa dan kuota", "*123#", "Menu utama IM3"),
                    ServiceCode("Nomor saya", "*123*30#", "Menampilkan nomor kartu ini"),
                ),
            ),
            MobileOperator(
                "XL Axiata",
                setOf("51011", "51008"),
                listOf(
                    ServiceCode("Pulsa dan kuota", "*123#", "Menu utama XL dan Axis"),
                    ServiceCode("Nomor saya", "*123*7*1*2*1#", "Menampilkan nomor kartu ini"),
                ),
            ),
            MobileOperator(
                "Tri",
                setOf("51089"),
                listOf(
                    ServiceCode("Pulsa dan kuota", "*111#", "Menu utama Tri"),
                    ServiceCode("Paket", "*123#", "Menu paket"),
                ),
            ),
            MobileOperator(
                "Smartfren",
                setOf("51009", "51028"),
                listOf(ServiceCode("Pulsa dan kuota", "*999#", "Menu utama Smartfren")),
            ),
        )

    /** Kode standar GSM (3GPP TS 22.030), berlaku di semua operator. */
    val standard: List<ServiceCode> =
        listOf(
            ServiceCode("IMEI", "*#06#", "Menampilkan IMEI perangkat"),
            ServiceCode("Status pengalihan", "*#21#", "Memeriksa pengalihan semua panggilan"),
            ServiceCode("Pengalihan saat sibuk", "*#67#", "Memeriksa pengalihan saat sibuk"),
            ServiceCode("Pengalihan tak terjawab", "*#61#", "Memeriksa pengalihan tak terjawab"),
            ServiceCode("Pengalihan di luar jangkauan", "*#62#", "Memeriksa pengalihan saat mati"),
            ServiceCode("Matikan semua pengalihan", "##002#", "Menghapus semua pengalihan"),
            ServiceCode("Status panggilan tunggu", "*#43#", "Memeriksa panggilan tunggu"),
            ServiceCode("Nyalakan panggilan tunggu", "*43#", "Panggilan kedua tetap masuk"),
            ServiceCode("Status nomor tersembunyi", "*#31#", "Memeriksa penyembunyian nomor"),
        )

    fun byPlmn(plmn: String): MobileOperator? = all.firstOrNull { plmn in it.codes }
}
