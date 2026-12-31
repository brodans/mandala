#!/usr/bin/env bash
# Membangun APK dan AAB rilis dengan kunci dari Secrets, lalu memeriksa tanda tangannya.
set -euo pipefail
export ANDROID_KEYSTORE_PATH="$RUNNER_TEMP/rilis.jks"
trap 'rm -f "$ANDROID_KEYSTORE_PATH"' EXIT
echo "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$ANDROID_KEYSTORE_PATH"
./gradlew :app:assembleRelease :app:bundleRelease --no-configuration-cache --console=plain
versi=$(sed -n 's/^version-name = "\(.*\)"/\1/p' gradle/libs.versions.toml)
mkdir -p paket
cp app/build/outputs/apk/release/app-release.apk "paket/Mandala-$versi.apk"
cp app/build/outputs/bundle/release/app-release.aab "paket/Mandala-$versi.aab"
alat=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
"$alat/apksigner" verify --print-certs "paket/Mandala-$versi.apk"
"$alat/zipalign" -c -P 16 4 "paket/Mandala-$versi.apk"
jarsigner -verify "paket/Mandala-$versi.aab" | grep "jar verified"
ls -l paket
