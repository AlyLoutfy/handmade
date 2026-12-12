import { test, expect, type Page } from '@playwright/test'

async function verifyMotion(page: Page, running: boolean) {
  const river = page.locator('.river-life')
  await expect
    .poll(() =>
      river.evaluate((node) => {
        const animations = node.getAnimations({ subtree: true })
        // A pause is applied on the next frame. Wait for the compositor
        // before sampling positions or recording a change in play state.
        if (!animations.length || animations.some((a) => a.pending)) return 'transitioning'
        const state = animations[0].playState
        return animations.every((a) => a.playState === state) ? state : 'transitioning'
      }),
    )
    .toBe(running ? 'running' : 'paused')
}

test('Village animates the sailboats and both kilns only while in view', async ({ page }) => {
  await page.goto('/?design=18')
  const scene = page.locator('.river')
  await expect(scene).toHaveAttribute('data-running', 'true')
  await expect(scene.locator('.kiln-plume')).toHaveCount(2)
  await expect(scene.locator('.felucca')).toHaveCount(3)
  await verifyMotion(page, true)
  const motion = () =>
    scene.locator('.felucca, .kiln-plume').evaluateAll((els) => els.map((el) => getComputedStyle(el).transform))
  const first = await motion()
  await expect.poll(async () => (await motion()).every((m, i) => m !== first[i])).toBe(true)
  await page.getByRole('button', { name: 'Pause village animation' }).click()
  await verifyMotion(page, false)
  const paused = await motion()
  await page.getByRole('button', { name: 'Discover The Loom House' }).click()
  await expect(page.locator('.village-visit')).toContainText('The Loom House')
  expect(await motion()).toEqual(paused)
  await page.getByRole('button', { name: 'Play village animation' }).click()
  await verifyMotion(page, true)
  await page.locator('.switch-label').click()
  await verifyMotion(page, false)
  await page.keyboard.press('Escape')
  await verifyMotion(page, true)
  await page.locator('.sitefooter').scrollIntoViewIfNeeded()
  await verifyMotion(page, false)
  await scene.scrollIntoViewIfNeeded()
  await verifyMotion(page, true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await verifyMotion(page, false)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await verifyMotion(page, true)
})

test('Village respects reduced motion, supports opt-in, and loads a smaller phone image', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?design=18')
  const scene = page.locator('.river')
  const img = scene.locator('img')
  await img.evaluate((el: HTMLImageElement) => el.decode())
  expect(await img.evaluate((el: HTMLImageElement) => el.currentSrc)).toContain('island-720.webp')
  await verifyMotion(page, false)
  await page.getByRole('button', { name: 'Play village animation' }).click()
  await verifyMotion(page, true)
  await page.getByRole('button', { name: 'Next studio' }).click()
  await expect(page.locator('.village-visit')).toContainText('Dar Leather')
})
