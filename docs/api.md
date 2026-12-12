# Marketplace API and operations

The Node 24 API serves the storefront and both dashboards from one origin. Express handles requests, Zod validates payloads and PostgreSQL transactions protect orders and inventory. See [the shared TypeScript types](../shared/types.ts) for response shapes.

## Run locally

1. Run `npm ci` and `npm run dev` from the project root. Open Vite’s local URL. Its `/api` proxy reaches the API at `127.0.0.1:3001`. Leave `.env` absent for the demo.
2. Choose a demo login from the seller or admin page. The first maker is `maker@demo.test` and the owner is `owner@demo.test`. The local password is `handmade-demo`. The remaining seeded sellers use `maker2@demo.test`, `maker3@demo.test` and so on.
3. Try a combined workshop and product checkout with fictional details. Demo orders immediately become paid and consume inventory. No payment provider is contacted. Sign in as the seller to mark an item shipped or a workshop completed. The admin can see the entire purchase.
4. Submit a new shop application. Add an item with a clear photo, sign out, then open the owner dashboard. Approve the shop, inspect the current photo at full size, check the sign-off box and approve the listing. Revisit the shop to see it publicly.

The local Postgres engine is PGlite. It keeps demo data under `.data/marketplace` between restarts. Run one API process per local database. For a fresh demo, stop the server and set `DATA_DIR` to a new empty directory before restarting. Sample shops and future workshops are created once per database. Demo mode is local only. Keep it private and use fictitious customer details.

Run `npm test` for in-memory API and adapter tests. The HTTP tests bind a temporary loopback port. They exercise shop ownership, approval, uploads, inventory rollback, duplicate submissions, signed callback handling with a stubbed adapter, and late payment review. Run `npm run build` then `npm start` to serve the compiled single-page app directly.

## Configure a hosted environment

Use an always-on Node service with a separate managed PostgreSQL database for each environment. Build with `npm ci && npm run build`, run `npm start`, and use `/api/health` as the database readiness check. The Node process starts the reservation cleanup timer. Run behind an HTTPS reverse proxy with paths forwarded unchanged. Avoid exposing the database, source directory or local demo to the public.

| Server variable | Purpose |
| --- | --- |
| `NODE_ENV` | Set to `production` on a hosted service. This prevents local fallback. |
| `DATABASE_URL` | Managed PostgreSQL connection string. Use the provider’s TLS configuration with certificate verification and a role limited to this app’s database. The role needs permission to create tables and indexes at startup. |
| `APP_URL` | Full public HTTPS origin without a path. It must match the browser origin and is used for payment links and same-origin checks. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Set for the first boot of an empty hosted database. Use a unique random password of 14–128 characters. Keep credentials in a password manager and remove the bootstrap variables after successful sign-in. Changing these variables later does not reset an existing password. |
| `PORT` | Listening port, default 3001. The host typically provides it. |
| `TRUST_PROXY_HOPS` | Number of trusted reverse proxies, default 0. Use 1 only if exactly one trusted proxy is in front of the app and it sets the forwarding headers. |
| `PAYMOB_*` | See [the payment guide](paymob.md). Keep all four unset to launch a staging catalog with checkout disabled. Partial configuration prevents startup. |

The server automatically creates tables on startup. Hosted databases begin with a single admin and an empty catalog. They never load the demo accounts or sample shops. Sign in through the seller application flow to create real stores. Only an owner can approve publication. A database URL enables hosted mode even when `NODE_ENV` is unset. Production and any Paymob mode require a database URL and public HTTPS origin.

## HTTP contract

Endpoints below use the `/api` prefix. Send `Content-Type: application/json` for writes except photo uploads and studio previews, which accept raw image bytes. Errors are JSON with an `error` message. Successful dashboard mutations generally return `{"ok":true}`. Refresh the dashboard after a change.

Include the current numeric `revision` on every shop or listing PUT and PATCH. Stock changes, edits and moderation increment this value. A stale write returns HTTP 409 so a maker cannot accidentally overwrite a recent sale and a reviewer cannot approve unseen edits.

| Route | Access and behavior |
| --- | --- |
| `GET /health` | Returns success if PostgreSQL responds. |
| `GET /catalog` | Public stores, products and future workshops. Includes `demo` and checkout `mode`. |
| `POST /signup` | Send name, email, password (10–128 characters), storeName, description and city. Creates a seller and pending shop, then signs in. |
| `POST /login`, `POST /logout` | Send email and password to sign in, or an empty JSON object to revoke the current session. An HTTP-only cookie lasts seven days. |
| `GET /dashboard` | Sellers see their listings and their portion of paid orders. Admins also see all shops, moderation queues and payment states. |
| `POST /photo-studio` | Signed-in users preview a working copy. Returns oriented WebP and URL-encoded JSON in `X-Photo-Metadata`. Use `?mode=mask` to request a subject mask as PNG. No preview is saved. |
| `POST /images` | Signed-in users send their final photo. Returns an `image` path and server-computed `metadata`. The API stores the compressed WebP only. |
| `GET /images/:id` | Public while the approved photo appears on a live listing in an approved shop. Otherwise restricted to the uploader, the owner and the relevant shop. A verified receipt can also retrieve the specific photo bought. |
| `POST /listings` | Send kind, name, description, image, price and stock. Products also need category. Workshops need a future ISO timestamp with offset in startsAt, location and an HTTPS Google Maps link in mapsUrl. Admins supply storeId. |
| `PUT /listings/:id` | Replace editable details. Seller changes require another review. Shop and listing type stay fixed. |
| `PATCH /listings/:id` | Sellers can archive or resubmit. Owners can also approve and reject. Send status as archived, pending, approved or rejected. See the review fields below. |
| `POST /listings/:id/comments` | Owner only. Send `revision` and `comment` (1–1,500 characters). This preserves both approval states and advances the revision. |
| `PUT /stores/:id` | Send name, description and city. Seller edits trigger shop review. |
| `PATCH /stores/:id` | Admins can set shop status to approved, suspended or pending. A suspended shop is hidden, including all its listings. |
| `POST /checkout` | Guest checkout accepts a UUID idempotencyKey, items with id and quantity, and customer with name, phone, email, city and address. City and address may be empty strings for workshop-only baskets. |
| `GET /orders/:id` | Guest receipt requires the checkout token as `Authorization: Bearer <token>`. Store it only for the receipt session and omit it from payment return URLs. |
| `PATCH /orders/:id/items/:listingId` | A seller or owner can update fulfillment for an authorized paid line. Products can be processing, shipped or completed. Workshops skip shipped. |
| `POST /paymob/callback?hmac=…` | Verified payment notifications only. Signed amount, EGP currency and provider order ID must match. |

## Photo requirements and review

Upload one still JPEG, PNG or WebP, at most 12 MiB and 50 megapixels. Both sides must be at least 800 pixels and the longer side at most twice the shorter. These limits apply to previews and final uploads. The server checks the decoded format, rotates the image to match its orientation, removes embedded metadata and preserves transparency. Final WebP files are at most 2,000 pixels per side and 1 MiB. The per-account limits are 90 studio requests and 50 final uploads per 15 minutes.

The final check measures brightness, contrast and edge detail on a normalized preview of the compressed file. Transparent areas are measured against white. Blank, almost entirely black or almost entirely white images are blocked. Other lighting, low contrast or blur warnings call for a visual check. The measurements do not determine authenticity or verify that an item is handmade.

- A new listing or replacement image always enters review, including uploads by admins. A seller editing only the text or price also returns the listing to review. Its unchanged approved photo keeps its review status. New image references must come from the submitting account's upload endpoint.
- Before approving, inspect focus, framing, lighting, background and colour accuracy. For an unapproved photo, send `status: "approved"`, `photoApproved: true` and the observed `revision`. The API rejects stale reviews. An optional `comment` can accompany approval or rejection.
- To require a replacement, send `status: "rejected"`, `photoRejected: true`, `revision` and a specific nonempty `comment`. For example, ask for a closer view of the stitching in indirect daylight. The seller needs to replace that photo to resubmit. Rejecting the listing alone leaves the photo decision unchanged.
- Comments and decisions record the image path and listing revision the owner saw. The seller can read previous feedback after replacing a photo. The dashboard returns `photo.status`, `photo.metadata` and `photo.comments` newest first. The storefront and customer receipt omit these records. Signed receipt image links authorize only an ordered image and exclude the receipt token. Redact their query strings from access logs.
- When upgrading an older database, back it up first. The original bundled demo photos remain accepted while unchanged. Older user uploads predate these checks and return to the seller for a fresh upload and review. Previous order snapshots are preserved.

## Inventory and settlement

Prices are whole EGP and include any delivery charges. The server calculates the total from approved listings. It locks each listing in a stable order before reserving available units. The storefront supplies `expectedPrice` and, for workshops, `expectedStartsAt`. If either has changed, checkout stops so the customer can review the new price or time. Each checkout has a unique random key. Retry an interrupted request with the same payload and key. New or changed baskets need a fresh key. An order records the purchased item, price and workshop details so later edits do not change the receipt.

Paymob orders reserve inventory for 30 minutes. A failed payment or failed intention releases the hold. A timer releases abandoned holds every minute and also runs on startup. A paid callback arriving after release goes to review. Replayed notifications do not double-count stock. A full refund or void after payment does not automatically put physical products or seats back on sale. Confirm what was shipped or attended and adjust available units with the maker.

Only approved paid lines are sent to sellers. A maker sees the value of their own items before any platform fee. Workshop-only portions omit a shipping address. The marketplace operator handles seller settlements, returns, disputes and exceptions separately. Keep payment events and reconciliation records when resolving exceptions. See [Paymob operations](paymob.md).

## Before opening to real customers

- Confirm the settlement model, shipping and return arrangements, maker terms, workshop cancellation process, privacy notice, access policy and customer support contact. Test one complete order and refund in staging.
- Set up account verification and recovery, stronger owner sign-in controls, backups and a restore drill. Protect the host and database credentials. Restrict the admin workspace to authorized operators.
- Set retention and deletion procedures for buyer details and orphaned uploads. The initial implementation stores WebP images in PostgreSQL. Move image bytes to object storage if the catalog grows large.
- Monitor failed payments and stuck holds. Redact receipt tokens, session cookies, query strings, addresses and payment parameters in logs. Rate limits are per Node process. For multiple replicas, enforce shared limits upstream.
- The initial dashboard and catalog return complete role-scoped collections. Add pagination and load testing before large-scale onboarding.
