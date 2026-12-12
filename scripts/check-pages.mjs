import { chromium } from 'playwright'
import express from 'express'
import { once } from 'node:events'
import assert from 'node:assert/strict'

const remote = process.argv[2]
let server
let base = remote
if (!base) {
  const app = express()
  app.use('/handmade', express.static('dist-pages'))
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port + '/handmade/'
}
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined })
try {
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1366, height: 920 }, reducedMotion: 'reduce' })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400 || new URL(r.url()).pathname.includes('/api/'))
      errors.push(r.status() + ' ' + r.url())
  })
  await page.goto(base)
  await page.waitForSelector('.atelier')
  assert.equal(await page.locator('.switcher .option').count(), 20)
  for (let i = 1; i <= 20; i++) {
    await page
      .locator('.switcher .option')
      .nth(i - 1)
      .click()
    await page.waitForSelector('.t' + i + ' main h1')
    assert.equal(new URL(page.url()).searchParams.get('design'), String(i))
    await page.locator('.shoplink button').first().click()
    await page.waitForSelector('.t' + i + ' .shop-page h1')
    assert.equal(await page.locator('.piece').count(), 12)
    assert.equal(
      await page.locator('.category-filter button[aria-pressed=true]').evaluate((btn) => {
        const style = getComputedStyle(btn)
        return style.color !== style.backgroundColor
      }),
      true,
      'Selected category is unreadable on ' + i,
    )
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      'Shop overflow on ' + i,
    )
    await page.locator('.topbar .wordmark').click()
    await page.waitForSelector('.t' + i + ' .categories')
  }
  await page.setViewportSize({ width: 375, height: 800 })
  await page.reload()
  await page.waitForSelector('.t20 .sculpt')
  await page.locator('.switch-label').click()
  await page.waitForSelector('.picker[open]')
  assert.equal(await page.locator('.preview-grid button').count(), 20)
  await page.locator('.preview-grid img').evaluateAll((imgs) => Promise.all(imgs.map((i) => i.decode())))
  await page.locator('.picker-groups button').last().click()
  assert.equal(await page.locator('.preview-grid button').count(), 10)
  await page.locator('.preview-grid button').first().click()
  await page.waitForSelector('.t11 .room')
  await page.getByRole('button', { name: 'Switch to evening' }).click()
  await page.waitForSelector('.room.after-hours')
  await page.locator('.switch-label').click()
  await page.locator('.picker-groups button').nth(1).click()
  await page.locator('.preview-grid button').nth(7).click()
  await page.waitForSelector('.t8 .postcard')
  await page.getByRole('button', { name: 'Next design' }).click()
  await page.waitForSelector('.t9 .bloom')
  await page.locator('.category-list button').first().click()
  await page.waitForSelector('.shop-heading h1')
  await page.reload()
  await page.waitForSelector('.t9 .shop-heading h1')
  assert.equal(await page.locator('.shop-heading h1').innerText(), 'Ceramics')
  await page.locator('.piece-open').first().click()
  await page.getByRole('button', { name: 'Add to bag' }).click()
  await page.waitForSelector('.bag-lines')
  assert(
    await page
      .locator('dialog[open]')
      .getByText(/Design preview/)
      .isVisible(),
  )
  assert.equal(await page.locator('a[href^="/seller"],a[href^="/admin"]').count(), 0)
  await page.goto(new URL('?design=11&gallery=11-20', base).href)
  await page.waitForSelector('.picker[open] .pick-design')
  assert.equal(await page.locator('.preview-grid button').count(), 10)
  await page.locator('.preview-grid button').last().click()
  await page.waitForSelector('.t20 .sculpt')
  await page.getByRole('button', { name: 'Next design' }).click()
  await page.waitForSelector('.t1 .atelier')
  assert.deepEqual(errors, [])
  console.log(
    'Verified all twenty designs, shop views, picker thumbnails, deep links and sample-only bag at ' + base,
  )
} finally {
  await browser.close()
  server?.close()
}
