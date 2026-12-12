import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import type { Customer } from '../shared/types.ts'

// Egypt uses the same host in both environments. Keys and integration IDs select the mode.
const host = 'https://accept.paymob.com'

function credentials() {
  const secret = process.env.PAYMOB_SECRET_KEY?.trim()
  const publicKey = process.env.PAYMOB_PUBLIC_KEY?.trim()
  const hmacSecret = process.env.PAYMOB_HMAC_SECRET?.trim()
  const ids = process.env.PAYMOB_INTEGRATION_IDS?.trim()
  if (!secret && !publicKey && !hmacSecret && !ids) return null

  const mode = secret?.match(/^sk_?(test|live)_?[a-zA-Z0-9]\S*$/)?.[1]
  const publicMode = publicKey?.match(/^pk_?(test|live)_?[a-zA-Z0-9]\S*$/)?.[1]
  const integrations = ids?.split(',').map((id) => id.trim())
  if (
    !secret ||
    !publicKey ||
    !hmacSecret ||
    !mode ||
    mode !== publicMode ||
    !integrations?.every((id) => /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)))
  ) {
    throw new Error('Incomplete or invalid Paymob configuration. See docs/paymob.md.')
  }
  return { secret, publicKey, hmacSecret, integrations: [...new Set(integrations.map(Number))] }
}

export function paymobConfigured(): boolean {
  return credentials() !== null
}

export type IntentionRequest = {
  orderId: string
  amountCents: number
  customer: Customer
  returnUrl: string
  notificationUrl: string
}

const positiveInt = z.int().positive()
const intentionResponse = z.object({
  intention_order_id: positiveInt,
  client_secret: z.string().trim().min(1),
})

/** One payment attempt. Never auto-retry an ambiguous upstream result. */
export async function createIntention(input: IntentionRequest) {
  const config = credentials()
  if (!config) throw new Error('Paymob is disabled.')
  const { amountCents, orderId, customer, returnUrl, notificationUrl } = input
  const webhook = new URL(notificationUrl)
  if (
    !positiveInt.safeParse(amountCents).success ||
    !orderId ||
    webhook.protocol !== 'https:' ||
    new URL(returnUrl).origin !== webhook.origin
  ) {
    throw new Error('Invalid Paymob intention parameters.')
  }
  const [first, ...rest] = customer.name.trim().split(/\s+/)
  const response = await fetch(host + '/v1/intention/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Token ' + config.secret },
    redirect: 'error',
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({
      amount: amountCents,
      currency: 'EGP',
      payment_methods: config.integrations,
      special_reference: orderId,
      expiration: 20 * 60, // Leave time for the processed callback before the 30-minute hold ends.
      billing_data: {
        first_name: first,
        last_name: rest.join(' ') || 'NA',
        phone_number: customer.phone,
        email: customer.email,
        street: customer.address || 'NA',
        city: customer.city || 'NA',
        country: 'EGY',
        building: 'NA',
        floor: 'NA',
        apartment: 'NA',
        state: customer.city || 'NA',
      },
      notification_url: notificationUrl,
      redirection_url: returnUrl,
    }),
  })
  // Never surface provider error bodies or payment keys to the browser or logs.
  if (!response.ok) throw new Error('Paymob refused the intention (HTTP ' + response.status + ').')
  const parsed = intentionResponse.safeParse(await response.json().catch(() => null))
  if (!parsed.success) throw new Error('Invalid Paymob intention response.')

  const checkout = new URL('/unifiedcheckout/', host)
  checkout.searchParams.set('publicKey', config.publicKey)
  checkout.searchParams.set('clientSecret', parsed.data.client_secret)
  return { checkoutUrl: checkout.href, paymobOrderId: String(parsed.data.intention_order_id) }
}

const callback = z.object({
  type: z.literal('TRANSACTION'),
  obj: z.object({
    // Strict timestamp shape keeps the amount/date boundary unambiguous in the signed string.
    amount_cents: positiveInt,
    created_at: z.iso.datetime({ local: true, offset: true }),
    currency: z.literal('EGP'),
    error_occured: z.boolean(),
    has_parent_transaction: z.boolean(),
    id: positiveInt,
    integration_id: positiveInt,
    is_3d_secure: z.boolean(),
    is_auth: z.boolean(),
    is_capture: z.boolean(),
    is_refunded: z.boolean(),
    is_standalone_payment: z.boolean(),
    is_voided: z.boolean(),
    order: z.object({ id: positiveInt }),
    owner: positiveInt,
    pending: z.boolean(),
    source_data: z.object({ pan: z.string(), sub_type: z.string(), type: z.string() }),
    success: z.boolean(),
  }),
})

export type CallbackResult = {
  paymobOrderId: string
  transactionId: string
  amountCents: number
  currency: 'EGP'
  outcome: 'paid' | 'failed' | 'pending' | 'refunded' | 'voided' | 'review'
}

/** Verify the processed POST only. Callers must also match order ID, amount and currency in the DB. */
export function verifyCallback(body: unknown, hmac: unknown): CallbackResult {
  const config = credentials()
  const parsed = callback.safeParse(body)
  const invalid = new Error('Invalid Paymob callback.')
  if (!config || !parsed.success || typeof hmac !== 'string' || !/^[a-fA-F0-9]{128}$/.test(hmac)) {
    throw invalid
  }
  const tx = parsed.data.obj
  // Paymob's 20 signed values in protocol order. The spelling "error_occured" is intentional.
  const message = [
    tx.amount_cents,
    tx.created_at,
    tx.currency,
    tx.error_occured,
    tx.has_parent_transaction,
    tx.id,
    tx.integration_id,
    tx.is_3d_secure,
    tx.is_auth,
    tx.is_capture,
    tx.is_refunded,
    tx.is_standalone_payment,
    tx.is_voided,
    tx.order.id,
    tx.owner,
    tx.pending,
    tx.source_data.pan,
    tx.source_data.sub_type,
    tx.source_data.type,
    tx.success,
  ].join('')
  const expected = createHmac('sha512', config.hmacSecret).update(message).digest()
  if (!timingSafeEqual(expected, Buffer.from(hmac, 'hex')) || !config.integrations.includes(tx.integration_id))
    throw invalid

  // Only a successful one-off sale can release an order for fulfillment.
  // Never infer payment from unsigned fields (including merchant_order_id).
  let outcome: CallbackResult['outcome'] = 'review'
  if (tx.pending) outcome = 'pending'
  else if (tx.is_refunded) outcome = 'refunded'
  else if (tx.is_voided) outcome = 'voided'
  else if (!tx.success) outcome = 'failed'
  else if (
    tx.is_standalone_payment &&
    !tx.error_occured &&
    !tx.has_parent_transaction &&
    !tx.is_auth &&
    !tx.is_capture
  )
    outcome = 'paid'

  return {
    paymobOrderId: String(tx.order.id),
    transactionId: String(tx.id),
    amountCents: tx.amount_cents,
    currency: tx.currency,
    outcome,
  }
}
