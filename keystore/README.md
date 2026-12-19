# Mandala Net Release Keystore

File:
- `mandala-release.jks` — release keystore (Android/JKS)

Credentials (local/workflow fallback):
- storePassword: `mandala123456`
- keyAlias: `mandala`
- keyPassword: `mandala123456`

## GitHub Actions (recommended)
Set repository secrets:
- `ANDROID_KEYSTORE_BASE64` = isi file `mandala-release.jks.base64.txt`
- `ANDROID_KEYSTORE_PASSWORD` = `mandala123456`
- `ANDROID_KEY_ALIAS` = `mandala`
- `ANDROID_KEY_PASSWORD` = `mandala123456`

Workflow: `.github/workflows/tauri-android.yml` will use secrets first, then fallback to this repo keystore.

## Generate base64 (if needed)
```bash
base64 -w 0 keystore/mandala-release.jks > keystore/mandala-release.jks.base64.txt
```

## Notes
- Keep keystore credentials private if you publish this repo publicly.
- Consistent signing helps updates/install trust; Play Protect warnings depend on many factors (not only the signing key).
