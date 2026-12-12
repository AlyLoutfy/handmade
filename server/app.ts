import { randomUUID } from 'node:crypto'
import express, { type ErrorRequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import type { Catalog, Mode } from '../shared/types.ts'
import { schema, type Database } from './database.ts'
import { catalog, installListings, saveListing, storeFields } from './listings.ts'
import { installOrders, readOrders, type Payments } from './orders.ts'
import { check, currentUser, encodePassword, HttpError, matchesPassword, sessions } from './security.ts'
import { installStudio } from './studio.ts'

type Seed = Pick<Catalog, 'products' | 'workshops' | 'stores'>
type Options = {
  db: Database
  mode: Mode
  seed?: Seed
  origin: string
  payments: Payments
  adminEmail?: string
  adminPassword?: string
  proxyHops?: number
}
const email = z.string().trim().toLowerCase().email().max(254)
const password = z.string().min(10).max(128)
const ok = { ok: true }

async function initialize({ db, seed, adminEmail, adminPassword }: Options) {
  await db.transaction(async (query) => {
    // Serialize startup for multiple application processes on the same database.
    if (!seed) await query('SELECT pg_advisory_xact_lock(690137)')
    for (const statement of schema) await query(statement)
    // Only exact fixture images are pre-reviewed. Previously uploaded files
    // predate the image checks and must be replaced before publication.
    if ((await query('SELECT id FROM listings WHERE photo_status IS NULL LIMIT 1')).length) {
      if (seed) {
        for (const item of [...seed.products, ...seed.workshops]) {
          await query(
            "UPDATE listings SET photo_status='approved' WHERE id=$1 AND image=$2 AND photo_status IS NULL",
            [item.id, item.image],
          )
        }
      }
      await query(`INSERT INTO photo_comments(id,listing_id,image,revision,actor_id,action,message)
        SELECT gen_random_uuid()::text,l.id,l.image,l.revision,(SELECT id FROM accounts WHERE role='admin' LIMIT 1),
          'rejected','This photo predates the upload checks. Upload it again so we can check and review it.'
        FROM listings l WHERE l.photo_status IS NULL`)
      await query(`UPDATE listings SET photo_status='rejected', revision=revision+1,
        status=CASE WHEN status='archived' THEN status ELSE 'rejected' END WHERE photo_status IS NULL`)
    }
    await query('ALTER TABLE listings ALTER COLUMN photo_status SET NOT NULL')
    if ((await query("SELECT id FROM accounts WHERE role='admin' LIMIT 1")).length) return
    if (!seed && (!email.safeParse(adminEmail).success || !password.min(14).safeParse(adminPassword).success)) {
      throw new Error('First start requires ADMIN_EMAIL and ADMIN_PASSWORD (14–128 characters).')
    }

    const adminHash = await encodePassword(seed ? 'handmade-demo' : adminPassword!)
    await query(
      "INSERT INTO accounts(id,name,email,password_hash,role) VALUES ($1,'Marketplace owner',$2,$3,'admin')",
      [randomUUID(), seed ? 'owner@demo.test' : email.parse(adminEmail), adminHash],
    )
    if (!seed) return
    for (const [index, store] of seed.stores.entries()) {
      await query("INSERT INTO stores(id,name,description,city,status) VALUES ($1,$2,$3,$4,'approved')", [
        store.id,
        store.name,
        store.description,
        store.city,
      ])
      await query(
        `INSERT INTO accounts(id,name,email,password_hash,role,store_id)
        VALUES ($1,$2,$3,$4,'seller',$5)`,
        [randomUUID(), store.name, 'maker' + (index ? index + 1 : '') + '@demo.test', adminHash, store.id],
      )
    }
    for (const item of [...seed.products, ...seed.workshops]) {
      await saveListing(query, item.id, item.storeId, item, 'approved', 'approved')
    }
  })
}

export async function createApp(options: Options) {
  const { db, mode, origin, payments, proxyHops = 0 } = options
  const demo = Boolean(options.seed)
  check(demo === (mode === 'demo'), 500, 'Invalid demo configuration.')
  await initialize(options)
  const app = express()
  app.disable('x-powered-by')
  if (proxyHops) app.set('trust proxy', proxyHops)
  const session = sessions(db.query, origin.startsWith('https://'))
  const flags = { demo, mode }

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    })
    if (!demo) {
      res.set(
        'Content-Security-Policy',
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
      )
    }
    next()
  })
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) && req.path !== '/paymob/callback') {
      const sender = req.get('origin')
      const local = demo && sender && /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(sender)
      check(!sender || sender === origin || local, 403, 'Invalid site origin.')
      check(
        req.is('application/json') || ['/images', '/photo-studio'].includes(req.path),
        415,
        'Send a JSON request.',
      )
    }
    next()
  })
  app.use('/api', express.json({ limit: '96kb' }))
  app.get('/api/health', async (_req, res) => {
    await db.query('SELECT 1')
    res.json(ok)
  })
  app.get('/api/catalog', async (_req, res) => {
    const published = await catalog(db.query, 'public')
    // PGlite can give multiple initial listings the same creation timestamp.
    // Keep the art-directed demo in its original order, followed by new work.
    if (options.seed) {
      const order = new Map(options.seed.products.map((p, i) => [p.id, i]))
      published.products.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity))
    }
    res.json({ ...published, ...flags })
  })

  const authLimit = rateLimit({
    windowMs: 15 * 60_000,
    limit: 25,
    skipSuccessfulRequests: true,
    message: { error: 'Too many failed sign-ins. Please try again in 15 minutes.' },
  })
  const signupLimit = rateLimit({
    windowMs: 60 * 60_000,
    limit: 10,
    message: { error: 'Too many shop applications. Please try again later.' },
  })
  app.post('/api/signup', signupLimit, async (req, res) => {
    const form = z.object({ ...storeFields, storeName: storeFields.name, email, password }).parse(req.body)
    const accountId = randomUUID()
    const storeId = randomUUID()
    const hash = await encodePassword(form.password)
    await db.transaction(async (query) => {
      await query("INSERT INTO stores(id,name,description,city,status) VALUES($1,$2,$3,$4,'pending')", [
        storeId,
        form.storeName,
        form.description,
        form.city,
      ])
      const inserted = await query(
        `INSERT INTO accounts(id,name,email,password_hash,role,store_id)
        VALUES ($1,$2,$3,$4,'seller',$5) ON CONFLICT (email) DO NOTHING RETURNING id`,
        [accountId, form.name, form.email, hash, storeId],
      )
      check(inserted.length, 409, 'An account already uses this email.')
    })
    await session.create(accountId, req, res)
    res.status(201).json(ok)
  })
  app.post('/api/login', authLimit, async (req, res) => {
    const form = z.object({ email, password }).parse(req.body)
    const [account] = await db.query<{ id: string; password_hash: string }>(
      'SELECT id,password_hash FROM accounts WHERE email=$1',
      [form.email],
    )
    const valid = await matchesPassword(form.password, account?.password_hash)
    check(account && valid, 401, 'Incorrect email or password.')
    await session.create(account.id, req, res)
    res.json(ok)
  })
  app.post('/api/logout', async (req, res) => {
    await session.destroy(req, res)
    res.json(ok)
  })
  app.get('/api/dashboard', session.authenticate, async (_req, res) => {
    const user = currentUser(res)
    const listings = await catalog(db.query, user.role === 'admin' ? 'admin' : { storeId: user.storeId! })
    const orders = await readOrders(db.query, { storeId: user.storeId })
    res.json({ user, ...listings, orders, ...flags })
  })
  installListings(app, db, session)
  installStudio(app, session.authenticate)
  installOrders(app, db, session.authenticate, payments, mode, origin)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Unknown endpoint.' })
  })
  const errors: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message })
    } else if (err instanceof z.ZodError) {
      const issue = err.issues[0]!
      res.status(400).json({ error: [issue.path.join('.'), issue.message].filter(Boolean).join(' — ') })
    } else if (err.type === 'entity.too.large') {
      res.status(413).json({ error: 'Your upload is too large. Choose a photo up to 12 MiB.' })
    } else if (err.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON.' })
    } else {
      console.error('API error', err.code ?? err.name)
      res.status(500).json({ error: 'Something went wrong. Please try again.' })
    }
  }
  app.use('/api', errors)
  return app
}
