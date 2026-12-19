# Mandala Net

<p>
  <img alt="Tauri" src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0B1220" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-Tauri_Backend-000000?logo=rust&logoColor=white" />
  <img alt="Android" src="https://img.shields.io/badge/Android-API%2024%2B-3DDC84?logo=android&logoColor=0B1220" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-22c55e" />
</p>

**Mandala Net** adalah aplikasi utilitas jaringan, diagnostik perangkat, dan keamanan untuk Android yang dibangun dengan **Tauri v2 + React + TypeScript**. Logika inti ditempatkan di **TypeScript/Rust**, sementara integrasi Android menggunakan **Kotlin/Java tipis** sebagai bridge/service/receiver/widget native.

Aplikasi ini juga dapat dijalankan sebagai web (Vite) untuk pengembangan UI, dengan fallback aman untuk fitur yang membutuhkan kemampuan native Android.

---

## Daftar Isi

- [Ringkasan](#ringkasan)
- [Fitur per Menu](#fitur-per-menu)
- [Arsitektur](#arsitektur)
- [Teknologi](#teknologi)
- [Prasyarat](#prasyarat)
- [Menjalankan & Build](#menjalankan--build)
- [Build Android (Tauri)](#build-android-tauri)
- [Android Native & Izin](#android-native--izin)
- [CI/CD](#cicd)
- [Penyimpanan Data & Privasi](#penyimpanan-data--privasi)
- [Batasan yang Jujur](#batasan-yang-jujur)
- [Troubleshooting](#troubleshooting)
- [Lisensi & Developer](#lisensi--developer)

---

## Ringkasan

Mandala Net memadukan pemantauan sinyal, analisis Wi-Fi, utilitas jaringan, speed test, firewall lokal, VPN profile manager, mock location, kamera watermark, toolbox ProxyPin-style, dan Mandala Pair (transfer lokal) dalam satu aplikasi.

Prinsip implementasi:
- **Fungsional nyata:** aksi UI memiliki efek nyata atau fallback yang jelas.
- **Mobile-first:** layout responsif, aman di layar kecil, tanpa overflow horizontal.
- **Native-safe:** fitur Android-only tidak memalsukan status di web/desktop.
- **Ringan & terintegrasi:** tanpa menambah dependency berat yang tidak perlu.

---

## Fitur per Menu

### 1. Sinyal (`Sinyal`)
- Monitor sinyal seluler & Wi-Fi real-time (RSSI/RSRP/RSRQ/SINR, kualitas, dBm, operator/tower).
- Ringkasan SIM 1/SIM 2, panduan kualitas sinyal, statistik/riwayat sinyal.
- Diagnostik Wi-Fi: SSID, BSSID, RSSI, link speed, frekuensi/channel, IP/MAC.
- **Wi-Fi Analyzer**: daftar AP, filter band/keamanan/RSSI/SSID, toggle SSID hidden, tampilan ringkas/lengkap, grafik channel, rating channel, time graph, detail AP, estimasi jarak, vendor OUI, compare AP, copy/share/export CSV/JSON.
- **Channel plan/rating**: dihitung oleh engine **Rust native** (`analyze_wifi_channels`) saat berjalan di Tauri, dengan fallback TypeScript identik di browser (`Engine: Rust native` / `Engine: lokal`), termasuk metadata DFS/UNII/lebar kanal & rekomendasi.
- **Snapshot scan**: simpan/muat/export/import/bandingkan dengan scan live (migrasi format lama).
- **Diagnostik & Pemulihan Wi-Fi** (native Android): status adapter/link/DNS/gateway/captive/validasi, sambung ulang, toggle Wi-Fi, buka panel/pengaturan Wi-Fi (fallback aman).
- **Audit Postur Wi-Fi** (defensif): skor/grade keamanan (open/WEP/WPA2/WPA3/WPS/enterprise), temuan, dan indikasi SSID ganda/evil-twin (heuristik).
- **Handshake/PMKID Analyzer** (defensif, offline): verifikasi passphrase/wordlist dari capture `.pcap/.pcapng/.cap` milik sendiri via WebCrypto (tanpa deauth/capture/injeksi).
- **Wi-Fi Widget config**: judul/field/aksi/interval refresh (AlarmManager) via bridge + SharedPreferences, preview di app.

### 2. Force (`Force`)
- Pintasan/intent multi-vendor untuk membuka Radio Info/Phone Info & pengaturan seluler.
- Decoder mode jaringan, referensi band, direktori operator, kode USSD/MMI, panduan fallback.

### 3. Call Screening (`Call`)
- CallScreeningService untuk blokir semua panggilan atau nomor unknown/private.
- Whitelist kontak, statistik, dan log panggilan diblokir.

### 4. Auto Redial (`Redial`)
- Auto redial native dengan delay, durasi dering, maksimum percobaan.
- Foreground service + overlay (pause/resume/stop), preset, log sesi, status.

### 5. Speed Test (`Speed`)
- Speedometer gauge real-time.
- Server otomatis (terdekat) / manual, server kustom (tambah/hapus), ping semua server + ranking.
- Konfigurasi durasi DL/UL, thread DL/UL, jumlah ping.
- Hasil ping/jitter/loss/download/upload, loaded latency/bufferbloat.
- Analitik riwayat/tren (DL/UL/loaded ping), klasifikasi kualitas, ringkasan copy/share, export CSV.

### 6. VPN (`VPN`)
- Impor/paste `.ovpn` dan tambah profil manual.
- Parsing & validasi profil di **Rust** (`parse_vpn_config`, `validate_vpn_profile`): server, port, proto, remote, cipher, auth, cert/key, device.
- Manajemen profil, log aktivitas, kontrol layanan VPN native Android.
- UX jujur: non-Android tidak menampilkan status connect palsu; pesan jelas saat engine tunnel native belum tersedia.

### 7. Firewall (`Firewall`)
- Firewall lokal berbasis Android `VpnService`: blokir app per Wi-Fi/seluler.
- Global kill switch, profil/ringkasan aturan, statistik data terblokir, ikon aplikasi.
- Notifikasi foreground/status dengan ikon Mandala.

### 8. Device (`Device`)
- Snapshot hardware/software: CPU/core clocks, GPU/render, RAM/storage, layar.
- Baterai, thermal zone, sensor, runtime jaringan, keamanan sistem.
- Ekspor laporan perangkat (Markdown).

### 9. Tools (`Tools`)
- Diagnostik: ping multi-target, DNS benchmark, DoH lookup, HTTP check, IP publik.
- Subnet/IP: subnet/CIDR, agregasi CIDR, IPv6 tools.
- RF/Bandwidth: kalkulator RF & bandwidth.
- Referensi: port, HTTP status, istilah jaringan, ASN.
- Audit & izin: permission center/security checklist.

### 10. Mandala Pair (`Mandala Pair`)
- Transfer lokal mandiri antar perangkat di jaringan yang sama via QR/link.
- Cek status server (auto-refresh), pilih alamat jaringan, buka/salin link, start/stop server native Rust.
- **Server native bawaan (Rust/Tauri):** web UI lokal + relay WebSocket + API lokal.
- **Fitur transfer end-to-end lokal:**
  - Pairing token (auth untuk upload/download/inbox/WS)
  - Inbox/riwayat transfer (list/download/delete/clear)
  - Storage file penerima di sisi server lokal
  - Download endpoint
  - Checksum SHA-256
  - Upload resumable (chunk + offset + retry)
  - Progress upload
  - E2EE payload file (AES-GCM WebCrypto, kunci diturunkan dari token pair) pada web UI bawaan
- Untuk mode P2P/WebRTC penuh gaya PairDrop, dapat diarahkan ke server PairDrop kompatibel.

### 11. Lokasi (`Lokasi`)
- Mock GPS native Android (tab khusus, terpisah dari Sinyal).
- Peta MapLibre: set titik, rute/waypoint, simulasi gerak.
- Preset kecepatan, loop, jeda waypoint, rute tersimpan.
- Foreground service, update lokasi real-time, pintasan Opsi Pengembang/mock location app.

### 12. Kamera (`Kamera`)
- Foto dengan watermark kustom: judul/logo/subjudul/alamat/koordinat/tanggal-waktu/warna/ukuran/posisi.
- Preset watermark, logo kustom, ambil koordinat GPS.
- Simpan/share hasil foto.

### 13. ProxyPin (`ProxyPin`)
- Proxy config lokal (host/port/type/bypass).
- HTTP Request Composer: method/URL/headers/body, import cURL, repeat+delay+ringkasan, copy cURL/fetch, save body.
- History: filter query/domain/status, inspect, replay, favorite, export/import JSON + HAR 1.2.
- Favorites/saved requests.
- Rules/Rewrite/Script manager + tester, Environment Variables (`{{nama}}` substitution).
- Tools: URL parser, encode/decode, hash, AES (WebCrypto), JWT decode, timestamp, JSON formatter/validator, regex tester, diff teks, WebSocket tester, network check.

### 14. Logs (`Logs`)
- Log aplikasi/event (termasuk VPN/firewall/radio), filter, refresh, hapus, export.

### Lintas Aplikasi
- Command palette (`Ctrl/Cmd+K` atau `/`) untuk navigasi cepat.
- Tema Dark/AMOLED, splash, toast, dialog native-aware.
- Export/import pengaturan, diagnostik runtime, pintasan izin/notifikasi.
- Deep-link tab dari Android (`mandala://tab/...`, `mandala://open/<tab>`).

---

## Arsitektur

```text
Mandala/
├─ src/                          # React + TypeScript UI
│  ├─ pages/                     # Halaman per menu
│  ├─ components/                # Komponen UI reusable
│  ├─ hooks/                     # State/polling/config hooks
│  ├─ lib/                       # Bridge, parser, util, storage, analitik
│  └─ data/                      # Data referensi (band/OUI/port/operator)
├─ src-tauri/                    # Backend Rust (Tauri v2)
│  ├─ src/lib.rs                 # Command native (VPN parse/validate, Wi-Fi analyze, Mandala Pair server)
│  ├─ tauri.conf.json
│  └─ capabilities/
├─ android-native/               # Kotlin/Java + res Android (thin glue)
│  ├─ java/com/mandala/net/      # MainActivity, bridge, services, receivers, widget
│  └─ res/                       # layout/xml/values/icon
├─ tools/
│  └─ patch-android-native.mts   # Patch AndroidManifest/Gradle/colors + embed/copy native sources
├─ .github/workflows/            # CI/CD
├─ public/
├─ LICENSE
└─ README.md
```

### Prinsip integrasi
- **TS/React:** UI, state, validasi ringan, persistensi lokal, fallback web.
- **Rust:** pemrosesan native-side yang aman/terstruktur (parser/validator/analyzer/server lokal).
- **Kotlin/Java:** bridge `@JavascriptInterface`, Android service/receiver/widget, intent/permission.
- **Bridge utama:** `src/lib/bridge.ts` (`window.AndroidMandala` + fallback non-Android).

---

## Teknologi

| Layer | Stack |
|---|---|
| UI | React 19, TypeScript, Vite 8 |
| Backend app | Tauri v2, Rust |
| Android native | Kotlin/Java (Android SDK), AndroidX |
| Peta | MapLibre GL (`maplibre-gl`) |
| Ikon | `lucide-react` |
| Build Android | Gradle, Android SDK/NDK, Rust Android targets |

---

## Prasyarat

### Web/Frontend
- Node.js 20+ (disarankan LTS)
- npm

### Rust/Tauri
- Rust stable + `cargo`

### Android (opsional, untuk APK/device)
- JDK 17
- Android SDK (platform + build-tools), NDK
- Rust targets Android:
  - `aarch64-linux-android`
  - `armv7-linux-androideabi`
  - `i686-linux-android`
  - `x86_64-linux-android`

---

## Menjalankan & Build

### 1) Install dependency
```bash
npm ci
```

### 2) Development web
```bash
npm run dev
```

### 3) Typecheck & build web
```bash
npm run typecheck
npm run build
```

### 4) Cek Rust backend
```bash
cd src-tauri
cargo check
```

### 5) Jalankan Tauri desktop (opsional)
```bash
npm run tauri dev
```

---

## Build Android (Tauri)

### Siapkan project Android Tauri
```bash
npm run tauri:android:init
```

### Patch sumber native Android ke project yang digenerate
```bash
npm run tauri:android:patch
```

### Build APK
```bash
npm run tauri:android:build:apk
```

Output APK umumnya ada di:
```text
src-tauri/gen/android/app/build/outputs/apk/
```

---

## Android Native & Izin

### Komponen native (ringkas)
- **MainActivity + MandalaBridge**: bridge JS ↔ Android.
- **CallScreener / RedialerService / RedialerReceiver**: call screening & auto redial.
- **MandalaVpnService**: firewall/VPN service lokal.
- **MockLocationService**: mock GPS foreground service.
- **SignalTileService**: quick settings tile.
- **WifiWidgetProvider / FirewallWidgetProvider**: widget Android.

### Izin yang digunakan (sesuai fitur)
- Lokasi (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`)
- Telepon/Call screening (`READ_PHONE_STATE`, `ANSWER_PHONE_CALLS`, `READ_CALL_LOG`, `CALL_PHONE`)
- Overlay/foreground/notifikasi (`SYSTEM_ALERT_WINDOW`, `FOREGROUND_SERVICE`, `POST_NOTIFICATIONS`)
- Jaringan/Wi-Fi/VPN (`INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_STATE`)
- Kamera/media (`CAMERA`, media/images permissions)

> Izin sensitif diminta sesuai fitur yang dipakai. Beberapa fitur hanya aktif di Android.

---

## CI/CD

Workflow: `.github/workflows/tauri-android.yml` (Tauri Android APK release)

Pipeline utama:
1. Checkout
2. Setup Node + Rust + Java + Android SDK/NDK
3. `npm ci`
4. Typecheck
5. (opsional) import signing secrets / fallback debug keystore
6. `tauri android init` + patch native Android
7. Build APK release
8. Upload artifact + publish GitHub Release (tag `latest`)

---

## Penyimpanan Data & Privasi

- Mayoritas data disimpan **lokal di perangkat** (localStorage/app storage Android).
- Tidak ada backend cloud wajib untuk fungsi utama.
- Fitur jaringan (speed test/DNS/HTTP check/Mandala Pair endpoint remote) memproses data sesuai aksi pengguna.
- Mandala Pair native server berjalan lokal; token dipakai untuk akses endpoint lokal.

---

## Batasan yang Jujur

- **Validasi device Android fisik tetap diperlukan** untuk memastikan perilaku real-device/ROM tertentu (auto-call redial, deteksi SSID/tower aktual, koneksi VPN nyata, simpan galeri, widget launcher, notifikasi/status bar ROM).
- **OpenVPN3 tunnel engine penuh** belum terintegrasi di repo ini; modul VPN saat ini fokus pada manajemen/profil/validasi/kontrol service native yang tersedia.
- **ProxyPin** di Mandala adalah toolbox/workflow (request/rules/HAR/tools), **bukan** engine MITM/CA capture/rewrite trafik aplikasi lain.
- **Mandala Pair** menyediakan server lokal mandiri (web UI + WS relay + storage/inbox/download/token/checksum/resumable/E2EE payload). Mode P2P/WebRTC penuh gaya PairDrop tetap membutuhkan server/client PairDrop kompatibel.

---

## Troubleshooting

- **CI gagal dependency Android (`429`/network Maven):** biasanya gangguan sementara registry; jalankan ulang workflow.
- **Fitur Android tidak aktif di browser:** jalankan sebagai APK Android (Tauri) dan berikan izin terkait.
- **SSID/tower kosong:** pastikan izin lokasi + layanan lokasi aktif (kebutuhan Android).
- **Mock location tidak berjalan:** aktifkan Developer Options dan pilih Mandala Net sebagai mock location app.
- **Mandala Pair tidak terhubung:** pastikan server aktif, perangkat satu jaringan, dan URL/token benar.

---

## Lisensi & Developer

- Lisensi: **MIT** (lihat [`LICENSE`](./LICENSE))
- Developer: **Ahmad Basith S.Tr.I.P**

Copyright (c) 2026 Ahmad Basith S.Tr.I.P
