import { createHmac } from 'node:crypto'
import assert from 'node:assert/strict'
import { beforeEach, afterEach, test } from 'node:test'
import { createIntention, paymobConfigured, verifyCallback } from './paymob.ts'

const settings = {
  PAYMOB_SECRET_KEY: 'sk_test_secret',
  PAYMOB_PUBLIC_KEY: 'pk_test_public',
  PAYMOB_HMAC_SECRET: 'example-test-signing-key',
  PAYMOB_INTEGRATION_IDS: '4097558, 44000',
}
const previous = { ...process.env }
beforeEach(() => {
  Object.assign(process.env, settings)
})
afterEach(() => {
  for (const key of Object.keys(settings)) {
    if (previous[key] === undefined) delete process.env[key]
    else process.env[key] = previous[key]
  }
})

const request = {
  amountCents: 100000,
  customer: {
    name: 'Mariam   Ali Said',
    phone: '01000000000',
    email: 'test@example.org',
    city: 'Cairo',
    address: 'Sample street',
  },
  orderId: 'abc',
  returnUrl: 'https://shop.example.org/order/abc',
  notificationUrl: 'https://shop.example.org/api/paymob/callback',
}

test('all credentials absent disables checkout, partial setups and mixed modes fail closed', async () => {
  for (const key of Object.keys(settings)) delete process.env[key]
  assert.equal(paymobConfigured(), false)
  await assert.rejects(createIntention(request), /disabled/)
  process.env.PAYMOB_PUBLIC_KEY = 'pk_test_public'
  assert.throws(paymobConfigured, /configuration/)
  Object.assign(process.env, settings, { PAYMOB_PUBLIC_KEY: 'pk_live_public' })
  assert.throws(paymobConfigured, /configuration/)
  for (const invalid of ['0', '-1', '4.2', '8,', '3e2', 'card', '12345678901234567890']) {
    Object.assign(process.env, settings, { PAYMOB_INTEGRATION_IDS: invalid })
    assert.throws(paymobConfigured, /configuration/)
  }
})

test('creates one EGP intention and returns only the checkout URL and payment order ID', async (t) => {
  assert.equal(paymobConfigured(), true)
  const stub = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://accept.paymob.com/v1/intention/')
    assert.equal(init.method, 'POST')
    assert.equal(init.redirect, 'error')
    assert.equal(new Headers(init.headers).get('Authorization'), 'Token sk_test_secret')
    const body = JSON.parse(String(init.body))
    assert.equal(body.amount, request.amountCents)
    assert.equal(body.currency, 'EGP')
    assert.deepEqual(body.payment_methods, [4097558, 44000])
    assert.equal(body.billing_data.first_name, 'Mariam')
    assert.equal(body.billing_data.last_name, 'Ali Said')
    assert.equal(body.billing_data.phone_number, request.customer.phone)
    assert.equal(body.special_reference, 'abc')
    assert.equal(body.notification_url, request.notificationUrl)
    assert.equal(body.redirection_url, request.returnUrl)
    assert.equal(body.expiration, 1200)
    return Response.json(
      {
        client_secret: 'opaque/+&?',
        intention_order_id: 217503754,
        id: 'pi_example',
        payment_keys: [{ key: 'do-not-return' }],
      },
      { status: 201 },
    )
  })
  const result = await createIntention(request)
  assert.equal(stub.mock.callCount(), 1)
  assert.deepEqual(result, {
    checkoutUrl:
      'https://accept.paymob.com/unifiedcheckout/?publicKey=pk_test_public&clientSecret=opaque%2F%2B%26%3F',
    paymobOrderId: '217503754',
  })
})

test('invalid amounts and unsafe callbacks cannot start a provider request', async (t) => {
  const stub = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('unexpected request')
  })
  for (const amountCents of [0, -1, 0.1, Infinity, 2 ** 53]) {
    await assert.rejects(createIntention({ ...request, amountCents }), /parameters/)
  }
  await assert.rejects(
    createIntention({ ...request, notificationUrl: 'http://shop.example.org' }),
    /parameters/,
  )
  await assert.rejects(createIntention({ ...request, returnUrl: 'https://example.com' }), /parameters/)
  assert.equal(stub.mock.callCount(), 0)
})

test('provider errors and malformed replies do not leak provider payloads or cause retries', async (t) => {
  const responses = [
    new Response('sensitive debug message', { status: 403 }),
    new Response('<html>proxy</html>'),
    Response.json({ id: 'pi_123', client_secret: 'sensitive' }),
    Response.json({ intention_order_id: 10, client_secret: '' }),
  ]
  const stub = t.mock.method(globalThis, 'fetch', async () => responses.shift())
  await assert.rejects(createIntention(request), { message: 'Paymob refused the intention (HTTP 403).' })
  for (let i = 0; i < 3; i++) {
    await assert.rejects(createIntention(request), { message: 'Invalid Paymob intention response.' })
  }
  assert.equal(stub.mock.callCount(), 4)
})

// The published transaction test vector uses a fixed concatenated string. Keep the oracle
// independent of the implementation so a field reordering breaks the test.
const tx = {
  amount_cents: 100000,
  created_at: '2024-06-13T11:33:44.592345',
  currency: 'EGP',
  error_occured: false,
  has_parent_transaction: false,
  id: 192036465,
  integration_id: 4097558,
  is_3d_secure: true,
  is_auth: false,
  is_capture: false,
  is_refunded: false,
  is_standalone_payment: true,
  is_voided: false,
  order: { id: 217503754 },
  owner: 302852,
  pending: false,
  source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' },
  success: true,
}
const canonical =
  '1000002024-06-13T11:33:44.592345EGPfalsefalse1920364654097558truefalsefalsefalsetruefalse217503754302852false2346MasterCardcardtrue'
const sign = (message: string) =>
  createHmac('sha512', settings.PAYMOB_HMAC_SECRET).update(message).digest('hex')
const signature = sign(canonical)
const event = (changes: object = {}) => ({ type: 'TRANSACTION', obj: { ...tx, ...changes } })

test('Paymob processed callback matches the published 20-field vector and ignores unsigned fields', () => {
  const result = verifyCallback(
    event({
      order: { ...tx.order, merchant_order_id: 'wrong-order' },
      paid_amount_cents: 0,
      status: 'declined',
    }),
    signature,
  )
  assert.deepEqual(result, {
    outcome: 'paid',
    transactionId: '192036465',
    paymobOrderId: '217503754',
    amountCents: 100000,
    currency: 'EGP',
  })
})

test('malformed signatures, tampering, unsupported payloads and wrong integrations fail closed', () => {
  for (const bad of [undefined, null, '', [signature], signature.slice(1), 'a'.repeat(128), 'x'.repeat(128)]) {
    assert.throws(() => verifyCallback(event(), bad), /Invalid Paymob callback/)
  }
  for (const payload of [
    null,
    {},
    { type: 'TOKEN', obj: tx },
    tx,
    event({ source_data: null }),
    event({ success: 'true' }),
    event({ success: false }),
    event({ order: { id: 217503755 } }),
    event({ amount_cents: 100001 }),
    event({ amount_cents: 10000, created_at: '0' + tx.created_at }),
    event({ is_auth: true }),
    event({ source_data: { ...tx.source_data, pan: '0000' } }),
  ])
    assert.throws(() => verifyCallback(payload, signature), /Invalid Paymob callback/)
  assert.throws(() => verifyCallback(event({ currency: 'USD' }), sign(canonical.replace('EGP', 'USD'))))
  process.env.PAYMOB_INTEGRATION_IDS = '44000'
  assert.throws(() => verifyCallback(event(), signature), /Invalid Paymob callback/)
})

test('only a final successful one-off sale can become paid', () => {
  const cases: [Partial<typeof tx>, string, string][] = [
    [{ pending: true }, canonical.replace('false2346', 'true2346'), 'pending'],
    [{ success: false }, canonical.replace('cardtrue', 'cardfalse'), 'failed'],
    [{ is_voided: true }, canonical.replace('false217503754', 'true217503754'), 'voided'],
    [{ is_refunded: true }, canonical.replace('falsetruefalse217', 'truetruefalse217'), 'refunded'],
    [{ is_auth: true }, canonical.replace('4097558truefalse', '4097558truetrue'), 'review'],
    [{ is_capture: true }, canonical.replace('4097558truefalsefalse', '4097558truefalsetrue'), 'review'],
    [{ is_standalone_payment: false }, canonical.replace('truefalse217', 'falsefalse217'), 'review'],
    [{ error_occured: true }, canonical.replace('EGPfalse', 'EGPtrue'), 'review'],
    [{ has_parent_transaction: true }, canonical.replace('EGPfalsefalse', 'EGPfalsetrue'), 'review'],
  ]
  for (const [changes, message, outcome] of cases) {
    assert.equal(verifyCallback(event(changes), sign(message)).outcome, outcome)
  }
})
