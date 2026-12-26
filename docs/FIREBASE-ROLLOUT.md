# Tidewell Firebase rollout

The default Firestore database in tidewell-63a99 is in asia-south1 on Spark. Backups remain disabled. The revised firestore.rules passed the emulator and were published. It allows profile and order owners to read their own data, authorized admins to read the business collections, and signed-in users to fetch appConfig/backend. All client writes are denied. Web and Android Firebase registrations were matched.

[Admin](https://tidewell-63a99.vercel.app/admin) and [production project](https://vercel.com/ragavan8/tidewell-63a99) use the ragavan8 account. Deployment was staged with scripts/stage-vercel.js and includes only the public app, server modules and deployment configuration. Treat the linked .local staging directory as private. Do not upload its CLI state or .env.local files. The approved Vercel login is stored separately under the local toolchain.

## To activate protected operations later

1. Keep all Admin credentials off the phone and out of public variables. Configure FIREBASE_SERVICE_ACCOUNT as a sensitive Vercel production variable containing the approved service account JSON for tidewell-63a99. Only an authorized administrator should do this. Redeploy for changed variables to take effect. Notifications default off. Cash on delivery works independently of Razorpay test credentials. Set the separate test variables only when ready to test the gateway.
2. Once a specific Firebase Authentication user is selected and approved for administration, a trusted local server process can run node scripts/grant-admin.js UID --confirm-tidewell-admin with the same service credential in its process environment. This preserves existing custom claims. Sign out and back in. Do not use email or a Google account ID instead of the Firebase UID.
3. The linked APK uses the verified Vercel HTTPS origin directly. For unpinned builds, configure the Firestore document appConfig/backend with a single string field origin equal to https://tidewell-63a99.vercel.app without trailing slash. Never store secrets in this readable document. Use only an origin controlled by your team.
4. After activation, check an authorized test order on the phone, admin and Firestore by matching document ID. Mark it Packed and verify the phone receives the change. No live identity, order, delivery or payment was tested during setup.

## Build and tests

Use the environment paths in ANDROID.md and the original debug key. Set PUBLIC_API_ORIGIN in the current build process to the production origin above. Run npm run build:firebase, then the local Capacitor CLI copy android, then the offline Gradle assembleDebug command. Avoid android:sync without explicit PUBLIC_FIREBASE because the generic build defaults to demo mode. Keep the original APK for offline demonstration.

Node tests passed 34/34. With a dedicated empty local Firestore emulator run node --test --test-concurrency=1 tests/rules.emulator.js tests/cod.emulator.js. Both passed using simulated identities. The COD suite clears only the demo emulator database. No physical phone test or live admin access test has been performed.
