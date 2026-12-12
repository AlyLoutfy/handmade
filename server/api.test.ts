import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { createApp } from './app.ts'
import { database } from './database.ts'
import { expireReservations, type Payments } from './orders.ts'
import type { CallbackResult } from './paymob.ts'

const product = {
  id: 'bag',
  storeId: 'a',
  name: 'Tote',
  price: 1080,
  stock: 2,
  description: 'Leather tote',
  category: 'Bags',
  image: '/images/p1.webp',
}
const workshop = {
  id: 'clay',
  storeId: 'b',
  name: 'Throwing',
  price: 500,
  stock: 5,
  description: 'Wheel throwing',
  startsAt: '2099-03-01T12:00:00Z',
  image: '/images/class1.webp',
  location: 'Maadi',
  mapsUrl: 'https://maps.app.goo.gl/example',
}
const seed = {
  products: [product],
  workshops: [workshop],
  stores: ['a', 'b'].map((id) => ({ id, name: 'Store ' + id, description: 'Handcrafted', city: 'Cairo' })),
}
const customer = {
  name: 'Amal Test',
  email: 'amal@example.org',
  phone: '+201001234567',
  city: 'Cairo',
  address: '12 Test Street',
}
const basket = (id = 'bag', quantity = 1) => ({
  items: [{ id, quantity }],
  customer,
  idempotencyKey: randomUUID(),
})

async function fixture(t: TestContext, paymob?: Payments) {
  const db = await database(undefined, ':memory:')
  t.after(async () => db.close())
  const app = await createApp({
    db,
    origin: paymob ? 'https://example.org' : 'http://127.0.0.1',
    seed: paymob ? undefined : seed,
    mode: paymob ? 'paymob' : 'demo',
    payments: paymob ?? { createIntention: async () => assert.fail(), verifyCallback: () => assert.fail() },
    adminEmail: 'owner@example.org',
    adminPassword: 'test-admin-password',
  })
  const server = app.listen(0, '127.0.0.1')
  await new Promise<void>((resolve, reject) => server.once('listening', resolve).once('error', reject))
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())))
  const address = server.address()
  assert(address && typeof address !== 'string')
  const base = 'http://127.0.0.1:' + address.port + '/api'
  const request = async (path: string, options: RequestInit = {}, expected = 200) => {
    const r = await fetch(base + path, options)
    const data = await r.json()
    assert.equal(r.status, expected, path + ' ' + JSON.stringify(data))
    return { data, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' }
  }
  const send = (path: string, body: unknown, cookie = '', status = 200, method = 'POST') =>
    request(
      path,
      { method, headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) },
      status,
    )
  const get = async (path: string, cookie = '', status = 200) =>
    (await request(path, { headers: { cookie } }, status)).data
  const login = async (who: string) =>
    (
      await send(
        '/login',
        paymob
          ? {
              email: 'owner@example.org',
              password: 'test-admin-password',
            }
          : { email: who + '@demo.test', password: 'handmade-demo' },
      )
    ).cookie
  return { db, request, send, get, login, base }
}

test('moderation, sanitised uploads, credential checks and shop boundaries', async (t) => {
  const { request, get, send, login, base } = await fixture(t)
  await get('/dashboard', '', 401)
  await send('/login', { email: 'owner@demo.test', password: 'incorrect123' }, '', 401)
  const owner = await login('owner')
  const maker = await login('maker')
  const publicData = await get('/catalog')
  assert.equal(publicData.stores[0].email, undefined)
  assert.equal(publicData.products[0].status, undefined)
  assert.equal(publicData.demo, true)
  assert.equal((await get('/dashboard', maker)).workshops.length, 0)
  await send('/listings/clay', { status: 'archived', revision: 1 }, maker, 409, 'PATCH')
  await send('/stores/b', { status: 'approved' }, maker, 403, 'PATCH')
  await send('/listings/clay', { ...workshop, kind: 'workshop' }, maker, 403, 'PUT')
  await send(
    '/listings',
    { ...workshop, kind: 'workshop', mapsUrl: 'https://maps.google.com.evil.test/' },
    maker,
    400,
  )
  await request(
    '/listings/bag',
    {
      method: 'PATCH',
      headers: { cookie: owner, origin: 'https://untrusted.test', 'content-type': 'application/json' },
      body: '{"status":"approved"}',
    },
    403,
  )
  const form = {
    ...customer,
    storeName: 'Test shop',
    description: 'Handmade things',
    password: 'example-12345',
    role: 'admin',
  }
  const { cookie } = await send('/signup', form, '', 201)
  await send('/signup', form, '', 409)
  const dashboard = await get('/dashboard', cookie)
  assert.equal(dashboard.user.role, 'seller')
  assert.equal(dashboard.stores[0].status, 'pending')
  const raw = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#bbeeff' } })
    .png()
    .toBuffer()
  const headers = { cookie, 'content-type': 'image/png' }
  await request('/images', { method: 'POST', headers, body: 'not a photo' }, 415)
  const { data: photo } = await request('/images', { method: 'POST', headers, body: new Uint8Array(raw) }, 201)
  const downloaded = await fetch(base.slice(0, -4) + photo.image)
  assert.equal(downloaded.headers.get('content-type'), 'image/webp')
  const info = await sharp(await downloaded.arrayBuffer()).metadata()
  assert.equal(info.format, 'webp')
  await send('/listings', { ...product, kind: 'product', image: photo.image, status: 'approved' }, cookie)
  const listing = (await get('/dashboard', cookie)).products[0]
  assert.equal(listing.storeId, dashboard.user.storeId)
  assert.equal(listing.status, 'pending')
  await send('/listings/' + listing.id, { status: 'approved' }, cookie, 403, 'PATCH')
  await send('/listings/' + listing.id, { status: 'approved', revision: listing.revision }, owner, 200, 'PATCH')
  await send('/checkout', basket(listing.id), '', 409)
  await send(
    '/stores/' + listing.storeId,
    { status: 'approved', revision: dashboard.stores[0].revision },
    owner,
    200,
    'PATCH',
  )
  assert.equal((await get('/catalog')).products.length, 2)
  await send('/listings/' + listing.id, { ...listing, kind: 'product', price: 250 }, cookie, 409, 'PUT')
  const refreshed = (await get('/dashboard', cookie)).products[0]
  await send('/listings/' + listing.id, { ...refreshed, kind: 'product', price: 250 }, cookie, 200, 'PUT')
  assert.equal((await get('/catalog')).products.length, 1)
  await send('/logout', {}, cookie)
  await get('/dashboard', cookie, 401)
})

test('server-side pricing, atomic reserves, idempotent retries and private receipts', async (t) => {
  const { request, send, get, login } = await fixture(t)
  const maker = await login('maker')
  const second = await login('maker2')
  const body = {
    ...basket(),
    total: 1,
    items: [
      { id: 'bag', price: 1, quantity: 1, expectedPrice: product.price },
      { id: 'clay', quantity: 2, expectedStartsAt: workshop.startsAt },
    ],
  }
  await send('/checkout', { ...body, items: [{ ...body.items[0], expectedPrice: 99 }] }, '', 409)
  await send(
    '/checkout',
    { ...body, items: [{ ...body.items[1], expectedStartsAt: '2099-02-01T12:00:00Z' }] },
    '',
    409,
  )
  await send('/checkout', { ...body, items: [...body.items, { id: 'missing', quantity: 1 }] }, '', 409)
  assert.equal((await get('/catalog')).products[0].stock, 2)
  const [first, retry] = await Promise.all([send('/checkout', body), send('/checkout', body)])
  assert.deepEqual(first.data, retry.data)
  await send('/checkout', { ...body, items: [{ id: 'bag', quantity: 1 }] }, '', 409)
  const path = '/orders/' + first.data.orderId
  await get(path, '', 404)
  await get(path + '?token=' + 'a'.repeat(64), '', 404)
  const { data: order } = await request(path, { headers: { authorization: 'Bearer ' + first.data.token } })
  assert.equal(order.total, 2080)
  assert.equal(order.items[1].location, workshop.location)
  assert.equal(order.items[1].mapsUrl, workshop.mapsUrl)
  assert.equal(Date.parse(order.items[1].startsAt), Date.parse(workshop.startsAt))
  assert.equal(order.status, 'paid')
  assert.equal((await get('/dashboard', maker)).orders[0].total, 1080)
  assert.equal((await get('/dashboard', second)).orders[0].customer.address, '')
  await send(path + '/items/clay', { fulfillment: 'completed' }, maker, 409, 'PATCH')
  await send(path + '/items/bag', { fulfillment: 'shipped' }, maker, 200, 'PATCH')
  assert.equal((await get(path + '?token=' + first.data.token)).items[0].fulfillment, 'shipped')
  await send('/checkout', { ...basket('clay'), customer: { ...customer, city: '', address: '' } })
  await send('/checkout', basket('bag', 2), '', 409)
  await send('/checkout', basket('bag', 1))
  await send('/checkout', basket('bag', 1), '', 409)
  assert.equal((await get('/catalog')).products[0].stock, 0)
})

test('Paymob lifecycle with a stub gateway: amounts, duplicates, expiry and late payment', async (t) => {
  let count = 0
  let fail = false
  const { db, send, get, login } = await fixture(t, {
    createIntention: async (input) => {
      if (fail) throw new Error('Simulated provider failure')
      assert.equal(input.amountCents, 108000)
      assert.equal(input.returnUrl, 'https://example.org/order/' + input.orderId)
      return { checkoutUrl: 'https://example.test/pay', paymobOrderId: String(++count) }
    },
    verifyCallback: (payload, hmac) => {
      if (hmac !== 'stub') throw new Error('Unsigned')
      return payload as CallbackResult
    },
  })
  const owner = await login('owner')
  await db.query(
    "INSERT INTO stores(id,name,description,city,status) VALUES ('a','Shop','Bags','Cairo','approved')",
  )
  await send('/listings', { ...product, stock: 5, kind: 'product' }, owner)
  const id = (await get('/catalog')).products[0].id
  const bag = basket(id)
  const { data } = await send('/checkout', bag)
  assert.equal(data.redirectUrl, 'https://example.test/pay')
  await send('/checkout', bag)
  assert.equal(count, 1)
  const receipt = '/orders/' + data.orderId + '?token=' + data.token
  assert.equal((await get(receipt)).status, 'pending')
  const callback = '/paymob/callback?hmac=stub'
  const paid = {
    transactionId: '10',
    paymobOrderId: '1',
    outcome: 'paid',
    currency: 'EGP',
    amountCents: 108000,
  }
  await send('/paymob/callback', paid, '', 400)
  await send(callback, { ...paid, amountCents: 1 }, '', 400)
  await send(callback, { ...paid, currency: 'USD' }, '', 400)
  await send(callback, { ...paid, paymobOrderId: '999' }, '', 409)
  await send(callback, { ...paid, outcome: 'pending' })
  assert.equal((await get(receipt)).status, 'pending')
  await send(callback, paid)
  await send(callback, paid)
  await send(callback, { ...paid, outcome: 'failed' })
  assert.equal((await get(receipt)).status, 'paid')
  assert.equal((await get(receipt)).transactionId, undefined)
  assert.equal((await get('/dashboard', owner)).orders[0].transactionId, '10')
  assert.equal((await get('/dashboard', owner)).orders[0].paymobOrderId, '1')
  await send('/checkout', basket(id))
  await send(callback, { ...paid, paymobOrderId: '2', transactionId: '20', outcome: 'failed' })
  await send(callback, { ...paid, paymobOrderId: '2', transactionId: '20', outcome: 'failed' })
  assert.equal((await get('/catalog')).products[0].stock, 4)
  const { data: late } = await send('/checkout', basket(id))
  await db.query("UPDATE orders SET expires_at=now()-interval '1 second' WHERE provider_id='3'")
  await expireReservations(db)
  await expireReservations(db)
  await send(callback, { ...paid, paymobOrderId: '3', transactionId: '30' })
  assert.equal((await get('/orders/' + late.orderId + '?token=' + late.token)).status, 'review')
  assert.equal((await get('/catalog')).products[0].stock, 4)
  fail = true
  await send('/checkout', basket(id), '', 502)
  assert.equal((await get('/catalog')).products[0].stock, 4)
})
