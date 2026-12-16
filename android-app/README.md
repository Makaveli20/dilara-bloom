# Bloom for Android (APK)

The Android app is the v2 web app from `../beta`, wrapped with [Capacitor](https://capacitorjs.com) 9,
plus a few things only an installed app can do:

- **Reminders while the app is closed.** The app hands the coming week's reminders (tasks, routines,
  classes, exams, the focus timer) to Android's alarm service and refreshes them after every change.
- **Home screen widget** (`android/app/src/main/java/com/makaveli20/bloom/BloomWidget.java`):
  today's date and streak, the class going on now or next, the nearest exam, and today's tasks.
  It redraws itself at each class start/end and after midnight, without opening the app.
- **In-app updates.** Each published build is a GitHub release; the app checks the latest release and offers it.
- Android share sheet for the weekly summary image and the data file, clipboard, status bar colours.

## How it fits together

| Part | Where |
| --- | --- |
| Web app (same code as `/beta/`) | `../beta/src` → `npm run www` copies it into `www/` |
| Native bridge used by the web app | `native-src/native.js` → bundled into `www/native.js` (sets `window.BloomNative`) |
| In the web app, app-only code | search `IS_NATIVE` / `NATIVE` in `../beta/src` |
| Bloom plugin (widget, settings shortcuts, widget taps) | `android/app/src/main/java/com/makaveli20/bloom/BloomPlugin.java` |
| Icons, splash, widget layout, notification sounds | `android/app/src/main/res` |
| Build and release | `../.github/workflows/android-apk.yml` |

## Building

GitHub Actions builds it on every push that touches `beta/`, `content.js` or `android-app/`, only to check that it builds:
changes are previewed in the web beta first. Running the workflow by hand (Actions → Android APK → Run workflow)
also publishes the signed APK as a release, and the installed app then offers it as an update:
`https://github.com/Makaveli20/dilara-bloom/releases/latest/download/Bloom.apk`.
The version is `2.0.<run number>`; the run number is also the Android version code, so every build installs over the last one.

Locally (needs Node 24, JDK 21 and the Android SDK):

```sh
npm ci
npm run sync                          # builds www/ and copies it into the Android project
cd android && ./gradlew assembleRelease
```

## Signing

The release key lives in the repo only encrypted: `keystore/bloom-release.p12.enc` (AES-256, openssl with PBKDF2).
Its password is the `BLOOM_KEY_PASSWORD` repository secret, which the owner picks and types only into GitHub.
The first signed build creates the key and commits the encrypted file; later builds decrypt it on the build machine.
Keep a copy of that password: Android only installs an update that is signed with the same key.
