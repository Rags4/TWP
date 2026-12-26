# Tidewell · Water Purifier App

**Current build** — [Android APK, emulator results and local setup](docs/ANDROID.md). This supersedes earlier installation and test status below.

The [assignment](Califnco_Software_Developer_Round_1.md) specifies **“1. Mobile App (Mandatory — Android)”** and says

> Build an E-Commerce Water Purifier App using any cross-platform framework and Firebase (₹0 cost).

The source targets [Ionic Framework 8](https://ionicframework.com/docs) with standalone JavaScript web components, [Capacitor 6](https://capacitorjs.com/docs/v6) for the native Android package, and Firebase Authentication, Firestore and FCM. The brief leaves framework choice open. Ionic supplies the app shell, scrolling content and progress indicator. Capacitor packages the shared UI and connects native push notifications. Version 6 was chosen to target the existing JDK 17 and API 34 for a local assessment build. This older line needs a compatibility and maintenance review before production use.

**Status** — Signed Android debug APK built. Firestore emulator rules passed. Live integrations remain unverified. The offline preview runs the shared screens without loading Ionic, Capacitor or Firebase. It cannot establish Android or Firebase compliance by itself.

## Integration update

See [integration setup and verification](docs/INTEGRATIONS.md) for Firebase Auth, Firestore, FCM, test-mode payments, notification opt-ins, GPS, maps and emulator instructions. The catalog includes [six original AI-generated views](docs/IMAGES.md) shared across 55 SKUs. The current local suite passed 31 tests and the isolated Chrome regression. Real providers remain unverified.

## Try it locally

If port 4173 is already in use, run `node scripts/serve.js --isolated` and use the printed URL and its /admin path. This avoids interfering with an existing server and enables the new PNG handler.

From this folder with the existing Node 26 installation, run the following in PowerShell.

```powershell
node scripts/serve.js
```

Open [the storefront](http://127.0.0.1:4173/) and [administration](http://127.0.0.1:4173/admin) in separate tabs of the same browser profile. Use a third tab for Dealer. Choose Continue in each. Use sample data only. Local role selection has no authentication and checkout simulates success. Browser storage events synchronize these tabs. Other browsers and devices cannot see those changes. Stop with Ctrl+C.

1. As customer, open Cove, tap the illustration to zoom, add it and open Cart. Enter a fictional Indian mobile number and separate street, city, country and postal code. Simulate payment.
2. Match the order ID in Admin and mark it packed. Look for Packed in the customer tab. Request a service visit and schedule it in Admin.
3. Approve the pending dealer in Dealers. The dealer tab opens the wholesale store. Change Cove quantity to 20 and check ₹1,80,880. Submit and check both histories. Rejection removes wholesale access.
4. Profile edits, theme and carts persist in this browser. A fresh browser profile starts a separate demo. The app uses session storage for the current demo role and local storage for records. Concurrent writes can overwrite each other.

[Mobile screenshot](docs/mobile.png) · [Admin screenshot](docs/admin.png) · [Build and configuration](docs/SETUP.md) · [Coverage, limitations and verification](docs/REPORT.md)

## Local checks with existing software

```powershell
node --test tests/*.test.js
node tests/browser.js
node scripts/daily.js
```

The browser test can run alongside the demo. It starts an isolated loopback server on an OS-assigned free port, uses installed headless Chrome through a private debugging pipe, and stores isolated browser profiles and screenshots under ignored .local/. Set the CHROME process variable to override the Windows Chrome path. Exclude .local from all handoffs. The daily command prints the selected SKU and prompts only.

## Structure

- web/core.js owns catalog, prices, quantities, contact validation, service dates and status transitions. web/art.js selects the image and draws the fallback.
- web/app.js renders all three roles. web/store.js isolates local persistence and checkout. web/native.js registers Ionic elements and implements Firebase subscriptions, role checks and native alerts.
- api/store.js authenticates Firebase tokens and server/alerts.js adapts notifications. server/handler.js performs privileged actions and payment checks. firestore.rules limits client reads and denies direct writes.
- scripts/build.js stages only browser files in dist. capacitor.config.json points the Android package there. vercel.json maps /admin to the shared entry point.
- scripts/campaign.js and scripts/daily.js implement the campaign and scheduler. tests/ contains the local and emulator suites.




[Daily Instagram automation and n8n setup](docs/INSTAGRAM.md)
