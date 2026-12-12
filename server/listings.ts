import { randomUUID, timingSafeEqual } from 'node:crypto'
import express, { type Express, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { PHOTO_LIMITS, PHOTO_TYPES } from '../shared/photos.ts'
import type { ListingStatus, PhotoReview, Product, Store, Workshop } from '../shared/types.ts'
import type { Database, Query } from './database.ts'
import { preparePhoto } from './photos.ts'
import { check, currentUser, receiptSignature, type sessions } from './security.ts'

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
  photoStatus: PhotoReview['status'],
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
    photoStatus,
  ]
  if (update) {
    const changed = await query(
      `UPDATE listings SET name=$4,description=$5,price=$6,stock=$7,image=$8,
      category=$9,starts_at=$10,location=$11,maps_url=$12,status=$13,photo_status=$14,revision=revision+1
      WHERE id=$1 AND store_id=$2 AND kind=$3 RETURNING id`,
      values,
    )
    check(changed.length, 409, 'Listing type and owner cannot be changed.')
  } else {
    await query(
      `INSERT INTO listings
      (id,store_id,kind,name,description,price,stock,image,category,starts_at,location,maps_url,status,photo_status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      values,
    )
  }
}

const moderationColumns = `, l.status, l.revision, jsonb_build_object(
    'status', l.photo_status,
    'metadata', (SELECT metadata FROM images WHERE id = substring(l.image FROM '^/api/images/(.*)$')),
    'comments', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'image', c.image, 'revision', c.revision, 'createdAt', c.created_at,
      'action', c.action, 'message', c.message) ORDER BY c.revision DESC)
      FROM photo_comments c WHERE c.listing_id=l.id), '[]'::jsonb)
  ) AS photo`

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
    l.maps_url AS "mapsUrl",l.kind${storefront ? '' : moderationColumns}
    FROM listings l JOIN stores s ON s.id=l.store_id WHERE ${storeFilter}
    ${storefront ? "AND l.status='approved' AND l.photo_status='approved' AND (l.starts_at IS NULL OR l.starts_at>now())" : ''}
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

type LockedListing = {
  store_id: string
  status: ListingStatus
  image: string
  revision: number
  photo_status: PhotoReview['status']
}

async function lockListing(query: Query, id: string) {
  const [existing] = await query<LockedListing>(
    'SELECT store_id,status,image,revision,photo_status FROM listings WHERE id=$1 FOR UPDATE',
    [id],
  )
  return existing
}

const decision = z.object({
  status: z.enum(['approved', 'rejected', 'archived', 'pending']).optional(),
  comment: z.string().trim().max(1500).optional(),
  photoApproved: z.boolean().optional(),
  photoRejected: z.boolean().optional(),
})

export function installListings(app: Express, db: Database, session: ReturnType<typeof sessions>) {
  const auth = session.authenticate
  app.post(
    '/api/images',
    auth,
    rateLimit({
      windowMs: 15 * 60_000,
      limit: 50,
      keyGenerator: (_req, res) => currentUser(res).id,
      message: { error: 'Upload limit reached. Please try again in 15 minutes.' },
    }),
    express.raw({ type: PHOTO_TYPES, limit: PHOTO_LIMITS.maxBytes, inflate: false }),
    async (req, res) => {
      const id = randomUUID()
      const { photo, metadata } = await preparePhoto(req.body)
      await db.query('INSERT INTO images(id,account_id,data,metadata) VALUES($1,$2,$3,$4)', [
        id,
        currentUser(res).id,
        photo,
        JSON.stringify(metadata),
      ])
      res.status(201).json({ image: '/api/images/' + id, metadata })
    },
  )

  app.get('/api/images/:id', async (req, res) => {
    const path = '/api/images/' + req.params.id
    const user = await session.identify(req)
    const { order, access } = req.query
    let receipt = false
    if (typeof order === 'string' && typeof access === 'string' && /^[a-f0-9]{64}$/.test(access)) {
      const [row] = await db.query<{ token_digest: string }>(
        `SELECT o.token_digest FROM orders o JOIN order_items i ON i.order_id=o.id
          WHERE o.id=$1 AND i.image=$2`,
        [order, path],
      )
      receipt = Boolean(
        row &&
        timingSafeEqual(
          Buffer.from(access, 'hex'),
          Buffer.from(receiptSignature(order, path, row.token_digest), 'hex'),
        ),
      )
    }
    // A URL alone grants access only while a shop and this exact image are live.
    const [image] = await db.query<{ data: Uint8Array }>(
      `SELECT data FROM images WHERE id=$1 AND (
        $2 OR account_id=$3 OR EXISTS (
          SELECT 1 FROM listings l JOIN stores s ON s.id=l.store_id WHERE l.image=$4 AND
          (l.store_id=$5 OR (s.status='approved' AND l.status='approved' AND l.photo_status='approved'
            AND (l.starts_at IS NULL OR l.starts_at>now()))))
        OR EXISTS (SELECT 1 FROM photo_comments c JOIN listings l ON l.id=c.listing_id
          WHERE c.image=$4 AND l.store_id=$5)
        OR EXISTS (SELECT 1 FROM order_items i WHERE i.image=$4 AND i.store_id=$5))`,
      [req.params.id, receipt || user?.role === 'admin', user?.id ?? null, path, user?.storeId ?? null],
    )
    check(image, 404, 'Image not found.')
    res.set('Cache-Control', 'private,no-store').type('image/webp').send(Buffer.from(image.data))
  })

  const write: RequestHandler = async (req, res) => {
    const user = currentUser(res)
    const form = listingForm.parse(req.body)
    const id = typeof req.params.id === 'string' ? req.params.id : null
    await db.transaction(async (query) => {
      const existing = id ? await lockListing(query, id) : undefined
      check(!id || existing, 404, 'Listing not found.')
      const owner = existing?.store_id ?? user.storeId ?? form.storeId
      check(owner, 400, 'Choose a shop first.')
      check(!user.storeId || user.storeId === owner, 403, 'This listing is in a different shop.')
      if (existing) check(existing.revision === revision.parse(req.body.revision), 409, stale)
      check((await query('SELECT id FROM stores WHERE id=$1', [owner])).length, 404, 'Shop not found.')
      const replacing = form.image !== existing?.image
      if (replacing) {
        const upload = uploadPattern.exec(form.image)
        check(upload, 400, 'Upload a new photo for this listing.')
        const [image] = await query(
          'SELECT id FROM images WHERE id=$1 AND account_id=$2 AND metadata IS NOT NULL',
          [upload[1], user.id],
        )
        check(image, 400, 'Please upload your photo again.')
      } else {
        check(existing?.photo_status !== 'rejected', 409, 'Replace the photo before resubmitting.')
      }
      const key = id ?? randomUUID()
      await saveListing(
        query,
        key,
        owner,
        { ...form, id: key, storeId: owner },
        user.role === 'admin' && existing && !replacing ? existing.status : 'pending',
        existing && !replacing ? existing.photo_status : 'pending',
        Boolean(id),
      )
    })
    res.json({ ok: true })
  }
  app.post('/api/listings', auth, write)
  app.put('/api/listings/:id', auth, write)

  const moderate =
    (commentOnly: boolean): RequestHandler =>
    async (req, res) => {
      const user = currentUser(res)
      const { status, comment, photoApproved, photoRejected } = decision.parse(req.body)
      const id = String(req.params.id)
      const admin = user.role === 'admin'
      if (commentOnly) {
        check(admin, 403, 'Only the owner can comment on a photo.')
        check(
          comment && !status && !photoApproved && !photoRejected,
          400,
          'Send a comment without changing the status.',
        )
      } else {
        check(status, 400, 'Choose a listing status.')
        check(
          admin || (['archived', 'pending'].includes(status) && !comment && !photoApproved && !photoRejected),
          403,
          'Owner approval required.',
        )
        check(!photoApproved || status === 'approved', 400, 'Approve the photo with its listing.')
        check(
          !photoRejected || (status === 'rejected' && comment),
          400,
          'Explain what the seller should change in the photo.',
        )
      }

      await db.transaction(async (query) => {
        const listing = await lockListing(query, id)
        check(
          listing &&
            (admin || user.storeId === listing.store_id) &&
            listing.revision === revision.parse(req.body.revision),
          409,
          stale,
        )
        const photoStatus = photoApproved ? 'approved' : photoRejected ? 'rejected' : listing.photo_status
        if (status === 'approved') {
          check(photoStatus === 'approved', 400, 'Review and approve the current photo first.')
          if (listing.photo_status !== 'approved') {
            const upload = uploadPattern.exec(listing.image)
            check(
              upload &&
                (await query('SELECT id FROM images WHERE id=$1 AND metadata IS NOT NULL', [upload[1]])).length,
              409,
              'Replace this photo with a checked upload before publishing.',
            )
          }
        }
        if (status === 'pending')
          check(photoStatus !== 'rejected', 409, 'Replace the photo before resubmitting.')
        if (comment || photoApproved || photoRejected) {
          const action = photoApproved ? 'approved' : photoRejected ? 'rejected' : 'comment'
          await query(
            `INSERT INTO photo_comments(id,listing_id,image,revision,actor_id,action,message)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [randomUUID(), id, listing.image, listing.revision, user.id, action, comment ?? ''],
          )
        }
        await query('UPDATE listings SET status=$1,photo_status=$2,revision=revision+1 WHERE id=$3', [
          status ?? listing.status,
          photoStatus,
          id,
        ])
      })
      res.json({ ok: true })
    }
  app.patch('/api/listings/:id', auth, moderate(false))
  app.post('/api/listings/:id/comments', auth, moderate(true))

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
