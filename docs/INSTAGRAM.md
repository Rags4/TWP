# Daily Instagram campaign

The mandatory assignment asks for one product per day with an AI image, caption and hashtags. The worker uses the same 55 retail products as the app. It sends no customer, dealer, order or Firebase information. No APK changes are needed.

## Offline verification

From D:\Project\Califnco_WP run

    node scripts/daily.js
    node --test tests/campaign.test.js

Preview shows the selected product and prompts only. Tests use fake provider responses and a simulated clock. They cannot demonstrate a real AI image or published post.

## Configure locally

Copy docs/instagram.env.example to .local/instagram.env. Keep this file private and outside all submissions. Do not reuse Firebase secrets. Use the provider dashboards to supply the following values.

- [Gemini](https://aistudio.google.com/) — GEMINI_KEY and GEMINI_MODEL, a text generation model ID without the models/ prefix.
- [Hugging Face](https://huggingface.co/models?pipeline_tag=text-to-image) — HF_TOKEN with inference permission and HF_MODEL in owner/model form. Confirm the hf-inference provider actually serves it at 1024 square and its license permits promotional use.
- [Cloudinary](https://console.cloudinary.com/) — CLOUDINARY_CLOUD, CLOUDINARY_KEY and CLOUDINARY_SECRET for signed uploads. Images are public. Confirm JPEG transformations are allowed.
- [Meta](https://developers.facebook.com/apps/) — use Instagram API with Facebook Login, a linked Page and professional Instagram account. Set GRAPH_VERSION to a supported vN.0 version, IG_USER_ID to the numeric Instagram account ID and IG_TOKEN to a publishing token authorized for that account. Check instagram_basic, instagram_content_publish and applicable Page permissions. Track token expiry and renew before it expires.

With ALLOW_PUBLISH=no run

    node --env-file=.local/instagram.env scripts/daily.js --check

This checks presence and ID formats only. Verify terms, available free allocations and billing limits first. Free daily inference is unverified. Retries can consume additional quota. The generated artwork is illustrative and the basic caption filters cannot guarantee accuracy. Review provider quality before enabling unattended use.

## Choose one scheduler after authorization

The installed Node runtime avoids an additional scheduler installation. Keep the host awake with a persistent project folder. Only after approval to make public posts, set ALLOW_PUBLISH=yes and run

    node --env-file=.local/instagram.env scripts/daily.js --publish --watch

The worker checks every minute and can catch up after 09:00 India time on the same day. Restart after reboot. It skips missed dates.

For the requested n8n recording, import deliverables/instagram.n8n.json into a trusted Windows self-hosted n8n instance with Node on PATH and Execute Command already available. This template assumes cmd.exe and the project path above. It is inactive and preview-only. Do not relax security settings to enable command execution. If unavailable use the Node worker. Test preview first. After publication approval and enabling the file switch, replace the command with

    cd /d D:\Project\Califnco_WP && node --env-file=.local/instagram.env scripts/daily.js --publish

Activate the workflow only when ready. It triggers at 09:00 Asia/Kolkata. Never use --watch in n8n. For submission show the active schedule, a successful scheduled execution with published ID and the matching Instagram post including image, caption and hashtags. Hide all secrets. A preview is insufficient.

## Recovery

.local/daily/YYYY-MM-DD.json records the SKU, stages, UTC timestamps, caption, public asset URL, container and final media ID as available. Keep this directory persistent on one host. Concurrent attempts share an exclusive date file. Before final publication the worker retries network failures, 429 and 5xx up to twice, with 120-second request limits. A failed or interrupted job reserves that day. Check the recorded stage and provider history. Never automatically replay a publishing or verify-with-instagram result. Resolve the provider issue and allow the next day to run. No guarantees across separate hosts or deleted journals.

## Vercel production alternative

Use only one scheduler. Stop local and n8n jobs before enabling cloud publishing because their date locks are separate. The GET /api/instagram function runs on the production schedule 0 4 * * * (04:00 UTC, 09:30 IST nominal, timing can vary). Allow 300 seconds with Fluid compute. A request budget of 265 seconds leaves time for bookkeeping. Slow providers may exhaust it before publication.

In Vercel Production only, supply a strong random CRON_SECRET (at least 16 characters), the provider variables from instagram.env.example and the existing FIREBASE_SERVICE_ACCOUNT. Never put these in public client settings. Without CRON_SECRET requests get 401. With the secret and ALLOW_PUBLISH unset the authenticated job returns disabled. Enable ALLOW_PUBLISH=yes only with explicit public posting approval and redeploy. For a direct Git build also supply PUBLIC_FIREBASE as the public Web SDK JSON. The isolated CLI build already bundles this public config.

The private Firestore document instagramRuns/YYYY-MM-DD records the India date, product, latest stage and available results. Atomic creation prevents duplicate triggers. Check Vercel logs and this document for failures. Inspect Instagram before any intervention on a reserved day, especially publishing or verify-with-instagram. Hard timeouts may leave the last stage unchanged. No automatic replay or backfill.
