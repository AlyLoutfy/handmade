# Kenzi

A working marketplace for handmade goods and in-person workshops in Egypt. Kenzi is a working name. The local demo includes six fictional studios, twelve products and four sample events, with simulated checkout in Egyptian pounds. The hosted configuration starts empty and cannot take payments without Paymob credentials.

## Pick a design

Open [the comparison page](docs/compare.html) locally for side-by-side desktop and phone previews. The links below are interactive when the local server is running. Use the floating design picker on the homepage or in the shop. A change keeps the current category, saved items and bag. The design picker is hidden outside the local demo.

| Direction | Interactive preview | Phone screenshots | Distinguishing features |
| --- | --- | --- | --- |
| 1 · Atelier | [Home](http://127.0.0.1:5173/?design=1) · [Shop](http://127.0.0.1:5173/shop?design=1) | [Home](docs/designs/atelier-390.webp) · [Shop](docs/designs/atelier-shop-390.webp) | Swipe through three craft studios, with subtle camera movement and a warm catalog. |
| 2 · Souk | [Home](http://127.0.0.1:5173/?design=2) · [Shop](http://127.0.0.1:5173/shop?design=2) | [Home](docs/designs/souk-390.webp) · [Shop](docs/designs/souk-shop-390.webp) | Shuffle clickable prints above a moving ribbon. The shop uses bright outlines and circular filters. |
| 3 · Objects | [Home](http://127.0.0.1:5173/?design=3) · [Shop](http://127.0.0.1:5173/shop?design=3) | [Home](docs/designs/objects-390.webp) · [Shop](docs/designs/objects-shop-390.webp) | A product gallery with sliding image reveals, a thumbnail rail and a desktop category sidebar. |
| 4 · Oasis | [Home](http://127.0.0.1:5173/?design=4) · [Shop](http://127.0.0.1:5173/shop?design=4) | [Home](docs/designs/oasis-390.webp) · [Shop](docs/designs/oasis-shop-390.webp) | An arched product portrait, rotating maker stamp and forest-green shop. |
| 5 · Journal | [Home](http://127.0.0.1:5173/?design=5) · [Shop](http://127.0.0.1:5173/shop?design=5) | [Home](docs/designs/journal-390.webp) · [Shop](docs/designs/journal-shop-390.webp) | Page reveals for featured workshops and a staggered magazine-style shop. |

![All five home concepts and the Atelier shop](docs/designs/overview.webp)

## Run locally

Use Node.js 24.18 or later in the 24.x release line and npm. Leave the environment file absent. From this directory run

```sh
npm ci
npm run dev
```

Open [Kenzi](http://127.0.0.1:5173). The Express API runs on port 3001. PGlite persists data under the ignored `.data/` directory. No external database, card or paid service is needed to compare concepts. Keep demo access on loopback and use fictional details. If port 5173 is busy, use the address Vite prints. To serve the built version locally, stop the dev process and run `npm run build`, then `npm start` and open port 3001.

### Try each role

- **Shopper** — Search by maker, craft or location. Save a favorite or try the two-step gift finder. Mix products and workshop seats in one bag. Use **Fill sample details** at checkout, then place a demo order. It reduces demo availability. Save the receipt before closing the tab.
- **Maker** — Open the [seller workspace](http://127.0.0.1:5173/seller) and choose **Explore seller demo**. The first demo shop is Nile Clay Studio. Create a product or scheduled class with a photo, location, price, available units and Google Maps link. Check fulfillment, attendee lists and CSV exports. To try onboarding, [apply for a new shop](http://127.0.0.1:5173/seller?signup=1) while signed out.
- **Owner** — Open the [owner workspace](http://127.0.0.1:5173/admin) and choose **Explore admin demo**. Approve the shop and each listing separately. Review low stock, transactions and all sellers’ orders. Use separate browser profiles or sign out when switching roles.

[Seller screenshot](docs/designs/seller.png) · [Owner screenshot](docs/designs/admin.png) · [How the API and permissions work](docs/api.md)

## Stack and services

| Area | Implemented | Suggested for launch |
| --- | --- | --- |
| Storefront | React, TypeScript, Vite, Motion, local fonts, responsive CSS and reduced motion support | Keep one selected design. Add Arabic and RTL before a bilingual launch. |
| Backend | Node.js, Express, Zod validation, scrypt passwords, server sessions, role checks and Sharp photo processing | A single always-on Docker service on Render with the public domain and HTTPS. Use a separate staging service. |
| Storage | PostgreSQL schema shared by local PGlite and hosted PostgreSQL, with re-encoded WebP uploads | Managed Render Postgres per environment, scheduled backups and tested restores. Move large media to object storage such as Cloudflare R2 as the catalog grows. |
| Checkout | Guest orders, stock and seat reservations, server price checks, idempotency, Paymob Unified Checkout and signed payment callbacks | Egypt card integration first, then add approved methods after sandbox checks. Agree how to settle with makers before enabling live sales. |
| Operations | Dockerfile, health endpoint, GitHub Actions, Node tests, Playwright | Add Sentry with personal data redaction, uptime monitoring and a transactional mail provider such as Resend for verification, password recovery and order emails. |

## Launch checklist

1. **Pick a storefront and brand.** Confirm the name, domain, languages, currency and service area. Replace the fictional maker copy, images, dates and locations with approved content. The [photo prompts](docs/photography.md) describe the built-in image generation used for this preview. Demo imagery lives in [public/images](public/images).
2. **Confirm the business model.** Decide who charges the customer, commission, delivery per shop, cancellation windows, returns, dispute handling, workshop no-shows, refunds and seller payout timing. This version uses whole EGP, delivery included in list prices and one merchant charge per basket. Confirm collection and settlements with Paymob. Automated seller splits, payouts and refund initiation are outside this implementation.
3. **Prepare staging.** Connect the private GitHub repository to a Docker web service and provision a dedicated PostgreSQL database. Set server-only variables from [.env.example](.env.example) using [the configuration guide](docs/api.md#configure-a-hosted-environment). Set the correct public HTTPS origin and database URL. Keep all Paymob variables unset for initial catalog testing. Sign in once as the bootstrap owner, then remove the bootstrap credentials from the service environment. Confirm `/api/health` is healthy, `/api/catalog` shows demo false and mode disabled, and demo logins are absent.
4. **Test payments.** Follow [the Paymob guide](docs/paymob.md) to connect separate test credentials, a card integration ID and the HTTPS callback. Verify a successful charge, decline, abandonment, late payment, refund and seller reconciliation. Never paste live credentials into the frontend, GitHub or chat.
5. **Complete production operations.** Prepare customer support, maker agreements and reviewed privacy, delivery and return policies. Add email verification, password recovery, owner MFA and order notifications. Set up media retention, alerting, backups and data restore tests. Load test the catalog, orders and uploads before opening registration broadly. Guest favorites and bag are browser-local. Receipts use a tab-scoped token.
6. **Pilot with real makers.** Use a separate production database and HTTPS origin. Run through signup, moderation, purchase, fulfillment and reconciliation with a small invited group. Switch to live credentials only after approval and successful staging verification. Monitor payment exceptions daily.

## Verification

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

On a Mac with Chrome already installed, use `PW_CHANNEL=chrome npm run test:e2e` instead of installing Chromium. Browser tests use an isolated in-memory database and port 4387. The tests never submit a real payment. Run `npm run format` to format the source.
