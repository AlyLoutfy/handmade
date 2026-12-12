import { test, expect, type Page } from '@playwright/test'

test.use({ viewport: { width: 1440, height: 960 } })

async function checkProduct(page: Page, name: string) {
  await expect(page).toHaveURL(/\/product\//)
  await expect(page.locator('.detail-info h1')).toHaveText(name)
}

test('Radio pauses the record and opens the product on the next sleeve', async ({ page }) => {
  await page.goto('/?design=12')
  await page.getByRole('button', { name: 'Pause rotation' }).click()
  await expect(page.getByRole('button', { name: 'Play rotation' })).toBeVisible()
  await expect(page.locator('.radio-track')).toContainText('Sahara Linen Lamp')
  await page.getByRole('button', { name: 'Next track' }).click()
  await expect(page.locator('.radio-track')).toContainText('Oasis Kilim Rug')
  await page.getByRole('button', { name: /^View Oasis Kilim Rug,/ }).click()
  await checkProduct(page, 'Oasis Kilim Rug')
})

test('Arcade reveals a random pick after the claw animation and links to that exact piece', async ({
  page,
}) => {
  await page.goto('/?design=14')
  await page.getByRole('button', { name: 'Play claw machine' }).click()
  const pick = page.getByRole('button', { name: /your lucky pick/i })
  await expect(pick).toBeVisible()
  await expect(page.getByRole('button', { name: /play again/i })).toBeEnabled()
  const name = await pick.locator('strong').innerText()
  await pick.click()
  await checkProduct(page, name)
})

test('Cosmos shifts the constellation and opens a newly visible product', async ({ page }) => {
  await page.goto('/?design=16')
  const mug = page.getByRole('button', { name: /^View Cobalt Stripe Mug,/ })
  await expect(page.locator('.cosmos-orb')).toHaveCount(6)
  await expect(mug).toHaveCount(0)
  await page.getByRole('button', { name: /shift the stars/i }).click()
  await mug.click()
  await checkProduct(page, 'Cobalt Stripe Mug')
})

test.describe('touch discovery', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, reducedMotion: 'reduce' })

  test('Viewfinder advances to the wheel and opens the ceramics shelf', async ({ page }) => {
    await page.goto('/?design=13')
    await expect(page.locator('.vf-destination')).toContainText('The loom')
    await page.getByRole('button', { name: 'Next frame' }).tap()
    const destination = page.getByRole('button', { name: /shop ceramics/i })
    await expect(destination).toContainText('The wheel')
    await destination.tap()
    await expect(page.locator('.shop-heading h1')).toHaveText('Ceramics')
    // Other suites may approve another ceramic while this shared demo server is running.
    const pieces = page.locator('.piece-open strong')
    await expect(pieces).toContainText(['Dune Vessel Duo', 'Cobalt Stripe Mug'])
    await expect(pieces.filter({ hasText: 'Sienna Saddle Bag' })).toHaveCount(0)
  })

  test('Cabinet closes a drawer and shows the details of a different find', async ({ page }) => {
    await page.goto('/?design=15')
    const first = page.getByRole('button', { name: 'Leather drawer 1' })
    await first.tap()
    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.cab-item h2')).toHaveText('Sienna Saddle Bag')
    await page.getByRole('button', { name: 'Close drawer' }).tap()
    await expect(first).toHaveAttribute('aria-pressed', 'false')
    await page.getByRole('button', { name: 'Ceramics drawer 2' }).tap()
    await expect(page.locator('.cab-item h2')).toHaveText('Dune Vessel Duo')
    await page.getByRole('button', { name: /view piece/i }).tap()
    await checkProduct(page, 'Dune Vessel Duo')
  })

  test('Loom remixes the patchwork and makes the new tiles shoppable', async ({ page }) => {
    await page.goto('/?design=17')
    const quilt = page.locator('.loom-quilt')
    const tiles = quilt.getByRole('button', { name: /^View / })
    await expect(tiles).toHaveCount(4)
    await expect(tiles.first()).toHaveAccessibleName(/^View Cobalt Stripe Mug,/)
    await quilt.getByRole('button', { name: /remix/i }).tap()
    await expect(tiles.first()).toHaveAccessibleName(/^View Siwa Market Basket,/)
    await tiles.first().tap()
    await checkProduct(page, 'Siwa Market Basket')
  })
})

test('Room switches on the lamp and opens the chair preview', async ({ page }) => {
  await page.goto('/?design=11')
  await page.getByRole('button', { name: 'Switch to evening' }).click()
  await expect(page.locator('.room-night')).toHaveCSS('opacity', '1')
  await page.getByRole('button', { name: 'Preview Nakhla Lounge Chair' }).click()
  await page.locator('.room-tag button').first().click()
  await checkProduct(page, 'Nakhla Lounge Chair')
})
test('Island pins open the matching maker on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?design=18')
  await page.getByRole('button', { name: 'Discover The Loom House' }).click()
  await expect(page.locator('.village-visit')).toContainText('The Loom House')
  await page.locator('.village-visit').click()
  await expect(page.locator('.page-intro h1')).toHaveText('The Loom House')
})
test('Bureau switches wallpaper and opens a different file', async ({ page }) => {
  await page.goto('/?design=19')
  await page.getByRole('button', { name: 'Set mint wallpaper' }).click()
  await expect(page.locator('.bureau')).toHaveCSS('background-color', 'rgb(169, 220, 191)')
  const file = page.locator('.bu-open')
  const old = await file.getAttribute('aria-label')
  await page.getByRole('button', { name: 'Next file' }).click()
  await expect(file).not.toHaveAttribute('aria-label', old!)
  const label = await page.locator('.bu-tools button').nth(1).innerText()
  await file.click()
  await checkProduct(page, label)
})
test('Sculpt molds, paints and downloads a working PNG of the vase', async ({ page }) => {
  await page.goto('/?design=20')
  const vase = page.getByRole('slider', { name: 'Rotate vase' })
  await expect(vase).toBeVisible()
  const image = () => page.locator('.sculpt canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL())
  const blue = await image()
  expect(blue.length).toBeGreaterThan(40000)
  await page.getByRole('button', { name: 'Tall vase' }).click()
  await page.getByRole('button', { name: 'Jade glaze' }).click()
  await vase.press('ArrowRight')
  await expect(vase).toHaveAttribute('aria-valuetext', 'Tall vase in Jade, 5 degrees')
  await expect.poll(async () => (await image()) !== blue).toBe(true)
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download vase' }).click(),
  ])
  expect(file.suggestedFilename()).toBe('kenzi-Tall-Jade.png')
  expect(await file.failure()).toBeNull()
  await page.getByRole('button', { name: /Try it in person/ }).click()
  await expect(page.locator('.detail-info h1')).toHaveText('Clay on the Wheel')
})
