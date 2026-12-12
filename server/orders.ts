import { randomUUID } from 'node:crypto'
import type { Express, RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import type { CheckoutResponse, Mode, Order, OrderItem } from '../shared/types.ts'
import type { Database, Query } from './database.ts'
import type { createIntention, verifyCallback, CallbackResult } from './paymob.ts'
import { check, currentUser, digest, HttpError, receiptSignature } from './security.ts'

export type Payments = {
  createIntention: typeof createIntention
  verifyCallback: typeof verifyCallback
}

const checkout = z.object({
  idempotencyKey: z.string().uuid(),
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(150),
        quantity: z.number().int().min(1).max(99),
        expectedPrice: z.number().int().positive().optional(),
        expectedStartsAt: z.string().datetime({ offset: true }).optional(),
      }),
    )
    .min(1)
    .max(50),
  customer: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    phone: z
      .string()
      .trim()
      .min(8)
      .max(20)
      .regex(/^\+?[0-9 ()-]+$/)
      .refine((v) => v.replace(/\D/g, '').length >= 8, 'Check your phone number.'),
    city: z.string().trim().max(100),
    address: z.string().trim().max(300),
  }),
})

type StoredOrder = Pick<Order, 'id' | 'mode' | 'status' | 'total'> & {
  payload_digest: string
  redirect_url: string | null
}
const receiptKey = (order: string, key: string) => digest('receipt:' + order + ':' + key)

async function reserve(db: Database, input: z.infer<typeof checkout>, mode: 'demo' | 'paymob') {
  const { idempotencyKey, customer, items } = input
  items.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  check(new Set(items.map((item) => item.id)).size === items.length, 400, 'Combine duplicate items.')
  const fingerprint = digest(JSON.stringify([customer, items]))
  const id = randomUUID()
  return db.transaction(async (query) => {
    // A concurrent duplicate waits for the first transaction to commit or roll back.
    const created = await query(
      `INSERT INTO orders(id, key_digest, payload_digest, token_digest,
      customer, total, mode, status) VALUES ($1,$2,$3,$4,$5,1,$6,$7)
      ON CONFLICT (key_digest) DO NOTHING RETURNING id`,
      [
        id,
        digest(idempotencyKey),
        fingerprint,
        digest(receiptKey(id, idempotencyKey)),
        JSON.stringify(customer),
        mode,
        mode === 'demo' ? 'paid' : 'pending',
      ],
    )
    if (!created.length) {
      const [prior] = await query<StoredOrder>(
        `SELECT id,status,total,mode,payload_digest,redirect_url FROM orders
        WHERE key_digest=$1`,
        [digest(idempotencyKey)],
      )
      check(prior && prior.payload_digest === fingerprint, 409, 'Your bag changed. Start a new checkout.')
      check(prior.status !== 'pending' || prior.redirect_url, 409, 'Checkout in progress. Try again shortly.')
      check(['pending', 'paid'].includes(prior.status), 409, 'Checkout closed. Start a new checkout.')
      return { ...prior, fresh: false }
    }

    let total = 0
    for (const { id: listingId, quantity, expectedPrice, expectedStartsAt } of items) {
      // Lock in stable ID order. The database price, availability and merchant approval are authoritative.
      const [line] = await query<OrderItem>(
        `SELECT l.id, l.price, l.kind, l.name, l.image, l.store_id AS "storeId",
        l.starts_at AS "startsAt", l.location, l.maps_url AS "mapsUrl"
        FROM listings l JOIN stores s ON s.id=l.store_id
        WHERE l.id=$1 AND l.stock >= $2 AND l.status='approved' AND s.status='approved'
          AND (l.starts_at IS NULL OR l.starts_at>now()) FOR UPDATE OF l FOR SHARE OF s`,
        [listingId, quantity],
      )
      check(line, 409, 'An item or seat is no longer available in that quantity. Please update your bag.')
      check(
        expectedPrice === undefined || expectedPrice === line.price,
        409,
        'A price changed. Review the updated total before continuing.',
      )
      check(
        !expectedStartsAt || Date.parse(expectedStartsAt) === new Date(line.startsAt!).getTime(),
        409,
        'The workshop was rescheduled. Check the new time before continuing.',
      )
      if (line.kind === 'product') {
        check(
          customer.city.length >= 2 && customer.address.length >= 5,
          400,
          'Enter your delivery city and address.',
        )
      }
      total += quantity * line.price
      check(total <= 10_000_000, 400, 'Please split this order into smaller purchases.')
      await query('UPDATE listings SET stock=stock-$2,revision=revision+1 WHERE id=$1', [listingId, quantity])
      const workshop =
        line.kind === 'workshop'
          ? JSON.stringify({ startsAt: line.startsAt, location: line.location, mapsUrl: line.mapsUrl })
          : null
      await query(
        `INSERT INTO order_items(order_id, listing_id, store_id, name, image, kind, price, quantity, workshop)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [id, listingId, line.storeId, line.name, line.image, line.kind, line.price, quantity, workshop],
      )
    }
    await query('UPDATE orders SET total=$1 WHERE id=$2', [total, id])
    return { id, mode, total, status: mode === 'demo' ? 'paid' : 'pending', redirect_url: null, fresh: true }
  })
}

// Call only while holding the order lock, with an order still pending.
async function release(query: Query, orderId: string, status: Order['status']) {
  await query('UPDATE orders SET status=$1, redirect_url=NULL WHERE id=$2', [status, orderId])
  const lines = await query<{ listing_id: string; quantity: number }>(
    'SELECT listing_id, quantity FROM order_items WHERE order_id=$1 ORDER BY listing_id',
    [orderId],
  )
  for (const line of lines) {
    await query('UPDATE listings SET stock=stock+$1,revision=revision+1 WHERE id=$2', [
      line.quantity,
      line.listing_id,
    ])
  }
}

export async function expireReservations(db: Database) {
  await db.transaction(async (query) => {
    const overdue = await query<{
      id: string
    }>(`SELECT id FROM orders WHERE status='pending' AND expires_at<=now()
      ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED`)
    for (const order of overdue) await release(query, order.id, 'expired')
  })
}

export async function processPayment(db: Database, event: CallbackResult) {
  await db.transaction(async (query) => {
    const [order] = await query<StoredOrder & { late: boolean; transaction_id: string | null }>(
      `SELECT id, total, status, transaction_id, expires_at<=now() AS late
        FROM orders WHERE provider_id=$1 AND mode='paymob' FOR UPDATE`,
      [event.paymobOrderId],
    )
    check(order, 409, 'Unrecognized payment order.')
    check(event.currency === 'EGP' && order.total * 100 === event.amountCents, 400, 'Payment amount mismatch.')
    const inserted = await query(
      `INSERT INTO payment_events(order_id,transaction_id,outcome,amount_cents,currency)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING order_id`,
      [order.id, event.transactionId, event.outcome, event.amountCents, event.currency],
    )
    if (!inserted.length || event.outcome === 'pending') return

    if (order.status === 'pending' && order.late) {
      await release(query, order.id, 'expired')
      order.status = 'expired'
    }
    if (event.outcome === 'failed') {
      if (order.status === 'pending') await release(query, order.id, 'failed')
      return
    }
    let next: Order['status'] = event.outcome
    if (event.outcome === 'paid' && order.status !== 'pending') {
      if (order.transaction_id === event.transactionId) return
      // Never auto-fulfill after a release or duplicate charge.
      next = 'review'
    }
    if (event.outcome === 'refunded' || event.outcome === 'voided') {
      if (order.status === 'pending') return release(query, order.id, next)
      if (order.status !== 'paid') next = 'review'
      // A previously shipped item is not automatically placed back in stock.
    }
    await query('UPDATE orders SET status=$1, transaction_id=$2, redirect_url=NULL WHERE id=$3', [
      next,
      event.transactionId,
      order.id,
    ])
  })
}

type OrderRow = OrderItem & {
  orderId: string
  status: Order['status']
  mode: Order['mode']
  createdAt: string
  customer: Order['customer']
  workshop: Pick<OrderItem, 'startsAt' | 'location' | 'mapsUrl'> | null
  provider_id: string | null
  transaction_id: string | null
}
export async function readOrders(
  query: Query,
  scope: { storeId: string | null } | { id: string; token: string },
) {
  const guest = 'token' in scope
  const admin = !guest && !scope.storeId
  const clause = guest
    ? 'o.id=$1 AND o.token_digest=$2'
    : scope.storeId
      ? "i.store_id=$1 AND o.status='paid'"
      : 'TRUE'
  const rows = await query<OrderRow>(
    `SELECT o.id AS "orderId", o.created_at AS "createdAt",o.status,o.mode,
    o.customer, i.listing_id AS id, i.store_id AS "storeId", i.name, i.image, i.kind, i.price, i.quantity, i.fulfillment, i.workshop
    ${admin ? ',o.provider_id,o.transaction_id' : ''}
    FROM orders o JOIN order_items i ON o.id=i.order_id WHERE ${clause} ORDER BY o.created_at DESC, i.listing_id`,
    guest ? [scope.id, digest(scope.token)] : scope.storeId ? [scope.storeId] : [],
  )
  const orders = new Map<string, Order>()
  for (const {
    orderId,
    createdAt,
    customer,
    status,
    mode,
    workshop,
    provider_id,
    transaction_id,
    ...item
  } of rows) {
    let order = orders.get(orderId)
    if (!order) {
      order = { id: orderId, createdAt, customer, status, mode, total: 0, items: [] }
      if (admin && provider_id) order.paymobOrderId = provider_id
      if (admin && transaction_id) order.transactionId = transaction_id
      orders.set(orderId, order)
    }
    order.items.push({ ...item, ...workshop })
    order.total += item.price * item.quantity
  }
  // Don't disclose a shipping address to sellers whose portion is entirely workshops.
  if (!guest && scope.storeId) {
    for (const order of orders.values()) {
      if (order.items.every((item) => item.kind === 'workshop'))
        order.customer = { ...order.customer, address: '', city: '' }
    }
  }
  return [...orders.values()]
}

export function installOrders(
  app: Express,
  db: Database,
  auth: RequestHandler,
  payments: Payments,
  mode: Mode,
  origin: string,
) {
  app.post(
    '/api/checkout',
    rateLimit({
      windowMs: 60_000,
      limit: 15,
      message: { error: 'Too many checkout attempts. Try again in one minute.' },
    }),
    async (req, res) => {
      check(mode !== 'disabled', 503, 'Online payments are not yet available.')
      const input = checkout.parse(req.body)
      const order = await reserve(db, input, mode)
      const response: CheckoutResponse = {
        orderId: order.id,
        token: receiptKey(order.id, input.idempotencyKey),
        redirectUrl: order.redirect_url,
        mode: order.mode,
      }
      if (order.fresh && order.mode === 'paymob') {
        try {
          const payment = await payments.createIntention({
            orderId: order.id,
            amountCents: order.total * 100,
            customer: input.customer,
            notificationUrl: origin + '/api/paymob/callback',
            returnUrl: origin + '/order/' + order.id,
          })
          const linked = await db.query(
            `UPDATE orders SET provider_id=$1, redirect_url=$2
          WHERE id=$3 AND status='pending' RETURNING id`,
            [payment.paymobOrderId, payment.checkoutUrl, order.id],
          )
          if (!linked.length) throw new Error('Hold expired.')
          response.redirectUrl = payment.checkoutUrl
        } catch {
          await db.transaction(async (query) => {
            const rows = await query("SELECT id FROM orders WHERE id=$1 AND status='pending' FOR UPDATE", [
              order.id,
            ])
            if (rows.length) await release(query, order.id, 'failed')
          })
          throw new HttpError(502, 'Could not start payment. Please try again.')
        }
      }
      res.json(response)
    },
  )

  app.post('/api/paymob/callback', async (req, res) => {
    check(mode === 'paymob', 404, 'Payment processing unavailable.')
    let event: CallbackResult
    try {
      event = payments.verifyCallback(req.body, req.query.hmac)
    } catch {
      throw new HttpError(400, 'Invalid payment notification.')
    }
    await processPayment(db, event)
    res.json({ ok: true })
  })

  app.get('/api/orders/:id', async (req, res) => {
    const token = req.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] ?? req.query.token
    check(typeof token === 'string' && token.length === 64, 404, 'Order not found.')
    const [order] = await readOrders(db.query, { id: req.params.id, token })
    check(order, 404, 'Order not found.')
    for (const item of order.items) {
      if (!item.image.startsWith('/api/images/')) continue
      const access = receiptSignature(order.id, item.image, digest(token))
      item.image += '?' + new URLSearchParams({ order: order.id, access })
    }
    res.json(order)
  })

  app.patch('/api/orders/:id/items/:listingId', auth, async (req, res) => {
    const { fulfillment } = z
      .object({ fulfillment: z.enum(['processing', 'shipped', 'completed']) })
      .parse(req.body)
    const user = currentUser(res)
    const changed = await db.query(
      `UPDATE order_items i SET fulfillment=$1 FROM orders o
      WHERE i.order_id=o.id AND o.id=$2 AND o.status='paid' AND i.listing_id=$3
      AND ($4::text IS NULL OR i.store_id=$4) AND (i.kind='product' OR $1 <> 'shipped') RETURNING i.order_id`,
      [fulfillment, req.params.id, req.params.listingId, user.storeId],
    )
    check(changed.length, 409, 'This item is unavailable for that fulfillment step.')
    res.json({ ok: true })
  })
}
