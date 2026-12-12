import { randomUUID } from 'node:crypto'
import express, { type Express, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import sharp from 'sharp'
import { z } from 'zod'
import type { ListingStatus, Product, Store, Workshop } from '../shared/types.ts'
import type { Database, Query } from './database.ts'
import { check, currentUser, HttpError } from './security.ts'

export const storeFields = {
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(5).max(2500),
  city: z.string().trim().min(2).max(100),
}
const revision = z.number().int().positive()
const stale = 'This record changed. Refresh your workspace before trying again.'
const imagePattern = /^\/(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png|webp|avif)$/i
const uploadPattern = /^\/api\/images\/([a-f0-9-]{36})$/
const fields = {
  name: storeFields.name,
  description: storeFields.description,
  price: z.number().int().min(1).max(1_000_000),
  stock: z.number().int().min(0).max(10_000),
  image: z
    .string()
    .max(400)
    .refine(
      (image) => uploadPattern.test(image) || (imagePattern.test(image) && !image.startsWith('/api/')),
      'Upload a photo.',
    ),
  storeId: z.string().min(1).max(150).optional(),
}

const listingForm = z.discriminatedUnion('kind', [
  z.object({ ...fields, kind: z.literal('product'), category: z.string().trim().min(2).max(60) }),
  z.object({
    ...fields,
    kind: z.literal('workshop'),
    startsAt: z
      .string()
      .datetime({ offset: true })
      .refine((iso) => Date.parse(iso) > Date.now(), 'Choose a future date.'),
    location: z.string().trim().min(2).max(250),
    mapsUrl: z
      .string()
      .trim()
      .max(2048)
      .url()
      .refine((value) => {
        if (!URL.canParse(value)) return false
        const u = new URL(value)
        if (u.protocol !== 'https:' || u.username || u.password || u.port) return false
        if (['maps.app.goo.gl', 'maps.google.com', 'maps.google.com.eg'].includes(u.hostname)) {
          return u.pathname.length > 1 || u.search.length > 1
        }
        return (
          ['goo.gl', 'google.com', 'www.google.com', 'google.com.eg', 'www.google.com.eg'].includes(
            u.hostname,
          ) && /^\/maps(?:\/|$)/.test(u.pathname)
        )
      }, 'Use a Google Maps link.'),
  }),
])

export async function saveListing(
  query: Query,
  id: string,
  storeId: string,
  item: Product | Workshop,
  status: ListingStatus,
  update = false,
) {
  const values = [
    id,
    storeId,
    'category' in item ? 'product' : 'workshop',
    item.name,
    item.description,
    item.price,
    item.stock,
    item.image,
    'category' in item ? item.category : null,
    'startsAt' in item ? item.startsAt : null,
    'location' in item ? item.location : null,
    'mapsUrl' in item ? item.mapsUrl : null,
    status,
  ]
  if (update) {
    const changed = await query(
      `UPDATE listings SET name=$4,description=$5,price=$6,stock=$7,image=$8,
      category=$9,starts_at=$10,location=$11,maps_url=$12,status=$13,revision=revision+1
      WHERE id=$1 AND store_id=$2 AND kind=$3 RETURNING id`,
      values,
    )
    check(changed.length, 409, 'Listing type and owner cannot be changed.')
  } else {
    await query(
      `INSERT INTO listings
      (id,store_id,kind,name,description,price,stock,image,category,starts_at,location,maps_url,status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      values,
    )
  }
}

/** No email, moderation metadata, hidden shops or expired workshops in the public response. */
export async function catalog(query: Query, scope: 'public' | 'admin' | { storeId: string }) {
  const storefront = scope === 'public'
  const args = typeof scope === 'object' ? [scope.storeId] : []
  const storeFilter = storefront ? "s.status='approved'" : args.length ? 's.id=$1' : 'TRUE'
  const stores = await query<Store>(
    `SELECT s.id,s.name,s.city,s.description
    ${storefront ? '' : ", s.status, s.revision, coalesce(a.email,'') AS email"} FROM stores s
    ${storefront ? '' : 'LEFT JOIN accounts a ON a.store_id=s.id'} WHERE ${storeFilter} ORDER BY s.created_at`,
    args,
  )
  const rows = await query<Product & Workshop & { kind: string }>(
    `SELECT l.id,l.store_id AS "storeId",
    l.name,l.description,l.price,l.stock,l.image,l.category,l.starts_at AS "startsAt",l.location,
    l.maps_url AS "mapsUrl",l.kind${storefront ? '' : ',l.status,l.revision'}
    FROM listings l JOIN stores s ON s.id=l.store_id WHERE ${storeFilter}
    ${storefront ? "AND l.status='approved' AND (l.starts_at IS NULL OR l.starts_at>now())" : ''}
    ORDER BY l.starts_at ASC NULLS LAST, l.created_at ASC`,
    args,
  )
  const products: Product[] = []
  const workshops: Workshop[] = []
  for (const { kind, category, location, startsAt, mapsUrl, ...listing } of rows) {
    if (kind === 'workshop') workshops.push({ ...listing, startsAt, location, mapsUrl })
    else products.push({ ...listing, category })
  }
  return { stores, products, workshops }
}

export function installListings(app: Express, db: Database, auth: RequestHandler) {
  app.post(
    '/api/images',
    auth,
    rateLimit({
      windowMs: 15 * 60_000,
      limit: 50,
      message: { error: 'Upload limit reached. Please try again in 15 minutes.' },
    }),
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '8mb' }),
    async (req, res) => {
      check(Buffer.isBuffer(req.body), 415, 'Upload a JPEG, PNG or WebP photo.')
      const id = randomUUID()
      let photo: Buffer
      try {
        const input = sharp(req.body, { limitInputPixels: 32_000_000, failOn: 'error' })
        const metadata = await input.metadata()
        check(['jpeg', 'png', 'webp'].includes(metadata.format), 415, 'Unsupported image.')
        photo = await input
          .rotate()
          .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 85 })
          .toBuffer()
      } catch {
        throw new HttpError(415, 'Use a valid JPEG, PNG or WebP photo under 32 megapixels.')
      }
      await db.query('INSERT INTO images(id,account_id,data) VALUES($1,$2,$3)', [
        id,
        currentUser(res).id,
        photo,
      ])
      res.status(201).json({ image: '/api/images/' + id })
    },
  )

  app.get('/api/images/:id', async (req, res) => {
    const [image] = await db.query<{ data: Uint8Array }>('SELECT data FROM images WHERE id=$1', [req.params.id])
    check(image, 404, 'Image not found.')
    res
      .set('Cache-Control', 'public,max-age=31536000,immutable')
      .type('image/webp')
      .send(Buffer.from(image.data))
  })

  const write: RequestHandler = async (req, res) => {
    const user = currentUser(res)
    const form = listingForm.parse(req.body)
    const id = typeof req.params.id === 'string' ? req.params.id : null
    await db.transaction(async (query) => {
      const [existing] = id
        ? await query<{ store_id: string; status: ListingStatus; image: string; revision: number }>(
            'SELECT store_id,status,image,revision FROM listings WHERE id=$1 FOR UPDATE',
            [id],
          )
        : []
      check(!id || existing, 404, 'Listing not found.')
      const owner = existing?.store_id ?? user.storeId ?? form.storeId
      check(owner, 400, 'Choose a shop first.')
      check(!user.storeId || user.storeId === owner, 403, 'This listing is in a different shop.')
      if (existing) check(existing.revision === revision.parse(req.body.revision), 409, stale)
      check((await query('SELECT id FROM stores WHERE id=$1', [owner])).length, 404, 'Shop not found.')
      const upload = uploadPattern.exec(form.image)
      if (upload && form.image !== existing?.image) {
        const [image] = await query('SELECT id FROM images WHERE id=$1 AND account_id=$2', [upload[1], user.id])
        check(image, 400, 'Please upload your photo again.')
      }
      const key = id ?? randomUUID()
      await saveListing(
        query,
        key,
        owner,
        { ...form, id: key, storeId: owner },
        user.role === 'admin' ? (existing?.status ?? 'approved') : 'pending',
        Boolean(id),
      )
    })
    res.json({ ok: true })
  }
  app.post('/api/listings', auth, write)
  app.put('/api/listings/:id', auth, write)
  app.patch('/api/listings/:id', auth, async (req, res) => {
    const { status } = z
      .object({ status: z.enum(['approved', 'rejected', 'archived', 'pending']) })
      .parse(req.body)
    const user = currentUser(res)
    check(user.role === 'admin' || ['archived', 'pending'].includes(status), 403, 'Owner approval required.')
    const changed = await db.query(
      `UPDATE listings SET status=$1,revision=revision+1 WHERE id=$2
      AND ($3::text IS NULL OR store_id=$3) AND revision=$4 RETURNING id`,
      [status, req.params.id, user.storeId, revision.parse(req.body.revision)],
    )
    check(changed.length, 409, stale)
    res.json({ ok: true })
  })

  app.put('/api/stores/:id', auth, async (req, res) => {
    const user = currentUser(res)
    check(user.role === 'admin' || user.storeId === req.params.id, 403, 'This is a different shop.')
    const store = z.object({ ...storeFields, revision }).parse(req.body)
    const changed = await db.query(
      `UPDATE stores SET name=$1,description=$2,city=$3,revision=revision+1,
      status=CASE WHEN status='suspended' OR $4 THEN status ELSE 'pending' END WHERE id=$5 AND revision=$6 RETURNING id`,
      [store.name, store.description, store.city, user.role === 'admin', req.params.id, store.revision],
    )
    check(changed.length, 409, stale)
    res.json({ ok: true })
  })

  app.patch('/api/stores/:id', auth, async (req, res) => {
    check(currentUser(res).role === 'admin', 403, 'Owner approval required.')
    const { status } = z.object({ status: z.enum(['approved', 'pending', 'suspended']) }).parse(req.body)
    const changed = await db.query(
      'UPDATE stores SET status=$1,revision=revision+1 WHERE id=$2 AND revision=$3 RETURNING id',
      [status, req.params.id, revision.parse(req.body.revision)],
    )
    check(changed.length, 409, stale)
    res.json({ ok: true })
  })
}
