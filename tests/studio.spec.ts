import { randomUUID } from 'node:crypto'
import { expect, test, type Locator } from '@playwright/test'
import sharp from 'sharp'
import type { Dashboard, PhotoMetadata } from '../shared/types'
import { PHOTO_LIMITS } from '../shared/photos'

test.use({ viewport: { width: 1440, height: 1150 } })

// The sample vase occupies the centre, leaving the upper left corner as background.
// Allow small changes from WebP encoding at both preview and publication quality.
const backdrop = '#9bc5d6'
function backgroundDifference(rgb: ArrayLike<number>) {
  return Math.max(
    ...[0, 1, 2].map((i) => Math.abs(rgb[i] - Number.parseInt(backdrop.slice(1 + i * 2, 3 + i * 2), 16))),
  )
}

async function previewDifference(preview: Locator) {
  const rgb = await preview.evaluate(async (image: HTMLImageElement) => {
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d')!
    context.drawImage(image, 5, 5, 1, 1, 0, 0, 1, 1)
    return Array.from(context.getImageData(0, 0, 1, 1).data)
  })
  return backgroundDifference(rgb)
}

test('a seller checks a photo, edits the light and AI cutout, then submits the result for review', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(90_000)
  expect((await (await request.get('/api/catalog')).json()).demo, 'Use the local demo only').toBe(true)
  const id = randomUUID().slice(0, 8)
  const signup = await page.request.post('/api/signup', {
    data: {
      name: 'Photo studio tester',
      email: id + '@example.test',
      password: 'studio-test-' + id,
      city: 'Cairo',
      storeName: 'Photo workshop ' + id,
      description: 'Handmade ceramics from Cairo.',
    },
  })
  expect(signup.ok()).toBe(true)
  await page.goto('/seller')
  await page.getByRole('button', { name: 'New product' }).click()
  const dialog = page.getByRole('dialog')
  const studio = dialog.getByRole('region', { name: 'Photo studio' })
  const preview = studio.getByAltText('Listing preview')
  const button = (name: string) => studio.getByRole('button', { name, exact: true })
  const small = await sharp({ create: { width: 200, height: 200, channels: 3, background: 'red' } })
    .png()
    .toBuffer()
  await studio
    .getByLabel('Upload listing photo')
    .setInputFiles({ name: 'small.png', mimeType: 'image/png', buffer: small })
  await expect(studio.getByRole('alert')).toContainText('800')
  await expect(preview).toHaveCount(0)

  await button('Try a sample photo').click()
  await expect(preview).toBeVisible()
  await expect(studio.getByRole('alert')).toHaveCount(0)
  await button('Auto light').click()
  const sliders = studio.getByRole('slider')
  await expect(sliders).toHaveCount(4)
  for (const name of ['Light', 'Contrast', 'Saturation', 'Warmth']) {
    const slider = studio.getByRole('slider', { name: new RegExp('^' + name) })
    const original = Number(await slider.inputValue())
    await slider.press('ArrowRight')
    await expect(slider).toHaveValue(String(original + 1))
  }
  await button('Reset edits').click()
  for (const slider of await sliders.all()) await expect(slider).toHaveValue('0')
  await expect(button('Before')).toHaveCount(0)

  // Exercise the server's WASM model, including its first inference.
  const [maskResponse] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/photo-studio?mode=mask'), { timeout: 60_000 }),
    button('AI cutout').click(),
  ])
  expect(maskResponse.ok(), 'Photo studio should return a mask').toBe(true)
  expect(maskResponse.headers()['content-type']).toContain('image/png')
  const mask = await sharp(await maskResponse.body()).stats()
  expect(mask.channels[0].min).toBeLessThan(20)
  expect(mask.channels[0].max).toBeGreaterThan(235)
  await button('Sage background').click()
  await expect(button('Sage background')).toHaveAttribute('aria-pressed', 'true')
  await studio.getByLabel('Custom background').fill(backdrop)
  await button('Auto light').click()
  await expect.poll(() => previewDifference(preview)).toBeLessThan(15)

  await button('Before').click()
  await expect.poll(() => previewDifference(preview)).toBeGreaterThan(30)
  await studio.screenshot({ path: testInfo.outputPath('studio-before.png'), animations: 'disabled' })
  await button('After').click()
  await expect.poll(() => previewDifference(preview)).toBeLessThan(15)
  await studio.screenshot({ path: testInfo.outputPath('studio-after.png'), animations: 'disabled' })

  const name = 'Vase ' + id
  await dialog.getByLabel('Product name').fill(name)
  await dialog.getByLabel('Category').fill('Ceramics')
  await dialog.getByLabel('Description').fill('A wheel-thrown handmade vase.')
  await dialog.getByLabel('Price (EGP)').fill('420')
  await dialog.getByLabel('Stock available').fill('2')
  const [upload] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/images') && r.request().method() === 'POST'),
    dialog.getByRole('button', { name: 'Submit for review' }).click(),
  ])
  expect(upload.ok()).toBe(true)
  await expect(dialog).toHaveCount(0)
  const { image, metadata }: { image: string; metadata: PhotoMetadata } = await upload.json()
  expect(metadata.bytes).toBeLessThanOrEqual(PHOTO_LIMITS.maxOutputBytes)
  const dashboard: Dashboard = await (await page.request.get('/api/dashboard')).json()
  expect(dashboard.products.find((p) => p.name === name)).toMatchObject({
    image,
    status: 'pending',
    photo: { status: 'pending' },
  })
  const saved = await page.request.get(image)
  expect(saved.headers()['content-type']).toContain('image/webp')
  const pixels = await sharp(await saved.body())
    .extract({ left: 5, top: 5, width: 1, height: 1 })
    .raw()
    .toBuffer()
  expect(backgroundDifference(pixels)).toBeLessThan(15)
  expect((await request.get(image)).status()).toBe(404)
})
