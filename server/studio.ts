import { Worker } from 'node:worker_threads'
import express, { type Express, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import sharp from 'sharp'
import { PHOTO_LIMITS, PHOTO_TYPES } from '../shared/photos.ts'
import { HttpError, check } from './security.ts'
import { validateSource, inspectPhoto } from './photos.ts'

const unavailable = () =>
  new HttpError(503, 'Background removal is unavailable. Try again or keep the original background.')
let worker: Worker | undefined
let idle: NodeJS.Timeout | undefined
let tail = Promise.resolve()
let active = 0

function dispose(instance: Worker) {
  if (worker === instance) worker = undefined
  void instance.terminate()
}
function infer(rgb: Buffer): Promise<Uint8Array | null> {
  clearTimeout(idle)
  if (!worker) {
    const started = new Worker(new URL('./cutout-worker.ts', import.meta.url))
    worker = started
    started.on('error', () => {
      if (worker === started) worker = undefined
    })
    started.on('exit', () => {
      if (worker === started) worker = undefined
    })
  }
  const instance = worker
  instance.ref()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(fail, 30000)
    function cleanup() {
      clearTimeout(timer)
      instance.off('message', finish)
      instance.off('exit', fail)
      instance.off('error', fail)
    }
    function fail() {
      cleanup()
      dispose(instance)
      reject(unavailable())
    }
    function finish(result: { mask: Uint8Array | null; failed?: boolean }) {
      if (result.failed) return fail()
      cleanup()
      instance.unref()
      idle = setTimeout(() => dispose(instance), 90_000)
      idle.unref()
      resolve(result.mask)
    }
    instance.once('message', finish)
    instance.once('error', fail)
    instance.once('exit', fail)
    instance.postMessage(rgb)
  })
}

/** Only small, fixed-size RGB buffers enter the bounded, sequential model queue. */
export async function subjectMask(preview: Buffer) {
  check(active < 4, 503, 'The photo studio is busy. Try again shortly.')
  const rgb = await sharp(preview, { limitInputPixels: PHOTO_LIMITS.maxPixels })
    .autoOrient()
    .resize(320, 320, { fit: 'fill' })
    .toColourspace('srgb')
    .flatten({ background: 'white' })
    .removeAlpha()
    .raw()
    .toBuffer()
  check(active < 4, 503, 'The photo studio is busy. Try again shortly.')
  active++
  try {
    const job = tail.then(() => infer(rgb))
    tail = job.then(
      () => {},
      () => {},
    )
    const mask = await job
    check(mask, 422, 'We couldn’t separate the subject. Try a simpler background with more contrast.')
    return sharp(mask, { raw: { width: 320, height: 320, channels: 1 } })
      .png()
      .toBuffer()
  } finally {
    active--
  }
}

export function installStudio(app: Express, auth: RequestHandler) {
  app.post(
    '/api/photo-studio',
    auth,
    rateLimit({
      windowMs: 15 * 60_000,
      limit: 90,
      keyGenerator: (_req, res) => res.locals.user.id,
      message: { error: 'Studio limit reached. Please try again in 15 minutes.' },
    }),
    express.raw({ type: PHOTO_TYPES, limit: PHOTO_LIMITS.maxBytes, inflate: false }),
    async (req, res) => {
      await validateSource(req.body)
      res.set('Cache-Control', 'private, no-store')
      if (req.query.mode === 'mask') {
        try {
          res.type('png').send(await subjectMask(req.body))
        } catch (e) {
          if (e instanceof HttpError) throw e
          throw unavailable()
        }
        return
      }
      check(!req.query.mode, 400, 'Unknown studio tool.')
      // Return an oriented, metadata-free working copy without persisting any draft.
      const side = PHOTO_LIMITS.maxOutputSide
      const preview = await sharp(req.body, { limitInputPixels: PHOTO_LIMITS.maxPixels, failOn: 'error' })
        .autoOrient()
        .resize(side, side, { fit: 'inside', withoutEnlargement: true })
        .toColourspace('srgb')
        .webp({ quality: 95 })
        .toBuffer()
        .catch(() => {
          throw new HttpError(415, 'This photo is damaged. Try a different export.')
        })
      const metadata = await inspectPhoto(preview)
      res
        .set('X-Photo-Metadata', encodeURIComponent(JSON.stringify(metadata)))
        .type('webp')
        .send(preview)
    },
  )
}
