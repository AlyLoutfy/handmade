import { resolve } from 'node:path'
import express from 'express'
import { createApp } from './app.ts'
import { database } from './database.ts'
import { expireReservations } from './orders.ts'
import * as payments from './paymob.ts'
import { seed } from './seed.ts'

const { APP_URL, DATABASE_URL, DATA_DIR, ADMIN_EMAIL, ADMIN_PASSWORD, NODE_ENV, TRUST_PROXY_HOPS } = process.env
const port = Number(process.env.PORT || 3001)
const proxyHops = Number(TRUST_PROXY_HOPS || 0)
const withPayments = payments.paymobConfigured()
const demo = !DATABASE_URL && NODE_ENV !== 'production' && !withPayments
if (!demo && !DATABASE_URL) throw new Error('DATABASE_URL is required for production or Paymob.')
if (!Number.isInteger(proxyHops) || proxyHops < 0)
  throw new Error('TRUST_PROXY_HOPS must be 0 or a positive integer.')
const origin = new URL(APP_URL || 'http://127.0.0.1:' + port)
if (!demo && (origin.protocol !== 'https:' || origin.href !== origin.origin + '/')) {
  throw new Error('Set APP_URL to the public HTTPS origin without a path.')
}

const db = await database(DATABASE_URL, DATA_DIR || '.data')
const app = await createApp({
  db,
  origin: origin.origin,
  payments,
  proxyHops,
  mode: demo ? 'demo' : withPayments ? 'paymob' : 'disabled',
  seed: demo ? seed : undefined,
  adminEmail: ADMIN_EMAIL,
  adminPassword: ADMIN_PASSWORD,
})
app.use(express.static(resolve('dist'), { index: false }))
app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')))
await expireReservations(db)
const timer = setInterval(() => {
  expireReservations(db).catch(() => console.error('Unable to release expired reservations.'))
}, 60_000)
timer.unref()
const server = app.listen(port, demo ? '127.0.0.1' : '0.0.0.0', () => {
  console.info('Marketplace API listening on port ' + port + (demo ? ' (local demo)' : ''))
})
function stop() {
  clearInterval(timer)
  server.close(async () => {
    await db.close()
    process.exit(0)
  })
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
