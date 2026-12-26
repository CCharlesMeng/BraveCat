import { expect, test, type Page } from '@playwright/test'
import { PRODUCTION_STARTER_CATALOG as catalog } from '../../../packages/core/src/assets/starterCatalog'
import { adoptCat, createInitialGameState } from '../../../packages/core/src/game'
import { REVISIT_MESSAGE } from '../../../packages/core/src/footprints'
import { selectTripContent } from '../../../packages/core/src/selection'
import type { ReceivedPostcard } from '../../../packages/core/src/postcards'

const seedAlbum = async (page: Page, locations: number[]) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '让它住进家里' })).toBeVisible()
  const now = Date.now()
  const state = adoptCat(createInitialGameState(now), {
    id: 'minho', portraitId: 'minho', name: '米诺', adoptedAt: now - 86400000,
  })
  const received: ReceivedPostcard[] = []
  for (const index of locations) {
    const destination = catalog.destinations[index]
    const destinationId = destination.id
    const revealAt = now - (locations.length - received.length) * 10000
    const { recipe } = selectTripContent({
      catalog: { ...catalog, destinations: [{ ...destination, sceneVariants: [destination.sceneVariants[0]] }] },
      itinerary: {
        destinationId, departsAt: revealAt - 1, returnsAt: revealAt + 1, routeKind: 'wish',
        isDetour: false, postcardSlots: [{ destinationId, revealAt }],
      },
      travelerCatId: 'minho', portraitId: 'minho',
      recentPostcardRecipes: received.map(card => card.recipe),
    }, () => 0).postcards[0]
    received.push({
      destinationId, recipe, revealAt, isRead: false,
      tripId: 'trip-' + revealAt, id: 'card-' + revealAt,
    })
  }
  await page.evaluate(value => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('bravecat')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('state', 'readwrite')
      tx.objectStore('state').put({ key: 'current', state: value })
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
  }), { ...state, postcards: { received } })
  await page.reload()
  await expect(page.getByLabel('米诺的家')).toBeVisible()
  return received
}

test('重游集齐两封不同来信，足迹可回看，读过后首页不再提示', async ({ page }) => {
  const letters = await seedAlbum(page, [1, 3, 5, 7, 19, 24, 0, 0])
  const drawer = page.locator('.drawer')
  const album = page.getByRole('button', { name: /^相册/ })
  await expect(page.locator('.status-line')).toContainText(REVISIT_MESSAGE)
  await album.click()
  await expect(drawer.locator('.revisit-seal')).toHaveCount(1)
  await expect(drawer.locator('.footprint-summary')).toContainText('相遇 8 / 222')
  await drawer.locator('.postcard-thumbnail img').evaluateAll(images =>
    Promise.all(images.map(image => (image as HTMLImageElement).decode())))
  await page.screenshot({ path: 'test-results/footprint-postcards.png', animations: 'disabled' })
  await drawer.locator('.footprint-summary').click()
  const map = drawer.getByRole('group', { name: '足迹地图' })
  await expect(map.getByRole('button')).toHaveCount(7)
  await map.getByRole('button', { name: /^亚洲/ }).click()
  const place = drawer.getByRole('button', { name: /故宫角楼，已收集 2\/4/ })
  await place.click()
  const latest = drawer.getByRole('button', { name: /查看故宫角楼的第 1 封来信/ })
  await expect(latest).toBeVisible()
  await page.screenshot({ path: 'test-results/footprint-map.png' })
  await latest.click()
  await expect(drawer.locator('.album-detail')).toContainText(REVISIT_MESSAGE)
  await expect(drawer.locator('.album-detail canvas')).toHaveAttribute('width', '1200')
  await expect(drawer.locator('.composite-frame')).toHaveAccessibleName('故宫角楼的旅行明信片：' + letters.at(-1)!.recipe.copy.text)
  await page.screenshot({ path: 'test-results/footprint-surprise.png' })
  await drawer.getByRole('button', { name: '返回足迹' }).click()
  await drawer.getByRole('button', { name: /查看故宫角楼的第 2 封来信/ }).click()
  await expect(drawer.locator('.album-detail')).not.toContainText(REVISIT_MESSAGE)
  await page.reload()
  await expect(page.getByLabel('米诺的家')).toBeVisible()
  await expect(page.locator('.status-line')).not.toContainText(REVISIT_MESSAGE)
  await album.click()
  await expect(drawer.locator('.revisit-seal')).toHaveCount(1)
})

test('空相册可探索全部分区和作品灵感地点，不提前展示来信', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await seedAlbum(page, [])
  await page.getByRole('button', { name: /^相册/ }).click()
  await page.getByRole('button', { name: /^足迹/ }).click()
  const regions = page.getByRole('group', { name: '足迹地图' }).getByRole('button')
  await expect(regions).toHaveCount(7)
  for (const button of await regions.all()) {
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(await page.locator('.drawer-content:visible').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  }
  await expect(page.getByText('北京大观园', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /第 1 封来信/ })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/footprint-empty.png' })
})
