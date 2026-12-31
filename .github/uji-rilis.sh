#!/usr/bin/env bash
# Memasang APK rilis lalu membuka semua layarnya. Pemakaian: uji-rilis.sh <berkas.apk>
set -uo pipefail
app=com.mandala.net
mkdir -p layar
adb shell settings put global hide_error_dialogs 1
adb install -g "$1" || { echo "::error::APK tidak bisa dipasang"; exit 1; }
adb logcat -b all -c
adb shell am start -W -n $app/.MainActivity
sleep 6
adb exec-out screencap -p > layar/buka.png
# Lewati layar sambutan supaya layar lain benar-benar terbuka.
adb shell uiautomator dump /sdcard/ui.xml > /dev/null
kotak=$(adb shell cat /sdcard/ui.xml | grep -o 'text="Lewati"[^>]*bounds="[^"]*"' | grep -o '[0-9]\+' | tail -4 | tr '\n' ' ')
read -r x1 y1 x2 y2 <<< "$kotak"
[ -n "${y2:-}" ] || { echo "::error::Tombol Lewati tidak ditemukan"; exit 1; }
adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
sleep 3
adb exec-out screencap -p > layar/HOME.png
# Rekam pembuka dengan animasi menyala; emulator CI biasanya mematikannya.
for a in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $a 1; done
adb shell am force-stop $app
adb shell screenrecord --time-limit 12 /sdcard/pembuka.mp4 &
rekam=$!
sleep 2
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $app/.MainActivity
wait $rekam
adb pull /sdcard/pembuka.mp4 layar/pembuka.mp4 > /dev/null
for l in PHONE VPN LOCATION MORE REDIAL GUARD SPEED SIGNAL WIFI FIREWALL FORCE DEVICE LOGS SETTINGS; do
  adb shell am start -W -n $app/.MainActivity --es layar $l > /dev/null
  sleep 4
  adb exec-out screencap -p > "layar/$l.png"
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
  if adb shell cat /sdcard/ui.xml | grep -q 'text="Lewati"'; then echo "::error::Layar $l tidak terbuka"; exit 1; fi
done
adb logcat -d -b crash > layar/crash.txt
adb logcat -d -t 5000 > layar/logcat.txt
if grep -q "$app" layar/crash.txt; then cat layar/crash.txt; echo "::error::Aplikasi berhenti sendiri"; exit 1; fi
adb shell pidof $app || { echo "::error::Aplikasi tidak berjalan"; exit 1; }
