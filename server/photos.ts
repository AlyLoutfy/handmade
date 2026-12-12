import sharp from 'sharp'
import { PHOTO_LIMITS, photoSizeError } from '../shared/photos.ts'
import type { PhotoMetadata } from '../shared/types.ts'
import { check, HttpError } from './security.ts'

const unreadable = 'Choose a valid JPEG, PNG or WebP file. Try exporting a fresh copy.'
const blank = 'This photo looks blank. Choose a photo that clearly shows the item or workshop.'
const black = 'This photo is nearly black. Increase the light or choose a brighter shot.'
const white = 'This photo is nearly white. Reduce the exposure or choose a clearer shot.'
const decode = (bytes: Buffer) => sharp(bytes, { limitInputPixels: PHOTO_LIMITS.maxPixels, failOn: 'error' })

// Sharp can expose only the first frame of APNGs. Inspect the chunk headers too,
// without treating arbitrary text or compressed image data as an animation flag.
function animated(bytes: Buffer, format: string) {
  if (format !== 'png' && format !== 'webp') return false
  const png = format === 'png'
  let position = png ? 8 : 12
  while (position + 8 <= bytes.length) {
    const type = position + (png ? 4 : 0)
    const name = bytes.toString('ascii', type, type + 4)
    if (png ? name === 'acTL' : name === 'ANIM' || name === 'ANMF') return true
    const size = png ? bytes.readUInt32BE(position) : bytes.readUInt32LE(position + 4)
    position += png ? 12 + size : 8 + size + (size % 2)
  }
  return false
}

export async function validateSource(bytes: Buffer): Promise<void> {
  check(Buffer.isBuffer(bytes) && bytes.length > 0, 415, unreadable)
  check(bytes.length <= PHOTO_LIMITS.maxBytes, 413, 'Export a smaller file. Each photo can be up to 12 MiB.')
  try {
    const info = await decode(bytes).metadata()
    check(['jpeg', 'png', 'webp'].includes(info.format), 415, unreadable)
    check(
      (info.pages ?? 1) === 1 && !animated(bytes, info.format),
      422,
      'Choose a still photo. Animated images are not supported.',
    )
    const issue = photoSizeError(info.width, info.height)
    if (issue) throw new HttpError(422, issue)
  } catch (error) {
    if (error instanceof HttpError) throw error
    if (error instanceof Error && /pixel limit/i.test(error.message)) {
      throw new HttpError(422, 'Export a smaller copy. Photos can be up to 50 megapixels.')
    }
    throw new HttpError(415, unreadable)
  }
}

/** Analyze a normalized preview. Low contrast or softness are prompts for a human, not automatic failures. */
async function measure(bytes: Buffer) {
  const info = await decode(bytes).metadata()
  const {
    data,
    info: { width, height },
  } = await decode(bytes)
    .autoOrient()
    .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: 'white' })
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true })
  const count = width * height
  const luma = new Float32Array(count)
  let sum = 0
  let squared = 0
  let dark = 0
  let light = 0
  const low = [255, 255, 255]
  const high = [0, 0, 0]
  for (let i = 0; i < count; i++) {
    const offset = i * 3
    const value = 0.2126 * data[offset] + 0.7152 * data[offset + 1] + 0.0722 * data[offset + 2]
    luma[i] = value
    sum += value
    squared += value * value
    if (value < 12) dark++
    if (value > 243) light++
    for (let c = 0; c < 3; c++) {
      low[c] = Math.min(low[c], data[offset + c])
      high[c] = Math.max(high[c], data[offset + c])
    }
  }
  const mean = sum / count
  const deviation = Math.sqrt(Math.max(0, squared / count - mean ** 2))
  // RMS of the Laplacian compares fine detail at one consistent scale.
  let edges = 0
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const edge = luma[i - 1] + luma[i + 1] + luma[i - width] + luma[i + width] - 4 * luma[i]
      edges += edge * edge
    }
  }
  const detail = Math.sqrt(edges / Math.max(1, (height - 2) * (width - 2)))
  const warnings: string[] = []
  let problem: string | undefined
  if (dark > count * 0.995) problem = black
  else if (light > count * 0.995) problem = white
  else if (high.every((max, c) => max - low[c] <= 4)) problem = blank
  if (problem) warnings.push(problem)
  else {
    if (mean < 48) warnings.push('The photo looks dark. Try more light to show surface details.')
    if (mean > 220) warnings.push('The photo looks bright. Check that highlights still show detail.')
    if (deviation < 22)
      warnings.push('Contrast is low. Try a background that separates the subject from its surroundings.')
    if (detail < 5)
      warnings.push('The photo may be blurry. Zoom in and check the focus on the handmade details.')
  }
  const metadata: PhotoMetadata = {
    width: info.autoOrient.width,
    height: info.autoOrient.height,
    bytes: bytes.length,
    brightness: Math.round(mean),
    contrast: Math.round(deviation * 10) / 10,
    sharpness: Math.round(detail * 10) / 10,
    warnings,
  }
  return { metadata, problem }
}

export async function inspectPhoto(bytes: Buffer): Promise<PhotoMetadata> {
  return (await measure(bytes)).metadata
}

export async function preparePhoto(bytes: Buffer) {
  await validateSource(bytes)
  try {
    const side = PHOTO_LIMITS.maxOutputSide
    // Strip all embedded metadata and orient before resizing. Re-encode each
    // candidate from the same pixels to avoid compounding compression artifacts.
    const { data, info } = await decode(bytes)
      .autoOrient()
      .resize(side, side, { fit: 'inside', withoutEnlargement: true })
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true })
    const raw = { width: info.width, height: info.height, channels: info.channels }
    const minimumSide = Math.ceil(
      (PHOTO_LIMITS.minSide * Math.max(info.width, info.height)) / Math.min(info.width, info.height),
    )
    for (const [quality, size, alphaQuality] of [
      [86, side, 100],
      [76, side, 100],
      [64, side, 95],
      [68, 1600, 90],
      [58, Math.max(1200, minimumSide), 80],
      [45, minimumSide, 45],
    ]) {
      const photo = await sharp(data, { raw })
        .resize(size, size, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality, alphaQuality })
        .toBuffer()
      if (photo.length > PHOTO_LIMITS.maxOutputBytes) continue
      const { metadata, problem } = await measure(photo)
      if (problem) throw new HttpError(422, problem)
      return { photo, metadata }
    }
    throw new HttpError(
      422,
      'This photo is difficult to compress. Try a simpler background and less digital noise.',
    )
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(415, unreadable)
  }
}
