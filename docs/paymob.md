# Taking payments with Paymob Egypt

The server implements one-time EGP payments through Paymob’s hosted Unified Checkout. Customers enter payment details on Paymob. The website never asks for a card number, security code or bank password. No merchant credentials or production charges are included in this repository.

## Decide how makers get paid

The checkout uses **one merchant account per deployment**. A basket with items from multiple stores creates a single charge. It does not split money among makers, calculate commissions, send payouts or automatically issue refunds.

Before accepting live orders, describe the multi-seller and workshop business to your Paymob account manager. Confirm whether the platform can collect on behalf of sellers under your agreement, who is responsible for sales and refunds, whether sellers need their own merchant accounts, and which settlement model is approved. Record commission rules, delivery costs, refund windows, payout timing and how to reconcile each sale with each maker. If sellers must collect directly, change the checkout design before launch. If the platform will pay sellers electronically, [Paymob Payouts](https://developers.paymob.com/paymob-docs/beyond-payments/payouts) has its own onboarding and testing. Ask about [partner onboarding](https://developers.paymob.com/paymob-docs/beyond-payments) when individual merchant accounts are needed.

## Connect a sandbox

1. Create or obtain access to an Egypt Paymob Accept account. Ask for an EGP online card integration with immediate one-time charges. Start with a single card integration. Saved cards, subscriptions, authorization followed by capture, and installment flows require additional handling.
2. Deploy a staging instance with its own PostgreSQL database, public HTTPS origin and demo access disabled. Keep its database and secrets separate from production. Make sure the app is reachable without a preview login or access interstitial. Redirect alternate hostnames to the exact `APP_URL` origin before checkout. The receipt access token stays in the original tab’s session storage, so a return to a different origin will hide the receipt.
3. Select **Test** in the Accept dashboard. Under **Settings → API Keys**, copy the Secret Key, Public Key and separate HMAC secret. Under **Settings → Payment Integrations**, copy the numeric ID for the test card integration. See [Paymob’s credential guide](https://developers.paymob.com/paymob-docs/need-help/setup-guides/getting-integration-credentials). If the HMAC field is missing, have the account owner request it from Paymob support.
4. Set these values in the hosting provider’s server secret store. Use the public storefront origin with no path for `APP_URL`. Replace the example values. Keep all keys out of client-side build variables, source control, screenshots and chat.

   ```dotenv
   APP_URL=https://staging.example.com
   PAYMOB_SECRET_KEY=sk_test_REPLACE
   PAYMOB_PUBLIC_KEY=pk_test_REPLACE
   PAYMOB_HMAC_SECRET=REPLACE
   PAYMOB_INTEGRATION_IDS=123456
   ```

5. In **Payment Integrations**, open the integration ID. Set the webhook (processed callback) to `https://staging.example.com/api/paymob/callback`. For a dashboard redirect fallback, use the storefront homepage. Each [payment intention](https://developers.paymob.com/paymob-docs/developers/intention-apis/create-intention) supplies its own webhook URL and an order-specific redirect to `/order/<id>`. Only the server sends the secret key. The website redirects to the [hosted checkout](https://wizard.paymob.com/) with a public key and a single-use client secret.
6. Restart the server. Check `GET /api/catalog` reports `mode: "paymob"` and `demo: false`. Test and live credentials use the same Egypt endpoint. Check the dashboard mode and deployment settings before entering any payment information.

## Verify staging

- Run `npm test` for local checks. The payment unit tests use a mock HTTP response and Paymob’s published [HMAC field order and transaction sample](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac/hmac-transaction-callback). These tests do not contact the gateway.
- Use [Paymob’s test credentials](https://developers.paymob.com/paymob-docs/need-help/setup-guides/test-credentials) only with the test account. Buy a product, a workshop seat and a mixed basket. Check the exact amount in piastres (EGP × 100), the result in the Paymob dashboard, the order shown to the customer and each seller’s share of the order. Confirm stock or seats decrement once.
- Try a decline, an abandoned checkout, a delayed browser return, and a duplicate callback. A test payment should complete even when the buyer closes the return page. A second notification must not decrement inventory twice. Paymob intentions request a 20-minute expiry, leaving 10 minutes before the local 30-minute reservation expires. Reconcile any late payment before fulfillment.
- Verify the [processed callback](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/transaction-callbacks) reaches the server directly as a JSON POST, including the `hmac` query parameter. Missing, altered or malformed signatures must fail. Browsing to a return URL with `success=true` must never change payment status. The API uses a signed Paymob order ID, amount and currency to match the reserved order.
- Inspect the handling of full and partial refunds and voids in staging. Reconcile them against Paymob before releasing funds, reselling a seat or restocking goods. The app handles signed transaction flags. It has no partial refund ledger, automated dispute handling or refund initiation.
- If additional methods are needed, add their numeric IDs separated by commas only after testing the full flow for each method. The adapter rejects unsupported callback shapes, including missing or null source fields. Check actual wallet payloads and their signatures before enabling wallets.

## Go live and operate

1. Finish business verification and get Paymob’s confirmation of the marketplace arrangement. Complete the staging checks and verify operational ownership of seller settlements, disputes and refunds.
2. Set the production `APP_URL`, live webhook and redirect fallback. Switch to **Live** in the dashboard. Replace the keys, HMAC secret and integration IDs with the values shown for the live account. Recheck that no test IDs or demo users are present.
3. Keep checkout restricted until you have performed an authorized small live sale, verified its processed callback, confirmed the order and checked settlement. Verify a refund with your account manager as appropriate.
4. Configure alerts on rejected webhooks, prolonged pending orders, provider errors and orders awaiting review. Suppress query strings and payment payloads in proxy, analytics and error logs. Never log secrets or full checkout URLs.
5. Reconcile the dashboard against local orders daily using the Paymob order ID and transaction ID. If an API call times out or a callback fails, check Paymob before creating another payment. Keep unresolved orders on hold and contact Paymob with redacted details. Automated transaction inquiry and seller payouts are separate follow-up integrations.
