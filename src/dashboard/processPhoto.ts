import type { PhotoMetadata } from '../../shared/types'
import { PHOTO_LIMITS, PHOTO_TYPES } from '../../shared/photos'

export type Source = { file: Blob; image: HTMLImageElement; metadata: PhotoMetadata; saved?: string }
export type Adjustments = { light: number; contrast: number; color: number; warmth: number }
export const neutral: Adjustments = { light: 0, contrast: 0, color: 0, warmth: 0 }
export const isEdited = (options: Adjustments) => Object.values(options).some(Boolean)
const clamp = (x: number, range: number) => Math.round(Math.min(range, Math.max(-range, x)))
export const automatic = (stats: PhotoMetadata): Adjustments => ({
  light: clamp((138 - stats.brightness) * 0.34, 27),
  contrast: clamp((61 - stats.contrast) * 0.4, 16),
  color: 4,
  warmth: 0,
})

async function studio(file: Blob, signal: AbortSignal, mask = false) {
  if (file.size > PHOTO_LIMITS.maxBytes)
    throw new Error('This photo is over 12 MB. Export a smaller copy before uploading.')
  if (!PHOTO_TYPES.includes(file.type)) throw new Error('Choose a JPG, PNG or WebP photo.')
  const res = await fetch('/api/photo-studio' + (mask ? '?mode=mask' : ''), {
    method: 'POST',
    body: file,
    signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
  })
  if (!res.ok)
    throw new Error(
      (await res.json().catch(() => null))?.error ||
        'The photo studio couldn’t prepare this image. Please try again.',
    )
  const blob = await res.blob()
  const image = new Image()
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('Cannot open preview.'))
    reader.readAsDataURL(blob)
  })
  image.src = url
  await image.decode()
  return { image, header: res.headers.get('X-Photo-Metadata') }
}
export async function prepare(input: Blob | string, signal: AbortSignal, saved?: string): Promise<Source> {
  const file =
    typeof input === 'string'
      ? await fetch(input, { signal }).then((r) => {
          if (!r.ok) throw new Error('Choose a new photo to edit.')
          return r.blob()
        })
      : input
  const { image, header } = await studio(file, signal)
  if (!header) throw new Error('Photo check failed. Please try again.')
  return { image, file, metadata: JSON.parse(decodeURIComponent(header)), saved }
}
export const removeBackground = async (source: Source, signal: AbortSignal) =>
  (await studio(source.file, signal, true)).image

// Render from the same unedited pixels every time. Color the subject before compositing
// onto the selected backdrop so slider changes cannot tint a neutral background.
export function render(
  source: Source,
  options: Adjustments,
  mask: HTMLImageElement | null,
  background: string,
  full = false,
) {
  const { image } = source
  const canvas = document.createElement('canvas')
  const scale = full ? 1 : Math.min(1, 680 / Math.max(image.naturalWidth, image.naturalHeight))
  const w = (canvas.width = Math.round(image.naturalWidth * scale))
  const h = (canvas.height = Math.round(image.naturalHeight * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, w, h)
  const pixels = ctx.getImageData(0, 0, w, h)
  const data = pixels.data
  let alpha: Uint8ClampedArray | undefined
  if (mask) {
    ctx.drawImage(mask, 0, 0, w, h)
    alpha = ctx.getImageData(0, 0, w, h).data
  }
  const gain = 1 + options.contrast / 100,
    saturation = 1 + options.color / 100
  // A tone curve keeps white and black points fixed while adjusting midtones.
  const curve = Float32Array.from(
    { length: 256 },
    (_, v) => (255 * Math.pow(v / 255, 2 ** (-options.light / 55)) - 128) * gain + 128,
  )
  for (let i = 0; i < data.length; i += 4) {
    const r = curve[data[i]],
      g = curve[data[i + 1]],
      b = curve[data[i + 2]]
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const warmth = options.warmth * 0.72 * Math.max(0, 1 - Math.abs(luma - 128) / 128)
    data[i] = luma + (r - luma) * saturation + warmth
    data[i + 1] = luma + (g - luma) * saturation
    data[i + 2] = luma + (b - luma) * saturation - warmth
    if (alpha) data[i + 3] = (data[i + 3] * alpha[i]) / 255
  }
  ctx.putImageData(pixels, 0, 0)
  if (mask && background !== 'transparent') {
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = background
    ctx.fillRect(0, 0, w, h)
  }
  return canvas
}

export function exportPhoto(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size <= PHOTO_LIMITS.maxBytes) resolve(blob)
        else reject(new Error('This edit is too large. Try a smaller source photo.'))
      },
      'image/webp',
      0.96,
    ),
  )
}
