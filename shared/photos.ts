export const PHOTO_LIMITS = {
  maxBytes: 12 * 1024 ** 2,
  maxPixels: 50_000_000,
  minSide: 800,
  maxAspect: 2,
  maxOutputSide: 2000,
  maxOutputBytes: 1024 ** 2,
} as const

export const PHOTO_TYPES: string[] = ['image/jpeg', 'image/png', 'image/webp']

export function photoSizeError(width: number, height: number): string | null {
  const { maxPixels, minSide, maxAspect } = PHOTO_LIMITS
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width * height > maxPixels) {
    return 'Choose a photo up to 50 megapixels. Export a smaller copy and try again.'
  }
  if (Math.min(width, height) < minSide) {
    return 'Choose a larger photo. Both sides must be at least 800 pixels.'
  }
  if (Math.max(width, height) > Math.min(width, height) * maxAspect) {
    return 'Crop the photo to a less narrow shape. The longest side can be up to twice the shortest.'
  }
  return null
}
