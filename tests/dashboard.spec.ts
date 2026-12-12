import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import type { Catalog } from '../shared/types'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function fillFields(page: Page, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) {
    await page.locator('input[name="' + name + '"], textarea[name="' + name + '"]').fill(value)
  }
}

async function uploadPhoto(page: Page, name: string) {
  const dialog = page.getByRole('dialog')
  const preview = dialog.getByAltText('Listing preview')
  const prior = (await preview.count()) ? await preview.getAttribute('src') : null
  const buffer = await sharp('public/images/' + name + '.webp')
    .resize(1000, 1000)
    .jpeg()
    .toBuffer()
  await dialog
    .locator('input[type=file]')
    .setInputFiles({ name: name + '.jpg', mimeType: 'image/jpeg', buffer })
  await expect(preview).toBeVisible()
  if (prior) await expect(preview).not.toHaveAttribute('src', prior)
}

async function submitListing(page: Page, kind: 'product' | 'workshop', fields: Record<string, string>) {
  await button(page, 'New ' + kind).click()
  const dialog = page.getByRole('dialog')
  await uploadPhoto(page, kind === 'workshop' ? 'class1' : 'p1')
  await fillFields(page, {
    description: 'A handmade example for this test.',
    price: '310',
    stock: '3',
    ...fields,
  })
  await button(page, 'Submit for review').click()
  await expect(dialog).toHaveCount(0)
}

async function approve(page: Page, section: string, name: string) {
  await button(page, section).click()
  await page.getByRole('searchbox').fill(name)
  await page.getByText(name, { exact: true }).click()
  if (section === 'Shops') {
    await button(page, 'Approve shop').click()
  } else {
    const approve = button(page, 'Approve listing')
    await expect(approve).toBeDisabled()
    await page.getByRole('checkbox', { name: 'I approve this photo' }).check()
    await approve.click()
  }
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.dk-row').filter({ hasText: name })).toContainText('approved')
}

async function refresh(page: Page) {
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/dashboard') && r.ok()),
    button(page, 'Refresh workspace').click(),
  ])
  await expect(button(page, 'Refresh workspace')).toBeEnabled()
}

async function requestReplacement(admin: Page, seller: Page, product: string) {
  const comment = 'Please include the full handle in the frame.'
  const reason = 'Please share a clearer view of the glaze in daylight.'
  await button(admin, 'Photos').click()
  await admin.getByRole('searchbox').fill(product)
  await admin.getByText(product, { exact: true }).click()
  await expect(button(admin, 'Request new photo')).toBeDisabled()
  await admin.getByLabel('Comment on this photo').fill(comment)
  await button(admin, 'Send comment only').click()
  await expect(admin.getByRole('dialog')).toHaveCount(0)
  await admin.getByText(product, { exact: true }).click()
  await expect(admin.getByText(comment)).toBeVisible()
  await admin.getByLabel('Comment on this photo').fill(reason)
  await button(admin, 'Request new photo').click()
  await expect(admin.getByRole('dialog')).toHaveCount(0)

  await refresh(seller)
  await button(seller, 'Photos').click()
  await seller.getByLabel('Filter photos').selectOption('rejected')
  await seller.getByText(product, { exact: true }).click()
  await expect(seller.getByText(reason)).toBeVisible()
  await seller.getByText('Earlier reviews', { exact: false }).click()
  await expect(seller.getByText(comment)).toBeVisible()
  await button(seller, 'Replace photo').click()
  await uploadPhoto(seller, 'p7')
  await button(seller, 'Submit for review').click()
  await expect(seller.getByRole('dialog')).toHaveCount(0)
  await expect(seller.getByText(product, { exact: true })).toHaveCount(0)
  await refresh(admin)
  await admin.getByText(product, { exact: true }).click()
  await expect(admin.getByText('Previous photo', { exact: false }).first()).toBeVisible()
  await button(admin, 'Close').click()
}

test('a seller submits a shop and listings, then fulfills a paid booking and product after approval', async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const catalog = async (): Promise<Catalog> => (await request.get('/api/catalog')).json()
  expect((await catalog()).demo, 'Run this test against a local demo only').toBe(true)
  const id = randomUUID().slice(0, 8)
  const shop = 'Studio ' + id
  const product = 'Clay cup ' + id
  const workshop = 'Cup making ' + id
  const customer = 'Guest ' + id

  await page.goto('/seller?signup=1')
  await fillFields(page, {
    name: 'Workshop host',
    email: id + '@example.test',
    password: 'demo-account-' + id,
    storeName: shop,
    city: 'Cairo',
    description: 'Hand-thrown pottery in Cairo.',
  })
  await button(page, 'Apply to sell').click()
  await expect(page.getByRole('heading', { name: shop })).toBeVisible()
  await submitListing(page, 'product', { name: product, category: 'Ceramics' })
  await button(page, 'Workshops').click()
  const date = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10)
  await submitListing(page, 'workshop', {
    name: workshop,
    startsAt: date + 'T15:00',
    location: 'Garden City, Cairo',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Garden+City+Cairo',
  })
  const before = await catalog()
  expect(before.stores.some((s) => s.name === shop)).toBe(false)
  expect(before.products.some((p) => p.name === product)).toBe(false)
  expect(before.workshops.some((w) => w.name === workshop)).toBe(false)

  const admin = await browser.newPage({ baseURL })
  try {
    await admin.goto('/admin')
    await button(admin, 'Explore admin demo').click()
    await approve(admin, 'Shops', shop)
    await requestReplacement(admin, page, product)
    expect((await catalog()).products.some((p) => p.name === product)).toBe(false)
    await approve(admin, 'Products', product)
    await approve(admin, 'Workshops', workshop)
  } finally {
    await admin.close()
  }

  const live = await catalog()
  const cup = live.products.find((p) => p.name === product)
  const session = live.workshops.find((w) => w.name === workshop)
  expect(cup).toBeDefined()
  expect(session).toBeDefined()
  const response = await request.post('/api/checkout', {
    data: {
      idempotencyKey: randomUUID(),
      items: [
        { id: cup!.id, quantity: 1 },
        { id: session!.id, quantity: 2 },
      ],
      customer: {
        name: customer,
        phone: '01000000000',
        email: 'guest@example.test',
        city: 'Giza',
        address: 'Example street',
      },
    },
  })
  expect(response.ok()).toBe(true)
  await button(page, 'Refresh workspace').click()
  await button(page, 'Orders').click()
  await expect(page.getByText('EGP 930')).not.toHaveCount(0)
  const [report] = await Promise.all([page.waitForEvent('download'), button(page, 'Export sales CSV').click()])
  expect(report.suggestedFilename()).toMatch(/^kenzi-sales-.*\.csv$/)
  const stream = await report.createReadStream()
  const lines = []
  for await (const bytes of stream) lines.push(bytes)
  const csv = Buffer.concat(lines).toString('utf8')
  expect(csv).toContain(shop)
  expect(csv).toContain(product)
  expect(csv).toContain(workshop)
  expect(csv).not.toContain(customer)
  expect(csv).not.toContain('guest@example.test')

  await page.getByText(customer, { exact: true }).click()
  await button(page, 'Mark shipped').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByText(customer, { exact: true }).click()
  await expect(page.getByText('shipped', { exact: true })).toBeVisible()
  const booking = page.locator('.dk-order-line').filter({ hasText: workshop })
  await booking.getByRole('button', { name: 'Mark completed' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Workshops').click()
  await page.getByText(workshop, { exact: true }).click()
  await page.getByText('Paid bookings (1)').click()
  await expect(page.getByText(customer, { exact: true })).toBeVisible()
  await expect(page.getByText('2 seats', { exact: true })).toBeVisible()
})
