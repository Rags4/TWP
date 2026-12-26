# Android debug build · Tidewell 1.0

[APK](../deliverables/Tidewell-1.0-debug.apk) · [SHA-256](../deliverables/SHA256SUMS.txt)

This build uses local sample roles, local browser storage and simulated payments. No production credentials or live Firebase configuration are included. The APK is debug signed and has not been installed on an Android device. API 22 minimum, API 34 target. Use a current Android System WebView. There is no separate browser-to-phone sync in local demo mode.

Installed tools reside in D:\Development\android-studio. The project node_modules is a directory junction to npm-downloads\node_modules there. Do not run npm ci against the junction. The toolchain manifest and lockfile are separate from the project. Node dependencies were installed offline without lifecycle scripts. The first Gradle run fetched approved build dependencies into gradle-cache. Keep android-user\debug.keystore private. Only the APK and checksum are in deliverables.

## Checks performed

- Firestore emulator 1.23.0 with Temurin 25 ran tests/rules.emulator.js against demo-tidewell. One suite passed including expected access denials. This uses mocked identities, not a separate Firebase Auth emulator test.
- Node passed 31/31. The packaged Chrome suite passed via node tests/browser.js --bundle after fixing an Ionic config module collision. This checks browser rendering and workflows, not native plugin behavior.
- Gradle 8.2.1 on JDK 17 assembled the debug APK. apksigner verified v1 and v2 signatures. It warned about META-INF metadata outside v1 coverage. All 16 packaged public files matched the tested bundle byte for byte. The Stencil dynamic import warning during bundling did not prevent the directly registered Ionic elements loading.
- Live Firebase, FCM, gateway, messages, GPS hardware and actual Android launch remain unverified.

## Reproduce locally

From the project root, in a fresh PowerShell process with the installed JDK 17 and no live public config, use the following process-local paths. Keep the existing keystore for app updates.

```powershell
$t='D:\Development\android-studio'
$env:ANDROID_HOME="$t\sdk"
$env:ANDROID_USER_HOME="$t\android-user"
$env:GRADLE_USER_HOME="$t\gradle-cache"
$env:npm_config_offline='true'
$env:npm_config_cache="$t\npm-downloads\cache"
$env:CI='true'
if (!(Test-Path "$env:ANDROID_USER_HOME\debug.keystore")) { throw 'Missing existing debug keystore' }
npm.cmd run android:sync
if ($LASTEXITCODE) { throw 'Sync failed' }
& "$t\gradle-8.2.1\bin\gradle.bat" -p android --offline --no-daemon --max-workers=3 "-Pandroid.builder.sdkDownload=false" "-Duser.home=$t\android-user" :app:assembleDebug
```

For the rules tests, start the following in a separate terminal with port 8080 free. Wait until ready, run node --test tests/rules.emulator.js in another terminal, then stop the emulator with Ctrl+C.

```powershell
$t='D:\Development\android-studio'
& "$t\jdk-25\bin\java.exe" -jar "$t\cloud-firestore-emulator-v1.23.0.jar" --host 127.0.0.1 --port 8080 --project_id demo-tidewell --rules firestore.rules
```
