import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { createGameController, DEFAULT_TRIP_RHYTHM } from './index'
import { PRODUCTION_STARTER_CATALOG as catalog } from '../assets/starterCatalog'
import { adoptCat, createInitialGameState, type GameState } from '../game'
import { createIndexedDbSaveStore } from '../save'
import type { PostcardRecipe } from '../selection'

const day = 86_400_000
const now = 14 * day

// 同一出发种子只改变已收到的来信，经过真实读档、行程规划和选景。
const depart = async (destinationId: string, history: [PostcardRecipe, number][] = []) => {
  const saved = adoptCat(createInitialGameState(now), {
    id: 'minho', name: '米诺', portraitId: 'minho', adoptedAt: 0,
  })
  const db = createIndexedDbSaveStore<GameState>(crypto.randomUUID())
  await db.save({
    ...saved,
    economy: { ...saved.economy, packs: { minho: [{ kind: 'toy', itemId: 'small-blanket' }] } },
    travelByCat: { minho: {
      kind: 'waiting', schedule: { departsAt: now, readyAt: now - 1000 }, tripSeed: 1,
    } },
    postcards: {
      received: history.map(([recipe, revealAt], i) => ({
        recipe, destinationId, revealAt, isRead: true, id: `letter-${i}`, tripId: `trip-${i}`,
      })),
    },
  })
  const controller = createGameController({
    createSaveStore: () => db,
    realNow: () => now,
    random: { nextUint32: () => 1 },
  }, {
    catalog,
    destinations: [{ id: destinationId, region: 'asia' }],
    rhythm: { ...DEFAULT_TRIP_RHYTHM, postcardCount: [1, 1] },
  })
  expect((await controller.hydrate()).loadFailed).toBe(false)
  const travel = controller.getSnapshot().game.travelByCat.minho
  if (travel?.kind !== 'planned') throw new Error('未生成旅程')
  return travel.plan.content
}

it('经典地标跨七天仍轮换上次互动，只有近期来信影响选景', async () => {
  const destination = catalog.destinations[0]
  const original = await depart(destination.id)
  const first = original.postcards[0].recipe
  const scene = destination.sceneVariants.find(scene => scene.id === first.scene.id)!
  const recent = await depart(destination.id, [[first, now - 7 * day + 1]])
  expect(recent.postcards[0].recipe.scene.id).not.toBe(first.scene.id)
  const next = await depart(destination.id, [[first, now - 7 * day]])
  const second = next.postcards[0].recipe
  expect(second.scene.id).toBe(first.scene.id)
  expect(second.copy.text).toBe(scene.revisit!.note)
  expect(next.souvenirIds).toEqual(original.souvenirIds)
  expect(await depart(destination.id, [[first, day], [second, 2 * day]])).toEqual(original)
  expect(await depart(destination.id, [[second, 2 * day], [first, day]])).toEqual(original)
})

it.each([25, 32])('扩展目的地 %i 隔周再访也会收到另一套动作和来信', async index => {
  const { id } = catalog.destinations[index]
  const first = (await depart(id)).postcards[0].recipe
  const second = (await depart(id, [[first, day]])).postcards[0].recipe
  expect(second.scene.id).toBe(first.scene.id)
  expect(second.copy.text).not.toBe(first.copy.text)
  expect(second.layers[1].src).not.toBe(first.layers[1].src)
  expect((await depart(id, [[second, 2 * day], [first, day]])).postcards[0].recipe).toEqual(first)
})
