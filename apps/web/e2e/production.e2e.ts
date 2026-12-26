import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { adoptCat, createInitialGameState } from '../../../packages/core/src/game/index'
import { createPlanTrip } from '../../../packages/core/src/planTrip'
import { planItinerary } from '../../../packages/core/src/itinerary/index'
import { selectTripContent } from '../../../packages/core/src/selection/index'
import type { Destination } from '../../../packages/core/src/assets/index'
import { STARTER_CATALOG, STARTER_DESTINATIONS } from '../../../packages/core/src/assets/starterCatalog'
import { lockStory, STORIES } from '../../../packages/core/src/stories/index'

const seedStory = async (page: Page, elapsed: number, storyIndex = 0, url = '/') => {
  await page.goto(url)
  await expect(page.getByRole('heading', { name: '让它住进家里' })).toBeVisible()
  const now = Date.now()
  const initial = adoptCat(createInitialGameState(now), { id: 'minho', name: '米诺', portraitId: 'minho', adoptedAt: now - 100000 })
  const story = lockStory(STORIES[storyIndex], 'minho', '米诺', now - elapsed, now - elapsed + 1000000)
  const state = { ...initial, travelByCat: { minho: { kind: 'planned', note: '去远方看看。', packedItems: [], itemOutcomes: [], plan: {
    story, itinerary: { destinationId: `story:${story.storyId}`, departsAt: story.departsAt, returnsAt: story.returnsAt, postcardSlots: [], routeKind: 'story', isDetour: false }, content: { postcards: [], souvenirIds: [] },
  } } } }
  await page.evaluate(async (value) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('bravecat')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('state', 'readwrite')
        tx.objectStore('state').put({ key: 'current', state: value })
        tx.oncomplete = () => { db.close(); resolve() }
        tx.onerror = () => reject(tx.error)
      }
    })
  }, state)
  await page.reload()
  await expect(page.getByLabel('米诺的家')).toBeVisible()
}
const openStories = async (page: Page) => {
  await page.getByRole('button', { name: /^相册/ }).click()
  await page.getByRole('button', { name: /^小故事/ }).click()
}

test('正式窄屏：只展示已寄到一幕，可保存单卡，无云入口或请求', async ({ page }) => {
  const external: string[] = []
  page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:19174')) external.push(request.url()) })
  await seedStory(page, 210000)
  await expect(page.locator('.home-art-canvas')).toBeVisible()
  await openStories(page)
  await page.getByRole('button', { name: /米诺.*1\/4 封来信/ }).click()
  await expect(page.getByRole('button', { name: '下一页' })).toBeDisabled()
  await expect(page.getByLabel('故事尾页')).toHaveCount(0)
  await expect(page.locator('.drawer canvas')).toHaveAttribute('width', '1200')
  await expect(page.getByText('这张明信片暂时没有展开')).toHaveCount(0)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '保存或分享这一幕' }).click()
  expect((await download).suggestedFilename()).toContain('值夜观星-第1幕')
  await expect(page.getByText('云同步', { exact: true })).toHaveCount(0)
  await expect(page.getByText('上传照片', { exact: true })).toHaveCount(0)
  expect(external).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/story-first-act-production.png', fullPage: true })
})

test('正式 PWA：离线重载补齐四幕、尾页，全部发布画面缓存可用', async ({ page, context }) => {
  await seedStory(page, 1100000, 1)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await openStories(page)
  await page.getByRole('button', { name: /米诺.*已收齐/ }).click()
  for (let index = 0; index < 4; index++) {
    await expect(page.locator('.drawer canvas')).toHaveAttribute('width', '1200')
    await expect(page.getByText('这张明信片暂时没有展开')).toHaveCount(0)
    await page.getByRole('button', { name: '下一页' }).click()
  }
  await expect(page.getByLabel('故事尾页')).toContainText('船慢慢回到港里')
  await expect(page.getByRole('button', { name: '下一页' })).toBeDisabled()
  const missing = await page.evaluate(async () => {
    const keys = await caches.keys()
    const cache = await caches.open(keys.find(key => key.includes('precache'))!)
    const requests = await cache.keys()
    const stories = requests.filter(request => new URL(request.url).pathname.startsWith('/stories/'))
    const homes = requests.filter(request => new URL(request.url).pathname.startsWith('/home-release/'))
    return { stories: stories.length, homes: homes.length, scenes: requests.filter(request => new URL(request.url).pathname.startsWith('/scenes/')).length }
  })
  expect(missing).toEqual({ stories: 8, homes: 32, scenes: 61 })
  await page.screenshot({ path: 'test-results/story-closing-offline.png', fullPage: true })
})

test('61 幅经典互动、50 幅旅行背景、62 幅旧图和 30 个动作均可离线解码', async ({ page, context }) => {
  const paths = STARTER_CATALOG.destinations
    .flatMap(({ sceneVariants }) => sceneVariants.map(scene => scene.imageSrc))
    .filter(src => src.startsWith('/postcards/'))
  expect(paths).toHaveLength(50)
  expect(paths.every(src => src.endsWith('-v3.webp'))).toBe(true)
  // 从旧文件名独立还原历史配方的 URL，避免清单漏配旧图时测试也随之漏检。
  const artRoot = new URL('../../../packages/core/src/assets/', import.meta.url)
  const original = paths.map(src => src.replace(/-v3\.webp$/, '.webp'))
  const encounters = []
  for (const folder of ['landmarks', 'rights-review']) {
    const directory = `postcards/${folder}/`
    const names = await readdir(new URL(directory, artRoot))
    encounters.push(...names.filter(name => name.endsWith('-encounter.webp')).map(name => '/' + directory + name))
  }
  expect(encounters).toHaveLength(12)
  const classics = STARTER_CATALOG.destinations
    .flatMap(({ sceneVariants }) => sceneVariants.map(scene => scene.interaction?.imageSrc))
    .filter((src): src is string => Boolean(src?.startsWith('/postcards/classics/')))
  expect(classics).toHaveLength(61)
  const checkedAssets = [...classics, ...original, ...encounters]
  const expected = await Promise.all(checkedAssets.map(async src => {
    const bytes = await readFile(new URL(src.slice(1), artRoot))
    return createHash('sha256').update(bytes).digest('hex')
  }))
  const minho = STARTER_CATALOG.portraits[0]
  const poses = [...Object.values(minho.poses), ...Object.values(minho.postcardActions)]
  expect(poses).toHaveLength(30)
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  const hashes = await page.evaluate(async sources => {
    const fingerprints = []
    for (const src of sources) {
      const response = await fetch(src)
      if (!response.ok) throw new Error(`离线缺少 ${src}`)
      const data = await response.blob()
      const image = await createImageBitmap(data)
      image.close()
      const hash = await crypto.subtle.digest('SHA-256', await data.arrayBuffer())
      fingerprints.push(Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join(''))
    }
    return fingerprints
  }, [...paths, ...poses, ...checkedAssets])
  expect(hashes.slice(paths.length + poses.length)).toEqual(expected)
  expect(new Set(hashes).size).toBe(paths.length + poses.length + checkedAssets.length)
})

test('正式 A/B/F 主题与猫窝隧道资源完整，切换后重载保留', async ({ page }) => {
  await seedStory(page, 1100000)
  await page.getByRole('button', { name: '布置家', exact: true }).click()
  for (const name of ['暖胡桃', '月白']) {
    const button = page.getByRole('button', { name: new RegExp(name) })
    await button.click()
    await expect(button).toBeDisabled()
    await expect.poll(async () => page.locator('.home-art-canvas img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
  }
  await page.reload()
  await expect.poll(async () => page.locator('.home-art-canvas img').evaluateAll(images => images.length > 0 && images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
  await expect(page.locator('.home-art-canvas img').first()).toHaveAttribute('src', /f-moonwhite-bluegray/)
  await page.screenshot({ path: 'test-results/home-production.png', fullPage: true })
})

test('Service Worker 更新激活后存档与离线故事仍在', async ({ page, context }) => {
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist')
  let revision = 1
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
      const filename = pathname === '/' ? 'index.html' : pathname.slice(1)
      const file = path.resolve(dist, filename)
      if (!file.startsWith(`${dist}/`)) { response.writeHead(403).end(); return }
      const data = await readFile(file)
      const mime: Record<string, string> = { '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' }
      response.setHeader('Content-Type', mime[path.extname(file)] ?? 'application/octet-stream')
      response.setHeader('Cache-Control', 'no-store')
      response.end(filename === 'sw.js' ? `${data.toString()}\n// upgrade fixture ${revision}\n` : data)
    } catch { response.writeHead(404).end() }
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No test server address')
  try {
    await seedStory(page, 1100000, 0, `http://127.0.0.1:${address.port}`)
    await page.evaluate(async () => { await navigator.serviceWorker.ready })
    await page.reload()
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
    revision = 2
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      const changed = new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }))
      await registration.update()
      await changed
    })
    await context.setOffline(true)
    await page.reload()
    await openStories(page)
    await expect(page.getByRole('button', { name: /米诺.*已收齐/ })).toBeVisible()
    await page.getByRole('button', { name: /米诺.*已收齐/ }).click()
    await expect(page.locator('.drawer canvas')).toHaveAttribute('width', '1200')
  } finally {
    server.closeAllConnections()
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
})

test('正式本地备份包含故事，损坏文件不覆盖，导入后可回看', async ({ page }) => {
  await seedStory(page, 1100000)
  await openStories(page)
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出存档', exact: true }).click()
  const downloaded = await downloadPromise
  const backup = JSON.parse(await readFile((await downloaded.path())!, 'utf8'))
  expect(backup.schemaVersion).toBe(5)
  expect(backup.state.stories.collections[0].acts).toHaveLength(4)
  const input = page.locator('input[type=file]')
  await input.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...backup, schemaVersion: 999 })) })
  await expect(page.locator('.transfer-notice')).toContainText('没有导入')
  await expect(page.getByRole('button', { name: /米诺.*已收齐/ })).toBeVisible()
  await input.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) })
  await expect(page.locator('.transfer-notice')).toHaveText('完整存档已经恢复。')
  await page.reload()
  await openStories(page)
  await page.getByRole('button', { name: /米诺.*已收齐/ }).click()
  await expect(page.locator('.drawer canvas')).toHaveAttribute('width', '1200')
})


const offlinePostcardTest = (title: string, edition: 'first' | 'revisit' | 'work') => test(title, async ({ page, context }) => {
  const wishDestinationId = edition === 'work' ? STARTER_CATALOG.destinations.find(destination => (
    destination.sceneVariants[0].imageSrc.startsWith('/postcards/rights-review/')
  ))?.id : undefined
  if (edition === 'work') expect(wishDestinationId).toBeTruthy()
  const requestedScenes: string[] = []
  page.on('request', request => {
    if (request.resourceType() === 'image' && /^\/(scenes|postcards)\//.test(new URL(request.url()).pathname)) {
      requestedScenes.push(request.url())
    }
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '让它住进家里' })).toBeVisible()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  expect(requestedScenes).toEqual([])
  await context.setOffline(true)
  const now = Date.now()
  const planTrip = createPlanTrip({ planItinerary, selectContent: selectTripContent })
  const request = {
    departsAt: now - 3 * 86400000, destinations: STARTER_DESTINATIONS, wishDestinationId,
    packedItemIds: [], travelerCatId: 'minho', portraitId: 'minho', catalog: STARTER_CATALOG,
  }
  const first = planTrip(request, () => 0)
  const plan = edition === 'revisit' ? planTrip({
    ...request,
    earlierCopyByScene: new Map(first.content.postcards.map(({ recipe }) => [recipe.scene.id, recipe.copy.id])),
  }, () => 0) : first
  if (wishDestinationId) expect(plan.itinerary.destinationId).toBe(wishDestinationId)
  const state = {
    ...adoptCat(createInitialGameState(now), { id: 'minho', name: '米诺', portraitId: 'minho', adoptedAt: 0 }),
    travelByCat: { minho: { kind: 'planned', plan, note: '出门了', packedItems: [], itemOutcomes: [] } },
  }
  expect(state.postcards.received).toHaveLength(0)
  await page.evaluate(async value => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('bravecat')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('state', 'readwrite')
        tx.objectStore('state').put({ key: 'current', state: value })
        tx.oncomplete = () => { db.close(); resolve() }
        tx.onerror = () => reject(tx.error)
      }
    })
  }, state)
  await page.reload()
  await expect(page.locator('.display-postcard canvas').first()).toHaveAttribute('width', '180')
  await expect(page.locator('.display-postcard img')).toHaveCount(0)
  await page.getByRole('button', { name: /^相册/ }).click()
  await page.getByRole('list', { name: '收到的明信片' }).getByRole('button', { name: /^查看.*的明信片$/ }).first().click()
  const canvas = page.locator('.album-detail canvas')
  await expect(canvas).toHaveAttribute('width', '1200')
  const latestCard = plan.content.postcards.at(-1)!.recipe
  const destination: Destination = STARTER_CATALOG.destinations.find(({ id }) => id === plan.itinerary.destinationId)!
  await expect(page.locator('.album-detail .composite-frame')).toHaveAccessibleName(
    `${destination.name}的旅行明信片：${latestCard.copy.text}`,
  )
  const inspiration = page.locator('.album-detail .inspiration')
  if (edition === 'work') {
    expect(destination.work).toBeTruthy()
    await expect(inspiration).toHaveText(`场景灵感来自《${destination.work}》`)
  } else {
    const scene = destination.sceneVariants.find(({ id }) => id === latestCard.scene.id)!
    expect(latestCard.layers[0].src).toBe(`/postcards/classics/${scene.id}-v3.webp`)
    const expected = edition === 'revisit' ? scene.revisit! : scene.interaction!
    expect(latestCard.copy.text).toBe(expected.note)
    expect(latestCard.layers[1].src).toBe(STARTER_CATALOG.portraits[0].postcardActions![expected.action])
    await expect(inspiration).toHaveCount(0)
  }
  await expect.poll(() => canvas.evaluate(node => {
    const pixels = (node as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 1200, 660).data
    return pixels.some((value, index) => index % 4 === 3 && value > 0)
  })).toBe(true)
  await expect(page.locator('.render-error')).toHaveCount(0)
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '保存或分享明信片' }).click()
  const file = await downloadPromise
  expect(file.suggestedFilename()).toMatch(/\.png$/)
  const png = await readFile((await file.path())!)
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(png.length).toBeGreaterThan(10000)
})

offlinePostcardTest('新安装后离线首次收到经典地标互动版，专属来信与 PNG 导出可用', 'first')
offlinePostcardTest('经典地标重游版离线展示第二套互动与来信，PNG 导出可用', 'revisit')
offlinePostcardTest('新安装后离线首次收到作品主题明信片，专属来信与 PNG 导出可用', 'work')

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`完整首页与窗台承托 ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    // Exercise the production activity selection; no development URL override.
    await page.addInitScript(() => {
      crypto.getRandomValues = <T extends ArrayBufferView | null>(array: T): T => {
        if (array instanceof Uint32Array) array.fill(3)
        return array
      }
    })
    await page.goto('/')
    await page.getByRole('button', { name: '让它住进家里', exact: true }).click()
    await expect(page.locator('.room')).toHaveAttribute('data-home-activity', 'gaze')
    for (const [name, id, supportY] of [
      ['鼠尾草', 'a-clear-sage', 880],
      ['暖胡桃', 'b-warm-walnut-gallery', 880],
      ['月白', 'f-moonwhite-bluegray', 750],
    ] as const) {
      if (id !== 'a-clear-sage') {
        await page.getByRole('button', { name: '布置家', exact: true }).click()
        await page.getByRole('button', { name: new RegExp(name) }).click()
        await page.getByRole('button', { name: '布置家', exact: true }).click()
      }
      await page.locator('.home-art-canvas img').evaluateAll(async images => {
        await Promise.all(images.map(image => (image as HTMLImageElement).decode()))
      })
      // The normal production save must acquire permanent bowls without a reset.
      await expect(page.locator('.home-art-cat-item[data-slot="feed"]')).toBeVisible()
      await expect(page.locator('.home-feeding-contents')).toBeVisible()
      const geometry = await page.evaluate(() => {
        const bounds = (selector: string) => {
          const r = document.querySelector(selector)!.getBoundingClientRect()
          return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom }
        }
        const cat = document.querySelector<HTMLImageElement>('.home-art-cat img')!
        const pixels = document.createElement('canvas')
        pixels.width = cat.naturalWidth; pixels.height = cat.naturalHeight
        const ctx = pixels.getContext('2d')!
        ctx.drawImage(cat, 0, 0)
        const data = ctx.getImageData(0, 0, pixels.width, pixels.height).data
        let foot = 0
        for (let y = 0; y < pixels.height; y++) {
          for (let x = 0; x < pixels.width; x++) {
            if (data[(y * pixels.width + x) * 4 + 3] > 32) foot = y
          }
        }
        const pose = bounds('.home-art-cat')
        return {
          canvas: bounds('.home-art-canvas'), room: bounds('.room'),
          copy: bounds('.room-copy'), shell: bounds('.app-shell'),
          paintBottom: pose.y + pose.height * foot / pixels.height,
          control: bounds('.room-copy .portrait-choice-toggle'),
          layers: [...document.querySelectorAll('.home-display-canvas, .home-art-lighting')].map(e => {
            const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }
          }),
          overflow: document.documentElement.scrollWidth > innerWidth,
        }
      })
      expect(Math.abs(geometry.paintBottom - (geometry.canvas.y + geometry.canvas.width * supportY / 1200))).toBeLessThan(2)
      expect(geometry.canvas.bottom).toBeLessThanOrEqual(geometry.copy.y + 1)
      expect(geometry.copy.bottom).toBeLessThanOrEqual(geometry.room.bottom + 1)
      expect(geometry.control.height).toBeGreaterThanOrEqual(44)
      expect(geometry.overflow).toBe(false)
      for (const layer of geometry.layers) {
        expect(Math.abs(layer.x - geometry.canvas.x)).toBeLessThan(1)
        expect(Math.abs(layer.y - geometry.canvas.y)).toBeLessThan(1)
        expect(Math.abs(layer.width - geometry.canvas.width)).toBeLessThan(1)
        expect(Math.abs(layer.height - geometry.canvas.height)).toBeLessThan(1)
      }
      if (viewport.width === 1280) expect(geometry.shell.bottom).toBeLessThanOrEqual(viewport.height - 10)
      await page.screenshot({ path: `test-results/home-visual-${id}-${viewport.width}.png`, fullPage: true })
    }
  })
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
  test(`鱼干不遮挡窗台承托且可收取 ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => {
      crypto.getRandomValues = <T extends ArrayBufferView | null>(array: T): T => {
        if (array instanceof Uint32Array) array.fill(3)
        return array
      }
    })
    await page.goto('/')
    const now = Date.now()
    const initial = adoptCat(createInitialGameState(now), { id: 'minho', name: 'Minho', portraitId: 'minho', adoptedAt: now })
    for (const theme of ['a-clear-sage', 'b-warm-walnut-gallery', 'f-moonwhite-bluegray'] as const) {
      for (const amount of [17, 1, 24]) {
        const state = { ...initial, economy: { ...initial.economy, windowsillTreats: amount }, homeCustomization: { ...initial.homeCustomization, homeThemeId: theme } }
        await page.evaluate(async value => {
          await new Promise<void>((resolve, reject) => {
            const request = indexedDB.open('bravecat')
            request.onerror = () => reject(request.error)
            request.onsuccess = () => {
              const db = request.result
              const tx = db.transaction('state', 'readwrite')
              tx.objectStore('state').put({ key: 'current', state: value })
              tx.oncomplete = () => { db.close(); resolve() }
              tx.onerror = () => reject(tx.error)
            }
          })
        }, state)
        await page.reload()
        await expect(page.locator('.room')).toHaveAttribute('data-home-activity', 'gaze')
        const button = page.getByRole('button', { name: `收取窗台上的 ${amount} 条小鱼干` })
        await expect(button).toBeVisible()
        await page.locator('.room img').evaluateAll(async images => Promise.all(images.map(image => (image as HTMLImageElement).decode())))
        if (amount === 17) await page.screenshot({ path: `test-results/item-integration-${theme}-${viewport.width}.png`, fullPage: true })
        const geometry = await button.evaluate(element => {
          const r = element.getBoundingClientRect()
          const cat = document.querySelector<HTMLImageElement>('.home-art-cat img')!
          const c = cat.getBoundingClientRect()
          const canvas = document.createElement('canvas')
          canvas.width = cat.naturalWidth; canvas.height = cat.naturalHeight
          const ctx = canvas.getContext('2d')!
          ctx.drawImage(cat, 0, 0)
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
          let right = 0
          for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
            if (data[(y * canvas.width + x) * 4 + 3] > 32) right = Math.max(right, x)
          }
          const style = getComputedStyle(element)
          return { width: r.width, height: r.height, left: r.left, catRight: c.left + right / canvas.width * c.width,
            background: style.backgroundColor, backgroundImage: style.backgroundImage,
            overflow: document.documentElement.scrollWidth > innerWidth }
        })
        expect(geometry.background).toBe('rgba(0, 0, 0, 0)')
        expect(geometry.backgroundImage).toBe('none')
        expect(geometry.left).toBeGreaterThan(geometry.catRight)
        expect(geometry.width).toBeGreaterThanOrEqual(44)
        expect(geometry.height).toBeGreaterThanOrEqual(44)
        expect(geometry.overflow).toBe(false)
        await button.focus()
        await expect(button).toBeFocused()
        if (amount === 17 && theme === 'a-clear-sage') await page.screenshot({ path: `test-results/treat-focus-${viewport.width}.png`, fullPage: true })
        if (amount === 1) await button.click()
        else await page.keyboard.press('Enter')
        await expect(page.locator('.treat-balance')).toHaveAttribute('aria-label', `共有 ${12 + amount} 条小鱼干`)
        await expect(page.locator('.windowsill')).toBeDisabled()
        await expect(page.locator('.windowsill')).toBeHidden()
        if (amount === 17 && theme === 'a-clear-sage') {
          await page.screenshot({ path: `test-results/treat-collected-${viewport.width}.png`, fullPage: true })
          if (viewport.width === 320) {
            await page.getByRole('button', { name: /^相册/ }).scrollIntoViewIfNeeded()
            await page.screenshot({ path: 'test-results/item-short-mobile-scrolled.png' })
          }
        }
      }
    }
  })
}
