# Future build and integration setup

**Current build** — [Android APK, emulator results and local setup](ANDROID.md). This supersedes earlier installation and test status below.

These are instructions for a later authorized build. No software download, installation, license acceptance, account creation, outbound posting, or deployment was performed. No lockfile exists because dependencies have not been resolved. Use a private project-local cache and keep all credentials outside distributable files.

See [current integration procedures](INTEGRATIONS.md) for public configuration, Auth and Firestore emulator commands, provider opt-ins and test evidence. Server alerts are disabled by default. Leave ENABLE_NOTIFICATIONS=no for local tests.

## Remaining software and licenses

| Component | Source and purpose |
|---|---|
| npm dependencies in [package.json](../package.json) | [npm registry](https://registry.npmjs.org/) for Ionic Core 8, Capacitor Core, Android, CLI and Push Notifications 6, Firebase web 11, Admin 13, esbuild 0.25 and platform binary, rules-unit-testing 4 and transitives. Node, npm and Java 17 are already present. |
| Android command-line tools, SDK Platform 34, Build Tools 34.0.0, Platform Tools including adb | [Google Android downloads](https://developer.android.com/studio#command-tools) and [SDK Manager](https://developer.android.com/tools/sdkmanager). [Capacitor 6 Android targets](https://capacitorjs.com/docs/v6/updating/6-0). Use a physical device with Google Play services or optionally an Android Emulator and matching Google APIs image from SDK Manager. Android Studio is optional for the CLI path. |
| Gradle wrapper distribution and Android build libraries | Generated wrapper selects the distribution from [Gradle](https://services.gradle.org/distributions/). Android Gradle plugin, Google Services and Firebase artifacts and transitives come from [Google Maven](https://maven.google.com/) and [Maven Central](https://repo.maven.apache.org/maven2/). Review the generated wrapper and dependencies before running. |
| Firestore emulator for rules tests | [Firebase CLI](https://www.npmjs.com/package/firebase-tools) with the [Google emulator downloads](https://firebase.google.com/docs/emulator-suite/install_and_configure). The current guide requires JDK 25 or newer for Firestore. Review [Temurin JDK 25](https://adoptium.net/temurin/releases/?version=25) separately. |
| Runtime services | Razorpay Checkout loads from [Razorpay](https://checkout.razorpay.com/v1/checkout.js) only during configured checkout. Map tiles use OpenStreetMap. Other integrations use HTTP or the Firebase packages above. No Docker, n8n, React, Vite, Playwright or additional SDK is needed for the local checks. |

**Explicit acceptance** — Google requires agreement to the [Android SDK License Agreement](https://developer.android.com/studio/terms) before use. The authorized user should review the download terms and each outstanding package license presented by `sdkmanager --licenses` for the selected SDK root, including any separate emulator image terms. No automatic acceptance is scripted. npm, Gradle and Maven artifacts carry their own licenses and notice obligations. The exact transitive set is unresolved. Service terms, permissions, free quotas and any data handling consents require separate review. A software download approval would not authorize publishing or account actions.

## Later build sequence

1. Use the project root as working directory. Keep the SDK under .local/android-sdk and cache folders under .local. For a future build, point process-only ANDROID_HOME, ANDROID_USER_HOME, GRADLE_USER_HOME and npm_config_cache there. Avoid global installs. Review dependency versions first. An authorized npm install will resolve the manifest and generate package-lock.json. Inspect it before relying on reproducible installs.
2. Set public build variables through the invoking process. [.env.example](../.env.example) lists names only. Scripts do not implicitly load it. PUBLIC_FIREBASE must be the Firebase web app JSON object encoded as one string, including apiKey, projectId, authDomain, appId and messagingSenderId. PUBLIC_API_ORIGIN must be an HTTPS API origin without trailing slash for Android. Empty origin means same-origin web API. With PUBLIC_FIREBASE absent the local build uses simulated accounts. The Vercel build rejects missing Firebase config.
3. Run `npm run build` to stage dist, then `npm run android:init` once to generate android/ and add location and notification permissions. Inspect the generated Android project. For push, supply the matching authorized google-services.json in android/app for package in.tidewell.store. Check that the generated Gradle configuration applies Google Services. Run `npm run android:sync` after configuration or source changes.
4. From android/ run `.\gradlew.bat assembleDebug` only after dependencies, SDK licenses and debug signing are authorized. Android tooling may generate a debug signing key on first build. No signing key was created here. Expected output is android/app/build/outputs/apk/debug/app-debug.apk. Validate on an authorized test device. No release signing or store submission is included.
5. For rules tests, start a loopback Firestore emulator using project demo-tidewell and port 8080, then run `npm run test:rules`. This suite cannot run against a production database. Test accounts are emulator contexts. Verify owner queries, denied cross-user reads, admin visibility, private drafts and blocked client writes.

## Firebase and admin

Use a dedicated Spark project with email/password auth, Firestore and FCM. Apply [the rules](../firestore.rules) only after review and authorization. The server needs FIREBASE_SERVICE_ACCOUNT as JSON for the same project, and WEB_ORIGIN set to the exact admin HTTPS origin. Never put the service account in PUBLIC_FIREBASE. Native requests use the Capacitor Android origin https://localhost. The web UI and api/store.js are designed for the same Vercel project. Set public build and private function variables separately. No Vercel CLI is required for the source layout.

Customer and dealer signup create a profile through the trusted API. Dealer approval is an admin operation. An existing authorized Firebase Auth account must have the Boolean custom claim admin=true assigned by a trusted administrator. Refresh the ID token by signing in again. No client-side privilege assignment is available. Use separate browser profiles for simultaneous Firebase users because Firebase Auth persists across tabs.

Firestore collections include profiles/{uid}, orders/{gatewayOrderId}, services/{autoId}, devices/{uid}, private pushOwners and checkoutAttempts, and drafts/{gatewayOrderId}. All writes pass through the Admin SDK. The API verifies the ID token, recalculates prices and checks role and transitions. The admin view subscribes to whole collections for this small demo. Add pagination, monitoring and quota controls before scaling.

## Checkout, map and alerts

- Set test-only RAZORPAY_KEY and RAZORPAY_SECRET server-side. Configure automatic capture. Test Checkout cancellation, success, stale approval, duplicate callbacks and interrupted connections. Confirm Android WebView behavior. The backend verifies HMAC, payment ownership, captured status, currency and amount. Retry verification is available for a returned receipt in the current session. No payment webhook, orphan draft cleanup, refund path or recovery after a lost callback is included.
- The structured address is required. Browser demo and emulator use a labeled offline grid. GPS is optional. In configured mode the pin picker shows nine tiles centered on the current pin or Saidapet, Chennai. Tap to place the pin. Reopen to recenter. Pan, zoom and clear are supported. No geocoding. Check [tile usage requirements](https://operations.osmfoundation.org/policies/tiles/), app identification, caching, attribution and device permissions before network use.
- Enable push in Profile on Android. One token per UID is stored. Token refresh, sign-out and shared-device lifecycle need device testing. For email, use a verified account and configure EmailJS service, template with to_email and message, public and private keys and server-side access. TextBee requires a configured relay device, API key, and a Firebase Auth account with a linked phone number. Phone linking is not implemented. The delivery number is never used as an unverified SMS destination. SMS carrier fees may apply. Alerts are best effort with no retry queue.

## Daily campaign

See [Instagram automation](INSTAGRAM.md) for setup, tests and recovery.
