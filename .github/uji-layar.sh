#!/usr/bin/env bash
# Memasang Mandala di emulator, menjadikannya aplikasi Telepon, lalu menjalankan satu kelas uji.
# Pemakaian: uji-layar.sh <WalkTest|CallTest|RealTest> [LIGHT|DARK]
set -uo pipefail
app=com.mandala.net
kelas="$1"
tema="${2:-LIGHT}"
mkdir -p layar
adb shell settings put global hide_error_dialogs 1
adb install -g app/build/outputs/apk/debug/app-debug.apk
adb install app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
if [ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" -ge 29 ]; then
  adb shell cmd role add-role-holder android.app.role.DIALER $app
else
  adb shell telecom set-default-dialer $app
fi
for izin in SYSTEM_ALERT_WINDOW ACTIVATE_VPN USE_FULL_SCREEN_INTENT; do adb shell appops set $app $izin allow; done
adb shell appops set $app android:mock_location allow
adb shell settings put secure location_mode 3
adb logcat -c
timeout 720 adb shell am instrument -r -w -e class "$app.$kelas" -e tema "$tema" -e konsol "$(cat ~/.emulator_console_auth_token)" \
  "$app.test/androidx.test.runner.AndroidJUnitRunner" | tee layar/hasil.txt
adb pull "/sdcard/Android/data/$app/files/layar" layar/gambar || true
adb logcat -d -b crash > layar/crash.txt
adb logcat -d -t 8000 > layar/logcat.txt
cat layar/gambar/catatan.txt 2>/dev/null || true
grep -E "^OK \\(|test=|stack=|shortMsg|INSTRUMENTATION_STATUS_CODE: -[12]" layar/hasil.txt
grep -q "OK (" layar/hasil.txt || { echo "::error::$kelas gagal"; exit 1; }
