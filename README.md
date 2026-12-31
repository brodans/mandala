<p align="center"><img src="docs/logo.svg" width="112" alt="Logo Mandala"></p>
<h1 align="center">Mandala</h1>
<p align="center">Telepon, jaringan, VPN, dan lokasi dalam satu aplikasi Android native.</p>

Mandala ditulis dengan Kotlin dan Jetpack Compose untuk Android 8.0 ke atas. Tidak ada iklan, akun, atau pelacak.

## Isi aplikasi

| Menu | Yang dikerjakan |
| --- | --- |
| Telepon | Menjadi aplikasi Telepon default: papan angka T9, riwayat, kontak, layar panggilan, tahan, gabung, bisukan, dan pilihan audio |
| Telepon ulang | Menelepon nomor yang sama sampai diangkat. Status dering, tersambung, dan sibuk dibaca langsung dari sistem telepon |
| Blokir panggilan | Daftar nomor, awalan, bukan kontak, nomor tersembunyi, dan jadwal |
| Tes kecepatan | NDT7 dari M-Lab: ping, jitter, unduh, unggah, dan riwayat |
| VPN | Server VPN Gate bawaan lewat SSTP, atau profil WireGuard sendiri |
| Firewall | Mengatur internet tiap aplikasi untuk Wi-Fi dan data seluler, tanpa root |
| Lokasi | Peta native, joystick mengambang, dan rute jalan sungguhan |
| Wi-Fi | Daftar pemancar, grafik kanal, kanal terbaik, pemeriksaan keamanan, dan perangkat di jaringan |
| Sinyal seluler | RSRP, RSRQ, SINR, band, dan menara |
| Kunci jaringan | Jalan pintas ke layar uji radio untuk memilih 4G atau 5G |
| Perangkat | Prosesor, RAM, baterai, suhu, dan sensor |

Mandala memeriksa versi baru di GitHub, lalu mengunduh dan memasangnya langsung dari aplikasi. Berkasnya dicocokkan dengan SHA-256 dan tanda tangan aplikasi yang terpasang.

Tersedia juga tiga widget, dua tombol Setelan Cepat, pintasan ikon, dan angka kecepatan di status bar.

## Menyiapkan HP

1. **Telepon dan telepon ulang**: jadikan Mandala aplikasi Telepon default saat diminta.
2. **Lokasi**: nyalakan Opsi Pengembang, lalu pilih Mandala di *Pilih aplikasi lokasi simulasi*.
3. **Joystick mengambang**: izinkan *Tampil di atas aplikasi lain*.

## Batas yang perlu diketahui

- Android hanya mengizinkan satu VPN. Firewall memakai jalur yang sama, jadi firewall dijeda selama VPN menyala.
- Server VPN Gate dijalankan relawan. Pengelola server bisa melihat lalu lintas yang tidak terenkripsi, dan server bisa mati kapan saja. Jangan memakainya untuk urusan rahasia.
- Aplikasi biasa tidak bisa mengunci 4G atau 5G secara langsung. Mandala membuka layar bawaan HP tempat pilihan itu berada.
- Sebagian aplikasi bisa mendeteksi lokasi simulasi.

## Susunan kode

- `core`: aturan dan protokol tanpa Android, yaitu mesin telepon ulang, SSTP/PPP, NDT7, rumus sinyal dan Wi-Fi, firewall, rute, dan format angka. Semuanya diuji di JVM.
- `app`: layanan Android, penyimpanan, dan antarmuka Compose.

Keputusan rancangan ada di [docs/DESAIN.md](docs/DESAIN.md).

## Membangun

Semua build berjalan di GitHub Actions.

- **CI** menguji `core`, membangun aplikasi, membuka semua layar di emulator, lalu menjalankan panggilan, telepon ulang, joystick, rute, firewall, VPN, dan tes kecepatan sungguhan. Tangkapan layarnya ada di bagian *Artifacts*.
- **Rilis** berjalan saat tag `v<version-name>` didorong. APK dan AAB ditandatangani dengan Secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, dan `ANDROID_KEY_PASSWORD`.

## Lisensi

Lihat [LICENSE](LICENSE). Data peta © kontributor OpenStreetMap. WireGuard adalah merek dagang Jason A. Donenfeld.
