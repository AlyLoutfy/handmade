import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { Request, Response, RequestHandler } from 'express'
import type { Dashboard } from '../shared/types.ts'
import type { Query } from './database.ts'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function check(value: unknown, status: number, message: string): asserts value {
  if (!value) throw new HttpError(status, message)
}

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

// A receipt can display an old product photo without putting the customer's
// bearer token in the image URL or making the original upload public.
export function receiptSignature(orderId: string, image: string, tokenDigest: string) {
  return createHmac('sha256', tokenDigest)
    .update(orderId + ':' + image)
    .digest('hex')
}

function hash(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, result) =>
      error ? reject(error) : resolve(result),
    )
  })
}

export async function encodePassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  return salt + '.' + (await hash(password, salt)).toString('hex')
}

export async function matchesPassword(password: string, record?: string) {
  // Unknown accounts take the same hashing path as incorrect passwords.
  const [salt, expected] = record?.split('.') ?? ['0'.repeat(32), '0'.repeat(128)]
  const match = timingSafeEqual(await hash(password, salt!), Buffer.from(expected!, 'hex'))
  return Boolean(record) && match
}

export type User = Dashboard['user']
export function sessions(query: Query, secure: boolean) {
  const cookie = secure ? '__Host-handmade' : 'handmade'
  const settings = { httpOnly: true, sameSite: 'lax' as const, secure, path: '/' }
  const sessionId = (req: Request) =>
    digest(
      (req.headers.cookie ?? '')
        .split(';')
        .find((c) => c.trim().startsWith(cookie + '='))
        ?.split('=')[1] ?? '',
    )
  async function destroy(req: Request, res: Response) {
    await query('DELETE FROM sessions WHERE digest=$1', [sessionId(req)])
    res.clearCookie(cookie, settings)
  }
  async function create(accountId: string, req: Request, res: Response) {
    const token = randomBytes(32).toString('hex')
    await query('DELETE FROM sessions WHERE digest=$1 OR expires_at <= now()', [sessionId(req)])
    await query("INSERT INTO sessions VALUES ($1, $2, now() + interval '7 days')", [digest(token), accountId])
    res.cookie(cookie, token, { ...settings, maxAge: 7 * 86400 * 1000 })
  }
  const identify = async (req: Request) => {
    if (!req.headers.cookie) return undefined
    const [user] = await query<User>(
      `SELECT a.id, a.name, a.email, a.role, a.store_id AS "storeId" FROM accounts a
        JOIN sessions s ON s.account_id=a.id WHERE s.digest=$1 AND s.expires_at > now()`,
      [sessionId(req)],
    )
    return user
  }
  const authenticate: RequestHandler = async (req, res, next) => {
    const user = await identify(req)
    check(user, 401, 'Please sign in to continue.')
    res.locals.user = user
    next()
  }
  return { create, destroy, authenticate, identify }
}

export const currentUser = (res: Response): User => res.locals.user
