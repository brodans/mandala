# Mandala Net

<p>
  <img alt="Tauri" src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0B1220" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-stable-000000?logo=rust&logoColor=white" />
  <img alt="Android" src="https://img.shields.io/badge/Android-API%2024%2B-3DDC84?logo=android&logoColor=0B1220" />
</p>

**Mandala Net** adalah aplikasi utilitas jaringan, diagnostik perangkat, dan keamanan bergaya *cyber* untuk Android yang dibangun ulang dengan **Tauri v2 + React + TypeScript**, dengan pemrosesan inti di **Rust** dan integrasi fitur Android melalui jembatan native tipis. Tersedia juga sebagai aplikasi web (Vite) dan desktop (Tauri) dengan fallback aman untuk fitur yang membutuhkan perangkat Android.

---

## Daftar Isi

- [Fitur Utama](#fitur-utama)
- [Arsitektur & Struktur Proyek](#arsitektur--struktur-proyek)
- [Teknologi](#teknologi)
- [Prasyarat](#prasyarat)
- [Menjalankan & Build](#menjalankan--build)
- [Android Native & Izin](#android-native--izin)
- [CI/CD & Release](#cicd--release)
- [Penyimpanan Data & Privasi](#penyimpanan-data--privasi)
- [Fallback Web/Desktop](#fallback-webdesktop)
- [Troubleshooting](#troubleshooting)

---

## Fitur Utama

### Sinyal & Dashboard (`Sinyal`)
- Monitor sinyal seluler & Wi-Fi real-time: RSSI/RSRP/RSRQ/SINR, kualitas, dBm, dan tower seluler terdeteksi.
- Detail SIM 1 & SIM 2, panduan kualitas sinyal, statistik & riwayat sinyal, diagnosa Wi-Fi.
- **Wi-Fi Analyzer**: daftar AP, grafik channel, rating channel, time graph, vendor/OUI lookup, compare AP, filter band/keamanan/RSSI/SSID, toggle SSID hidden, tampilan ringkas/lengkap.
- Rating/channel plan dihitung oleh engine **Rust native** (`analyze_wifi_channels`) saat berjalan di Tauri, dengan fallback TypeScript identik di browser (`Engine: Rust native` / `Engine: lokal`); termasuk metadata DFS/UNII/lebar kanal & rekomendasi.
- **Snapshot scan** lengkap (simpan/muat/export/import/bandingkan dengan scan live, migrasi format lama).
- **Diagnostik & Pemulihan Wi-Fi** (native Android): status adapter/link/DNS/gateway/captive/validasi, sambung ulang, toggle Wi-Fi, buka panel/pengaturan Wi-Fi (fallback aman).
- **Audit Postur Wi-Fi** defensif: skor/grade keamanan (open/WEP/WPA2/WPA3/WPS/enterprise), temuan, dan indikasi SSID ganda/evil-twin (heuristik).
- **Handshake/PMKID Analyzer** (defensif, offline): verifikasi passphrase/wordlist dari capture `.pcap/.pcapng/.cap` milik sendiri via WebCrypto (tanpa deauth/capture/injeksi).
- **Wi-Fi Widget** Android: konfigurasi judul/field/aksi/interval refresh (AlarmManager) via bridge + SharedPreferences, preview di app.

### Force Network (`Force`)
- Panduan & pintasan membuka **Radio Info / Phone Info** untuk lock jaringan (LTE Only / NR Only) dengan rantai intent multi-vendor.
- Mode jaringan decoder, referensi band LTE, direktori operator, kode rahasia (USSD/MMI), dan panduan cepat.

### Call Screening (`Call`)
- Manajer pemblokir panggilan via `CallScreeningService`: blokir semua panggilan atau hanya nomor unknown/private.
- Whitelist kontak, statistik panggilan diblokir, dan log panggilan.

### Auto Redial (`Redial`)
- Panggilan ulang otomatis dengan konfigurasi delay, durasi dering, dan maksimum percobaan.
- Foreground service native Android + overlay melayang (pause/resume/stop) + wake lock.
- Preset redial, log sesi, dan pengujian panggilan.

### Speed Test (`Speed`)
- Pengujian ping, jitter, packet loss, download, dan upload dengan **speedometer gauge** real-time dan indikator setiap fase.
- Server otomatis (terdekat) / manual, server kustom (tambah/hapus), ping semua server + ranking.
- Konfigurasi durasi DL/UL, thread DL/UL, jumlah ping; loaded latency/bufferbloat (saat download).
- Analitik riwayat/tren (DL/UL/loaded ping), klasifikasi kualitas, ringkasan (copy/share), ekspor CSV.

### VPN Manager (`VPN`)
- Impor/paste konfigurasi `.ovpn` dan tambah profil manual.
- Parsing & validasi profil di **Rust** (`parse_vpn_config`, `validate_vpn_profile`): server, port, protokol, remote, cipher, auth, sertifikat/key, device.
- Manajemen profil tersimpan, log aktivitas VPN, kontrol layanan VPN native Android.
- UX jujur: di non-Android tidak menampilkan status connect palsu; pesan jelas saat engine tunnel native belum tersedia.

### Firewall (`Firewall`)
- Firewall lokal berbasis Android `VpnService`: blokir aplikasi per jenis jaringan (**Wi-Fi** dan **Seluler**) secara terpisah.
- Tampilan daftar aplikasi dengan ikon aplikasi, pencarian, profil aturan, ringkasan aturan, dan statistik data terblokir.
- **Global Kill Switch** dan notifikasi status foreground dengan ikon Mandala.

### Perangkat & Sensor (`Device`)
- Informasi hardware & software: SoC/CPU, live CPU core clocks, GPU/rendering, RAM/penyimpanan, layar.
- Status baterai, thermal zones real-time, daftar sensor, runtime jaringan, dan keamanan sistem.
- Ekspor laporan perangkat (Markdown).

### Tools Jaringan (`Tools`)
- **Ping** multi-target, **DNS Benchmark**, DNS over HTTPS (Cloudflare) lookup, HTTP Check, info IP publik.
- Kalkulator subnet/CIDR, agregasi CIDR, IPv6, bandwidth, RF calculator, MAC lookup/OUI.
- Referensi port jaringan, HTTP status code, kamus istilah jaringan, direktori ASN.
- Security checklist dan permission center.

### Mandala Pair (`Mandala Pair`)

- Kirim/siapkan file/teks antar perangkat di jaringan lokal lewat URL/QR Mandala Pair.
- Cek status server (auto-refresh), pilih alamat jaringan, buka/salin link, dan start/stop server native Rust mandiri dari aplikasi.
- Server native bawaan: web UI lokal + relay WebSocket, **pairing token**, **inbox/riwayat transfer**, **storage file penerima + download endpoint**, **checksum SHA-256**, **upload resumable (chunk + offset)**, **progress upload**, dan **E2EE AES-GCM** (WebCrypto, kunci dari token) untuk payload file.
- Untuk mode P2P/WebRTC penuh gaya PairDrop, bisa diarahkan ke server PairDrop yang kompatibel di jaringan yang sama.

### Lokasi Palsu / Mock GPS (`Lokasi`)
- Menu khusus mock location dengan peta interaktif (MapLibre): atur titik, rute/waypoint, dan simulasi gerak.
- Preset kecepatan (jalan, sepeda, motor, mobil), mode realistis, jeda di waypoint, dan rute tersimpan.
- Integrasi Android: foreground service lokasi, update posisi real-time, dan tombol membuka **Opsi Pengembang** / pemilihan aplikasi mock location.
- Panduan langkah mengaktifkan Mandala Net sebagai aplikasi mock location.

### Kamera Watermark (`Kamera`)
- Pengambilan foto dengan watermark kustom: judul, logo, subjudul, alamat, koordinat, tanggal/waktu, warna, dan ukuran font.
- Gaya **default** dan **simple**, default judul `MANDALA MAPS` + logo Mandala.
- **Preset watermark** (simpan/apply/hapus), logo kustom otomatis di-downscale agar hemat penyimpanan.
- Ambil koordinat GPS dan simpan hasil foto ke galeri Android.

### ProxyPin Toolbox (`ProxyPin`)
- Manajemen konfigurasi proxy (host/port/tipe/status) dan **HTTP Request Composer** (method, URL, headers, body).
- Import cURL, repeat send + delay + ringkasan, copy cURL/fetch, simpan request, favorit.
- Riwayat request: filter query/domain/status, inspect, replay, favorit; export/import JSON + **HAR 1.2**.
- **Rules / Rewrite manager** + script/engine tester, dan **Environment Variables** dengan substitusi `{{nama}}` (URL/headers/body, send/cURL/fetch, warning var undefined).
- Tools: encode/decode, hash, AES (WebCrypto), UUID, JWT decode, timestamp, JSON formatter/validator, regex, diff teks, URL parser, WebSocket tester, network check.

### Logs & Riwayat (`Logs`)
- Riwayat speed test, panggilan diblokir, statistik firewall, dan log aplikasi dalam satu tempat.
- Filter per kategori, refresh, hapus, dan ekspor CSV.

### Lintas Aplikasi
- **Command Palette** pencarian menu cepat: `Ctrl/Cmd + K` atau `/`, navigasi keyboard, akses menu & aksi (pengaturan, tema).
- Tema **Dark** dan **AMOLED**.
- **Pengaturan & Diagnostik**: export/import pengaturan, diagnostik runtime, pintasan izin notifikasi, dan menu Opsi Pengembang/Mock Location.
- **Widget Android**:
  - `FirewallWidgetProvider`: toggle firewall, pintasan Force LTE, Speed Test, dan Redial.
  - `WifiWidgetProvider`: informasi Wi-Fi (SSID, sinyal, IP, dll.) dengan refresh otomatis saat perubahan konektivitas.
- Notifikasi Android menggunakan ikon Mandala (`ic_notif_mandala`), status/notification bar tetap terbaca di dark mode.
- UI responsif tanpa overflow horizontal, animasi splash, dialog detail, toast, dan dialog konfirmasi/alerts native-aware.

---

## Arsitektur & Struktur Proyek

```text
.
├── src/                          # Frontend React + TypeScript (Vite)
│   ├── App.tsx                   # Shell aplikasi, routing tab, command palette
│   ├── main.tsx                  # Entry point React
│   ├── index.css                 # Design system & tema (Tailwind v4 + CSS variables)
│   ├── types.ts                  # Tipe bersama
│   ├── components/               # Komponen UI (analyzer, kartu, controls, dialog, dll.)
│   ├── data/                     # Data referensi statis (band, carrier, port, kode, dll.)
│   ├── hooks/                    # Hook state & integrasi fitur
│   ├── lib/                      # Logika murni, bridge native, engine, storage, ekspor
│   └── pages/                    # Halaman per menu/tab
├── src-tauri/                    # Aplikasi Tauri v2 (Rust)
│   ├── src/lib.rs                # Command Rust: VPN parser/validator, WiFi channel analyzer
│   ├── src/main.rs               # Entry point desktop
│   ├── capabilities/             # Izin Tauri
│   ├── icons/                    # Ikon aplikasi
│   ├── Cargo.toml                # Konfigurasi crate & profil release
│   └── tauri.conf.json           # Konfigurasi Tauri & Android (minSdk 24)
├── android-native/               # Sumber native Android yang di-inject saat patch
│   ├── java/com/mandala/net/     # Glue Android: bridge, monitor sinyal, widget
│   │   └── service/              # Service native: VPN, Mock Location, Redialer
│   └── res/                      # Drawable, layout, xml widget, values (dark/light)
├── tools/
│   └── patch-android-native.mts  # Patcher project Android hasil `tauri android init`
├── keystore/                     # Keystore release & panduan signing
├── public/                       # Aset publik (logo, gambar)
├── .github/workflows/            # Workflow CI build APK release
├── package.json                  # Script npm & dependensi
├── tsconfig.json                 # TypeScript strict + noUnusedLocals/Parameters
├── vite.config.ts                # Konfigurasi Vite
└── postcss.config.ts             # Konfigurasi Tailwind/PostCSS
```

### Alur integrasi
1. UI React/TypeScript menangani tampilan dan logika aplikasi.
2. Operasi berat/introspeksi (analisis channel Wi-Fi, parsing/validasi VPN) berjalan di **Rust** melalui Tauri command.
3. Fitur yang membutuhkan API framework Android (VpnService, CallScreeningService, foreground service, widget, telephony, kamera/galeri) memakai **Kotlin glue tipis** di `android-native/` yang di-inject oleh `tools/patch-android-native.mts` ke project Android (`src-tauri/gen/android`).
4. Di luar Android, `src/lib/bridge.ts` menyediakan fallback aman sehingga UI tetap berfungsi.

---

## Teknologi

| Lapisan | Teknologi |
| --- | --- |
| UI | React 19, TypeScript 6 (strict), Lucide React, MapLibre GL |
| Build | Vite 8, Tailwind CSS 4 + PostCSS |
| Desktop/Android shell | Tauri v2 (`@tauri-apps/api`, plugin notification & opener) |
| Backend native | Rust (serde, serde_json, tauri) |
| Android native | Kotlin glue (Android SDK API 24+, foreground services, VpnService, widget, bridge) |
| CI/CD | GitHub Actions (Node 22, JDK 21, Rust stable, Android SDK 35, NDK 27) |

---

## Prasyarat

### Web / Frontend
- Node.js 22+ dan npm
- (Opsional) Rust stable untuk menjalankan Tauri desktop

### Android
- Semua prasyarat web di atas
- **Rust stable** + target `aarch64-linux-android`
- **JDK 21**
- **Android SDK**:
  - Platform `android-35`
  - Build-tools `35.0.0`
  - NDK `27.0.12077973`
- Environment `ANDROID_HOME` dan `NDK_HOME` sesuai instalasi SDK

---

## Menjalankan & Build

### 1. Instal dependensi
```bash
npm install
```

### 2. Mode development web
```bash
npm run dev
```

### 3. Typecheck & build web
```bash
npm run typecheck
npm run build
```
`npm run build` menjalankan `tsc --noEmit` (dengan `noUnusedLocals` & `noUnusedParameters`) lalu build produksi ke `dist/`.

### 4. Tauri desktop
```bash
npm run tauri:dev     # development
npm run tauri:build   # build release desktop
```

### 5. Android (Tauri v2)

Inisialisasi project Android + inject sumber native (pertama kali):
```bash
npm run tauri:android:init
```

Build APK release (aarch64):
```bash
npm run tauri:android:build
```

Menjalankan ke perangkat/emulator:
```bash
npm run tauri:android:dev
```

> `tauri:android:init` menjalankan `tauri android init` lalu `tsx tools/patch-android-native.mts`.
> `tauri:android:build` menjalankan patcher terlebih dahulu, kemudian `tauri android build --apk --target aarch64`.
> Project Android hasil generate berada di `src-tauri/gen/android` (diabaikan git).

---

## Android Native & Izin

### Service & receiver native
- `MandalaBridge`: jembatan JavaScript–Android untuk fitur native.
- `SignalStrengthMonitor`: pemantauan sinyal seluler, Wi-Fi, dan tower.
- `FirewallVpnService` + `VpnPermissionActivity`: firewall per aplikasi berbasis `VpnService`.
- `MandalaVpnService`: layanan VPN Android.
- `MockLocationService`: layanan mock location dengan update posisi real-time.
- `RedialerService` + `CallStateMonitor` + `RedialerState`: auto redialer foreground service & overlay.
- `CallScreener`: `CallScreeningService` untuk memblokir panggilan.
- `FirewallWidgetProvider` & `WifiWidgetProvider`: widget home screen.
- `SettingsHelper`, `HardwareUtils`, `SystemInfoProvider`, `SpeedTestManager`: dukungan data native.

### Izin Android utama
Manifest hasil patch menambahkan izin berikut:
- Jaringan & Wi-Fi: `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_STATE`, `NEARBY_WIFI_DEVICES`
- Lokasi & mock location: `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_MOCK_LOCATION`
- Telepon: `READ_PHONE_STATE`, `READ_PHONE_NUMBERS`, `CALL_PHONE`, `ANSWER_PHONE_CALLS`, `READ_CONTACTS`
- Kamera & notifikasi: `CAMERA`, `POST_NOTIFICATIONS`
- Layanan latar: `WAKE_LOCK`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC`, `FOREGROUND_SERVICE_SPECIAL_USE`, `FOREGROUND_SERVICE_SYSTEM_EXEMPTED`, `FOREGROUND_SERVICE_LOCATION`
- Overlay & baterai: `SYSTEM_ALERT_WINDOW`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`

Beberapa fitur membutuhkan izin runtime dan persetujuan khusus:
- **Firewall**: persetujuan `VpnService` saat pertama kali mengaktifkan firewall.
- **Overlay Redialer**: izin "Draw over other apps".
- **Mock Location**: aktifkan Opsi Pengembang → pilih Mandala Net sebagai aplikasi lokasi mock.
- **Kamera**: izin kamera dan akses lokasi; penyimpanan ke galeri melalui bridge native.

### Aktivasi Mock Location
1. Buka tab **Lokasi**.
2. Tekan tombol membuka **Opsi Pengembang** (atau buka manual: Pengaturan → Tentang Ponsel → ketuk Build Number 7x).
3. Masuk ke **Select mock location app** → pilih **Mandala Net**.
4. Kembali ke aplikasi, atur rute/titik, lalu mulai simulasi.

### Signing Release
Repo menyertakan keystore fallback di `keystore/` (lihat `keystore/README.md` untuk detail). Untuk produksi, gunakan **GitHub Secrets**:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

---

## CI/CD & Release

Workflow: `.github/workflows/tauri-android.yml` (`Tauri Android (APK Release)`).

**Trigger:**
- Push ke `main` / `master` (dengan path filter: `src/**`, `src-tauri/**`, `public/**`, `android-native/**`, `tools/patch-android-native.mts`, `keystore/**`, `package*.json`, `index.html`, workflow)
- Tag `v*`
- Manual `workflow_dispatch`

**Langkah utama:**
1. Setup Node 22, Rust (target `aarch64-linux-android`), JDK 21, Android SDK.
2. Install SDK platform 35, build-tools 35.0.0, NDK 27.0.12077973.
3. `npm ci`, lalu `npm run tauri:android:init` (generate project Android + patch native).
4. Resolve signing config: prioritas `ANDROID_KEYSTORE_BASE64` secret, fallback ke `keystore/mandala-release.jks`.
5. `npm run tauri:android:build` dengan retry otomatis satu kali untuk kegagalan transien.
6. Kumpulkan APK ke `release/MANDALA-<version>-android.apk`, upload sebagai artifact.
7. Pada tag `v*` atau `workflow_dispatch`: buat **GitHub Release** dengan APK terlampir.

---

## Penyimpanan Data & Privasi

- Sebagian besar preferensi, riwayat, log, preset, dan snapshot disimpan **secara lokal di perangkat** (localStorage/web storage pada UI serta SharedPreferences pada sisi native).
- Tidak ada backend Mandala Net bawaan; request HTTP/DNS/ping dilakukan langsung dari perangkat ke tujuan yang dipilih pengguna.
- Ekspor laporan/CSV/JSON dibuat di sisi klien dan diunduh/dibagikan oleh pengguna.
- Kredensial keystore sebaiknya disimpan sebagai GitHub Secrets dan tidak dipublikasikan.

---

## Fallback Web/Desktop

Pada web/desktop, UI tetap dapat digunakan dengan aman:
- Data referensi, kalkulator jaringan, tools ProxyPin, command palette, pengaturan, ekspor/impor, dan sebagian analisis berjalan lokal di browser.
- Fitur native Android (VpnService firewall/VPN, call screening, telephony/sinyal seluler native, redialer otomatis, mock location service, kamera/galeri, widget) membutuhkan build Android.
- Engine Wi-Fi analyzer otomatis fallback ke implementasi TypeScript bila Rust/Tauri tidak tersedia.

---

## Troubleshooting

- **Patcher melaporkan project Android belum ada**: jalankan `npm run tauri:android:init` terlebih dahulu.
- **Build Android gagal karena SDK/NDK**: pastikan platform 35, build-tools 35.0.0, NDK 27.0.12077973, dan JDK 21 terpasang.
- **Firewall tidak aktif**: selesaikan dialog persetujuan VPN Android saat pertama kali diaktifkan.
- **Mock location tidak berpindah**: pastikan Mandala Net dipilih di Opsi Pengembang dan izin lokasi diberikan.
- **Widget tidak ter-update**: tambahkan ulang widget atau picu refresh dari aplikasi/perubahan konektivitas.
- **Build web gagal karena unused variable**: `tsconfig.json` mengaktifkan `noUnusedLocals` dan `noUnusedParameters`; bersihkan import/variabel yang tidak terpakai.

---

Butuh detail signing dan kredensial fallback? Lihat [`keystore/README.md`](keystore/README.md).
