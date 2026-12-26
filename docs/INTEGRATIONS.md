# Integration guide and test evidence

**Current build** — [Android APK, emulator results and local setup](ANDROID.md). This supersedes earlier installation and test status below.

## Choose a run mode

| Mode | Entry point | Data and outbound behavior |
|---|---|---|
| Local preview | `node scripts/serve.js --isolated` | Prints a free loopback URL. Append /admin for the staff tab. Browser storage, sample roles, simulated payment and a labeled coordinate grid. No provider credentials or calls. GPS runs only when requested. |
| Firebase emulators | `npm run emulator:web` after the prerequisites below | Separate output in .local/emulator-web. Auth and Firestore use loopback only. Checkout is blocked, map stays offline, and notification adapters are disabled. |
| Configured app | `npm run build` with approved public configuration and a separately configured API | Real Firebase SDK and HTTPS API. Razorpay requires test keys. OSM tiles load on map interaction. Provider alerts default off. No deployment is included. |

Port 4173 was left alone. The earlier server process may still use its original MIME allowlist and return a missing PNG. The UI retains SVG fallbacks. Use the isolated command above to view the new sheet without restarting that server. Different ports have separate browser storage.

## Prerequisites for a later authorized run

No dependencies were installed. See [setup and license notes](SETUP.md) and [package manifest](../package.json). With approval, install the manifest locally from [npm](https://registry.npmjs.org/), including esbuild's platform binary, and review the generated lockfile. Keep package caches under .local. The CLI, SDKs and emulator binaries are separate from the available Node and Chrome. Do not place secrets in web/, dist/, Android resources, Git or screenshots. The only public configuration allowed is the explicit web SDK allowlist and an HTTPS origin. The scripts read the process environment, not .env files automatically.

### Emulator review

1. Obtain [firebase-tools](https://www.npmjs.com/package/firebase-tools) locally and the official [Auth and Firestore emulators](https://firebase.google.com/docs/emulator-suite/install_and_configure). The current guide specifies JDK 25 or higher for Firestore. This machine has JDK 17. Review [Temurin 25](https://adoptium.net/temurin/releases/?version=25) for an isolated emulator runtime. Use the matching toolchain in that process only. No generated signing key or real service account is required for emulator tests.
2. Leave PUBLIC_FIREBASE, PUBLIC_API_ORIGIN and VERCEL unset. Run the local Firebase CLI from the project root with `firebase emulators:start --only auth,firestore --project demo-tidewell`. With a local npm install on Windows use `.\node_modules\.bin\firebase.cmd` in place of firebase. Check that Auth uses 127.0.0.1 port 9099 and Firestore port 8080. Do not expose either on a network interface.
3. Run `npm run test:rules` in another terminal with a dedicated empty emulator. It seeds synthetic documents. Tests cover owner and administrator reads, unauthorized queries, private collections and refused direct writes. Run `npm run emulator:web` for the separate UI and API on an ephemeral loopback port. Only emulator identities should be used. Auth email verification links in this mode belong to the Auth emulator. No gateway or FCM emulator is implied.
4. Verify signup and sign-in with authorized test identities, a pending dealer, and an emulator identity with the Boolean admin claim. Verify dealer approval, profile changes and service updates in separate browser profiles. The code does not provision staff or assign roles from URL parameters. Stop only the test processes you started.

### Firebase and authorization

Use an approved Spark project. Enable email/password, create the Firestore default database and review [firestore.rules](../firestore.rules) before any separately authorized release. Configure the Firebase web application and the matching Android package in.tidewell.store. The Android FCM file goes in android/app/google-services.json after Android project generation. Follow [Capacitor push setup](https://capacitorjs.com/docs/v6/apis/push-notifications). Verify Google Services Gradle integration, Android notification permission, background delivery and device token rotation on hardware.

PUBLIC_FIREBASE is one JSON string using the web app values. The following example is deliberately unusable.

```json
{"apiKey":"<web API key>","projectId":"<project ID>","appId":"<web app ID>","authDomain":"<auth domain>","messagingSenderId":"<sender ID>"}
```

For Android set PUBLIC_API_ORIGIN to the exact HTTPS backend origin without a path or trailing slash. The browser may leave it empty for a same-origin API. Set WEB_ORIGIN to the approved browser origin. Only the backend receives FIREBASE_SERVICE_ACCOUNT as JSON from a secret manager. Scope its privileges to required Auth reads, database operations and FCM. Never use emulator environment variables in the hosted API.

The API uses [Firebase ID token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens) with revocation checking. It issues no credentials. The admin custom claim must already be set by a trusted operator. Customer and dealer profile creation is create-only. The next sign-in can repair a missing buyer profile, with a neutral name if needed, without overwriting existing approval. Profile edits change only name. Dealer pricing and service access require approval in the server-read profile. Orders and service views use owner-filtered snapshots. Admin reads all three business collections. The browser demo has no equivalent security boundary.

### Payment test mode

Provide RAZORPAY_KEY beginning with rzp_test_ and the matching RAZORPAY_SECRET only to the backend. Use automatic capture and approved [Razorpay test Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/). No client-supplied amount, price, role, payment status or user ID is trusted. Each attempt creates a private checkoutAttempts record scoped to UID and request ID. A matching completed draft can be reused. Conflicting requests and in-progress attempts fail closed. HMAC, account ownership, payment ID, gateway order ID, captured state, amount in paise and INR must agree. One transaction creates orders/{gatewayOrderId} at most once and only the successful creator triggers alerts.

A tab retains a digest of checkout input and a request ID. After Checkout returns, it retains the signed receipt in session storage for Retry verification. Keep that tab open. A failed or ambiguous gateway creation can leave a reserved attempt that needs operator investigation. A lost callback, cleared tab, rejected dealer after capture, refund, or incomplete payment requires manual reconciliation. No webhook, automated cleanup, reconciliation worker or guarantee of exactly-once external delivery is provided. Do not enable real-money keys. Review Android WebView redirects and cancellation before relying on it.

### Notifications

ENABLE_NOTIFICATIONS must be exactly yes for the server to dispatch order, service or status alerts. Keep it set to no during development. Firebase's separate Verify email button can send an Auth verification link in a configured real project, independent of this switch. Do not invoke it for an actual recipient during mock testing.

- FCM opt-in is Profile → Enable Android alerts. Each device token is mapped to one current UID via private pushOwners and devices records. New opt-in supersedes the earlier installation for the same UID. Generic push content avoids exposing order details on a lock screen. Invalid registrations are removed. Existing installations from the old schema should re-enable alerts. Verify logout, offline revocation and reinstall on real hardware.
- For [EmailJS](https://www.emailjs.com/docs/rest-api/send/) enable server access, configure EMAILJS_SERVICE, EMAILJS_TEMPLATE, EMAILJS_PUBLIC and EMAILJS_PRIVATE privately, set the template recipient to {{to_email}} and body to {{message}}. Profile opt-in requires a Firebase-verified email.
- For [TextBee](https://textbee.dev/docs/) use an approved relay device and its TEXTBEE_DEVICE and TEXTBEE_KEY. SMS requires opt-in and a Firebase Auth linked phone number. Phone linking is outside this app. An address phone number never becomes a notification recipient by itself. Device, carrier or verification costs can apply.
- The provider adapters report accepted, skipped or failed internally. Acceptance is not proof of delivery. No durable retry queue exists. Use mock tests until outbound delivery is expressly authorized.

### Product images and location

[Image provenance](IMAGES.md) explains the bundled PNG. No Cloudinary account, ImgBB upload or Firebase Storage bucket is needed for the catalog. The assignment identifies these hosts as suggestions. The separate campaign worker has its own cloud hosting settings.

The configured map uses standard [OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/) with visible attribution to [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The grid starts near Saidapet or a chosen pin. Pan, zoom, tap to select, clear, or use GPS. Geolocation needs a secure context and user permission. The form still requires a separate structured address. Tile requests disclose the viewed area to the tile provider. Check native app identification, Referer, caching and provider limits before real use. No bulk download, reverse geocoding or delivery-zone validation is included.

## Verification from this workspace

- Node 26.13.1 ran `node --test tests/*.test.js` with **31 passed, 0 failed, 0 skipped**. JavaScript syntax checks and root JSON parsing passed. Tests include mocked roles and Firestore transactions, gateway errors, mismatched captures, callback replay, failed verification recovery, opt-in and destination checks, native permission denial, stale FCM registration, device ownership, provider failures, GPS mocks, coordinate limits and all 55 image mappings.
- Installed Chrome ran `node tests/browser.js` on a fresh loopback listener, final port 55197, exit 0. The product PNG loaded and the mobile screenshot was inspected. Tests exercised the offline coordinate grid and order pin, customer and dealer histories, bulk pricing, admin sync, service dates, revocation and legacy data preservation. Each role completed 10 valid address cases and rejected 13 invalid submissions.
- Unrun checks include the Ionic bundle, Android package, device GPS and FCM, Firebase emulators and live Firebase, rules execution, real hosted tiles, Razorpay Checkout UI, provider delivery and deployment. Mock transactions cannot prove Firestore race behavior. No credentials, messages, payment operations, external uploads or deployments were made.


