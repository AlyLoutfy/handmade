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
const sample = () => sharp('public/images/p1.webp').resize(900, 900).png().toBuffer()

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
  const upload = async (cookie: string, bytes?: Buffer, expected = 201, type = 'image/png') =>
    (
      await request(
        '/images',
        {
          method: 'POST',
          headers: { cookie, 'content-type': type },
          body: new Uint8Array(bytes ?? (await sample())),
        },
        expected,
      )
    ).data
  const readPhoto = (url: string, cookie = '') => fetch(base.slice(0, -4) + url, { headers: { cookie } })
  return { db, request, send, get, login, base, upload, readPhoto }
}

test('moderation, sanitised uploads, credential checks and shop boundaries', async (t) => {
  const { request, get, send, login, readPhoto, upload } = await fixture(t)
  await get('/dashboard', '', 401)
  await send('/login', { email: 'owner@demo.test', password: 'incorrect123' }, '', 401)
  const owner = await login('owner')
  const maker = await login('maker')
  const publicData = await get('/catalog')
  assert.equal(publicData.stores[0].email, undefined)
  assert.equal(publicData.products[0].status, undefined)
  assert.equal(publicData.products[0].photo, undefined)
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
  const headers = { cookie, 'content-type': 'image/png' }
  await request('/images', { method: 'POST', headers, body: 'not a photo' }, 415)
  const photo = await upload(cookie)
  assert.equal((await readPhoto(photo.image)).status, 404)
  assert.equal((await readPhoto(photo.image, maker)).status, 404)
  const downloaded = await readPhoto(photo.image, cookie)
  assert.equal(downloaded.headers.get('content-type'), 'image/webp')
  const info = await sharp(await downloaded.arrayBuffer()).metadata()
  assert.equal(info.format, 'webp')
  await send('/listings', { ...product, kind: 'product', image: photo.image, status: 'approved' }, cookie)
  const listing = (await get('/dashboard', cookie)).products[0]
  assert.equal(listing.storeId, dashboard.user.storeId)
  assert.equal(listing.status, 'pending')
  await send('/listings/' + listing.id, { status: 'approved' }, cookie, 403, 'PATCH')
  await send('/listings/' + listing.id, { status: 'approved', revision: listing.revision }, owner, 400, 'PATCH')
  await send(
    '/listings/' + listing.id,
    { status: 'approved', photoApproved: true, revision: listing.revision },
    owner,
    200,
    'PATCH',
  )
  assert.equal((await readPhoto(photo.image)).status, 404)
  await send('/checkout', basket(listing.id), '', 409)
  await send(
    '/stores/' + listing.storeId,
    { status: 'approved', revision: dashboard.stores[0].revision },
    owner,
    200,
    'PATCH',
  )
  assert.equal((await get('/catalog')).products.length, 2)
  assert.equal((await readPhoto(photo.image)).status, 200)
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
  const { db, send, get, login, upload } = await fixture(t, {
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
  const photo = await upload(owner)
  await send('/listings', { ...product, stock: 5, image: photo.image, kind: 'product' }, owner)
  assert.equal((await get('/catalog')).products.length, 0)
  const listing = (await get('/dashboard', owner)).products[0]
  await send(
    '/listings/' + listing.id,
    { status: 'approved', revision: listing.revision, photoApproved: true },
    owner,
    200,
    'PATCH',
  )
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

test('photo limits and quality checks run before publication, preserving cutout alpha and stripping metadata', async (t) => {
  const { login, upload, readPhoto, base } = await fixture(t)
  const maker = await login('maker')
  const flat = (background: string, width = 800, height = 800) =>
    sharp({ create: { width, height, channels: 3, background } })
      .png()
      .toBuffer()
  const valid = await sample()
  await upload('', valid, 401)
  await upload(maker, valid, 415, 'image/gif')
  await upload(maker, Buffer.alloc(12 * 1024 ** 2 + 1), 413)
  assert.match((await upload(maker, await flat('#558888', 799, 900), 422)).error, /800/)
  assert.match((await upload(maker, await flat('#558888', 1601, 800), 422)).error, /twice/)
  assert.match((await upload(maker, await flat('#558888'), 422)).error, /blank/)
  assert.match((await upload(maker, await flat('#000000'), 422)).error, /black/)
  const white = await flat('#ffffff')
  assert.match((await upload(maker, white, 422)).error, /white/)
  const draft = await fetch(base + '/photo-studio', {
    method: 'POST',
    headers: { cookie: maker, 'content-type': 'image/png' },
    body: new Uint8Array(white),
  })
  assert.equal(draft.status, 200)
  const draftInfo = JSON.parse(decodeURIComponent(draft.headers.get('x-photo-metadata')!))
  assert.match(draftInfo.warnings[0], /white/)
  await draft.arrayBuffer()
  const frames = Buffer.alloc(800 * 1600 * 3).fill(255, 800 * 800 * 3)
  const animation = await sharp(frames, { raw: { width: 800, height: 1600, pageHeight: 800, channels: 3 } })
    .webp({ delay: [100, 100] })
    .toBuffer()
  assert.match((await upload(maker, animation, 422, 'image/webp')).error, /Animated/)
  const large = await sharp(valid).resize(2400, 1800).withMetadata({ orientation: 6 }).jpeg().toBuffer()
  const photo = await upload(maker, large, 201, 'image/jpeg')
  const downloaded = await readPhoto(photo.image, maker)
  const output = await downloaded.arrayBuffer()
  assert.equal(output.byteLength, photo.metadata.bytes)
  assert.ok(output.byteLength <= 1024 ** 2)
  const info = await sharp(output).metadata()
  assert.equal(info.width, 1500)
  assert.equal(info.height, 2000)
  assert.equal(info.exif, undefined)
  assert.equal(info.icc, undefined)
  assert.equal(info.format, 'webp')
  assert.equal(photo.metadata.width, info.width)
  const transparent = await sharp(valid).ensureAlpha(0.8).png().toBuffer()
  const cutout = await upload(maker, transparent)
  const cutoutData = await (await readPhoto(cutout.image, maker)).arrayBuffer()
  assert.equal((await sharp(cutoutData).metadata()).hasAlpha, true)
  const empty = await sharp(valid).ensureAlpha(0).png().toBuffer()
  await upload(maker, empty, 422)
  const blurry = await sharp(valid).blur(12).webp().toBuffer()
  const soft = await upload(maker, blurry, 201, 'image/webp')
  assert.match(soft.metadata.warnings.join(' '), /focus/)
  assert.ok(soft.metadata.brightness > 0 && soft.metadata.contrast > 0)
})

test('photo decisions require ownership, explicit sign-off and current revision, with private history and scoped receipt photos', async (t) => {
  const { login, send, get, upload, readPhoto } = await fixture(t)
  const maker = await login('maker')
  const other = await login('maker2')
  const owner = await login('owner')
  const original = await upload(maker)
  const base = { ...product, kind: 'product', name: 'Copper tote' }
  await send('/listings', base, maker, 400)
  await send('/listings', { ...base, image: '/images/arbitrary.webp' }, maker, 400)
  await send('/listings', { ...base, image: original.image }, other, 400)
  await send(
    '/listings',
    { ...base, image: original.image, status: 'approved', photo: { status: 'approved' } },
    maker,
  )
  const current = async () =>
    (await get('/dashboard', maker)).products.find((p: { name: string }) => p.name === base.name)
  const listing = await current()
  const url = '/listings/' + listing.id
  const patch = (data: object, status = 200, account = owner) => send(url, data, account, status, 'PATCH')
  assert.equal(listing.status, 'pending')
  assert.equal(listing.photo.status, 'pending')
  assert.deepEqual(listing.photo.metadata, original.metadata)
  assert.equal((await readPhoto(original.image, owner)).status, 200)
  assert.equal((await readPhoto(original.image, other)).status, 404)
  await patch({ revision: 1, status: 'approved' }, 400)
  await patch({ revision: 1, status: 'approved', photoApproved: true }, 403, maker)
  await patch({ revision: 1, status: 'rejected', photoRejected: true, comment: '   ' }, 400)
  await send(url + '/comments', { revision: 1, comment: 'Test' }, maker, 403)
  await send(url + '/comments', { revision: 1, comment: ' ' }, owner, 400)
  await send(url + '/comments', { revision: 1, comment: 'Please check the background.' }, owner)
  assert.equal((await current()).status, 'pending')
  await patch({ revision: 1, status: 'approved', photoApproved: true }, 409)
  await patch({ revision: 2, status: 'rejected', photoRejected: true, comment: 'Use a neutral background.' })
  const rejected = await current()
  assert.equal(rejected.photo.status, 'rejected')
  assert.equal(rejected.photo.comments.length, 2)
  assert.equal(rejected.photo.comments[0].message, 'Use a neutral background.')
  assert.equal(rejected.photo.comments[0].revision, 2)
  assert.equal(rejected.photo.comments[1].action, 'comment')
  assert.equal(JSON.stringify(await get('/dashboard', other)).includes('neutral background'), false)
  await patch({ revision: 3, status: 'pending' }, 409, maker)
  await send(url, { ...rejected, kind: 'product' }, maker, 409, 'PUT')
  const second = await upload(maker)
  await send(url, { ...rejected, kind: 'product', image: second.image }, maker, 200, 'PUT')
  const changed = await current()
  assert.equal(changed.photo.status, 'pending')
  assert.equal(changed.photo.comments[0].image, original.image)
  await patch({ revision: 4, status: 'approved' }, 400)
  await patch({ revision: 4, status: 'approved', photoApproved: true, comment: 'Clear details.' })
  const visible = JSON.stringify(await get('/catalog'))
  assert.ok(visible.includes(second.image))
  assert.ok(
    !visible.includes('Clear details') && !visible.includes(original.image) && !visible.includes('"photo":'),
  )
  assert.equal((await readPhoto(original.image)).status, 404)
  assert.equal((await readPhoto(second.image)).status, 200)
  await send(url + '/comments', { revision: 5, comment: 'Looking good.' }, owner)
  assert.equal((await current()).status, 'approved')
  const { data: checkout } = await send('/checkout', basket(listing.id))
  const third = await upload(owner)
  const before = await current()
  await send(url, { ...before, kind: 'product', image: third.image }, owner, 200, 'PUT')
  assert.equal((await current()).photo.status, 'pending')
  assert.equal((await current()).status, 'pending')
  assert.equal((await readPhoto(third.image)).status, 404)
  assert.equal((await readPhoto(third.image, maker)).status, 200)
  assert.equal((await readPhoto(second.image)).status, 404)
  const receipt = await get('/orders/' + checkout.orderId + '?token=' + checkout.token)
  const signed = receipt.items[0].image
  assert.ok(signed.startsWith(second.image + '?'))
  assert.ok(!signed.includes(checkout.token) && !JSON.stringify(receipt).includes('Looking good.'))
  assert.equal((await readPhoto(signed)).status, 200)
  assert.equal((await readPhoto(signed.replace(second.image, third.image))).status, 404)
  assert.equal((await readPhoto(signed.replace(checkout.orderId, randomUUID()))).status, 404)
  assert.equal((await readPhoto(signed.slice(0, -2) + 'xx')).status, 404)
  await patch({ revision: before.revision + 1, status: 'approved' }, 400)
})
