# Mandala Net (Tauri + React + TS)

Rebuild aplikasi **Mandala Net** (sebelumnya Kotlin/Android) menggunakan **Tauri v2 + React + TypeScript**.

## Fitur (semua menu)
- **Sinyal**: monitor sinyal seluler & Wi-Fi real-time (dBm, kualitas, histori, detail SIM/Wi-Fi).
- **Force**: buka Radio Info / Phone Info untuk lock jaringan (LTE only / NR only) dengan fallback intent multi-vendor.
- **Call**: call screening manager (blokir semua / nomor unknown/private) + log panggilan diblokir.
- **Redial**: auto redialer (delay, durasi ring, maks retry, foreground service, overlay).
- **Speed**: speed test ping/jitter/packet loss/download/upload dengan gauge real-time.
- **Firewall**: firewall lokal berbasis VPN (blokir per aplikasi untuk Wi-Fi/Seluler) + Global Kill Switch.
- **Device**: informasi perangkat/sistem/baterai/jaringan/sensor/thermal.
- **Tema**: Dark / AMOLED toggle.
- **Splash** animasi + detail dialog.

## Struktur
- `src/` UI React + TS (Vite)
- `src-tauri/` Tauri v2 (Rust) config
- `android-native/` sumber Kotlin native (service, monitor, bridge) yang di-inject ke project Android hasil `tauri android init`
- `tools/patch-android-native.mts` patcher Android (manifest, MainActivity bridge, resources)

## Jalankan (web/dev)
```bash
npm install
npm run dev
```

## Build web
```bash
npm run build
```

## Android (Tauri)
```bash
npm install
npm run tauri android init
npm run tauri:android:build
# atau dev:
npm run tauri:android:dev
```

> Catatan: fitur native Android (VPN firewall, call screening, telephony detail, redialer) aktif pada build Android. Di web/desktop, UI tetap berfungsi dengan fallback yang aman.
