#!/usr/bin/env bash
# Memasang versi lama, lalu memperbaruinya dari dalam aplikasi lewat rilis GitHub sungguhan.
# Pemakaian: uji-pembaruan.sh <apk-lama> <versi-baru>
set -uo pipefail
app=com.mandala.net
mkdir -p layar

versi() { adb shell dumpsys package $app | sed -n 's/^ *versionName=//p' | head -1 | tr -d '\r'; }

gagal() {
  adb exec-out screencap -p > layar/gagal.png
  adb shell cat /sdcard/ui.xml > layar/gagal.xml
  adb logcat -d -t 5000 > layar/logcat.txt
  echo "::error::$1"
  exit 1
}

# Menunggu tombol dengan salah satu tulisan, lalu mengetuknya. ketuk <detik> <pola>
ketuk() {
  local batas=$((SECONDS + $1)) kotak x1 y1 x2 y2
  while [ $SECONDS -lt $batas ]; do
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
    kotak=$(adb shell cat /sdcard/ui.xml | grep -oE "text=\"($2)\"[^>]*bounds=\"[^\"]*\"" | grep -oE '[0-9]+' | tail -4 | tr '\n' ' ')
    read -r x1 y1 x2 y2 <<< "$kotak"
    if [ -n "${y2:-}" ]; then
      adb exec-out screencap -p > "layar/$(date +%s)-${2%%|*}.png"
      adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
      return 0
    fi
    sleep 1
  done
  return 1
}

adb shell settings put global hide_error_dialogs 1
adb install -g "$1" || gagal "APK lama tidak bisa dipasang"
adb shell appops set $app REQUEST_INSTALL_PACKAGES allow
echo "Terpasang: $(versi)"
[ "$(versi)" != "$2" ] || gagal "APK lama sudah bernomor versi baru"
adb shell am start -W -n $app/.MainActivity
ketuk 40 Lewati || gagal "Tombol Lewati tidak ditemukan"
ketuk 60 Perbarui || gagal "Versi baru tidak terdeteksi"
ketuk 20 Unduh || gagal "Lembar pembaruan tidak terbuka"
ketuk 180 Pasang || gagal "Unduhan tidak selesai"
# Android meminta persetujuan pada pemasangan pertama.
ketuk 30 "Update|UPDATE|Install|INSTALL" || echo "Tanpa dialog Android"
for _ in $(seq 1 60); do
  [ "$(versi)" = "$2" ] && break
  sleep 1
done
[ "$(versi)" = "$2" ] || gagal "Versi terpasang masih $(versi)"
adb shell am start -W -n $app/.MainActivity
sleep 5
adb exec-out screencap -p > layar/sesudah.png
adb shell pidof $app || gagal "Versi baru tidak berjalan"
echo "Berhasil diperbarui ke $(versi)"
