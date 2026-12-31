# Desain Mandala 2.0

Disetujui 1 Januari 2027.

## Tujuan

Satu aplikasi harian untuk telepon, jaringan, dan lokasi. Setiap tombol menghasilkan efek nyata. Data yang tidak bisa dibaca ditampilkan sebagai "tidak tersedia", tidak pernah dikarang.

## Pilihan

| Pilihan | Alasan |
| --- | --- |
| Kotlin native, bukan KMP | Semua fitur inti hanya ada di Android |
| Mandala menjadi aplikasi Telepon default | Hanya itu cara andal mengetahui panggilan sudah diangkat |
| `:core` Kotlin murni, `:app` Android | Aturan dan protokol diuji tanpa emulator |
| Speed test M-Lab NDT7 | Mesin yang sama dengan tes kecepatan Google |
| VPN Gate lewat SSTP, ditulis sendiri | Daftar server gratis; OpenVPN berlisensi GPL, proyek ini MIT |
| WireGuard untuk server sendiri | Pustaka resmi, lisensi Apache 2.0 |
| MapLibre dan OpenFreeMap | Peta native tanpa kunci API |
| OSRM untuk rute | Garis rute mengikuti jalan |

## Batasan

- Android hanya mengizinkan satu VPN aktif. Firewall berhenti saat VPN menyala, lalu aktif lagi sesudahnya.
- Tahan dering dihitung sejak panggilan keluar masuk status DIALING. Android tidak memberi tahu saat HP tujuan mulai berdering, jadi tersedia setelan "jeda sambung".
- Mock GPS hanya berjalan setelah Mandala dipilih di Opsi Pengembang.
- Server VPN Gate dikelola relawan.
- Mengunci 4G atau 5G hanya bisa lewat menu tersembunyi pabrikan.
