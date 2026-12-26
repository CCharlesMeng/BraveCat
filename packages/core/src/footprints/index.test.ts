import { describe, expect, it } from 'vitest'
import type { Destination, SceneVariant } from '../assets'
import {
  DEVELOPMENT_LATEST_ART_CATALOG,
  PRODUCTION_STARTER_CATALOG as catalog,
} from '../assets/starterCatalog'
import { createInitialGameState, restoreGameState } from '../game'
import type { ReceivedPostcard } from '../postcards'
import { selectTripContent, type SelectionRequest } from '../selection'
import { ATLAS_REGIONS, atlasRegionOf, getFootprints } from './index'

// 限定一个场景，仍由游戏选取器生成两次真实配方，覆盖两套不同的轮换机制。
const drawPair = (destination: Destination, scene: SceneVariant): ReceivedPostcard[] => {
  const destinationId = destination.id
  const request: SelectionRequest = {
    catalog: { ...catalog, destinations: [{ ...destination, sceneVariants: [scene] }] },
    travelerCatId: 'cat', portraitId: 'minho',
    itinerary: {
      destinationId, departsAt: 1, returnsAt: 3, routeKind: 'wish', isDetour: false,
      postcardSlots: [{ destinationId, revealAt: 2 }],
    },
  }
  const received: ReceivedPostcard[] = []
  for (const revealAt of [10, 20]) {
    const { recipe } = selectTripContent({
      ...request, recentPostcardRecipes: received.map(card => card.recipe),
    }, () => 0).postcards[0]
    received.push({
      id: `${scene.id}-${revealAt}`, destinationId, tripId: `cat-${revealAt}`,
      recipe, revealAt, isRead: false,
    })
  }
  return received
}

describe('足迹与相遇', () => {
  const palace = catalog.destinations[0]
  const [first, second] = drawPair(palace, palace.sceneVariants[0])

  it('空相册显示所有目的地，正式和开发目录均有 222 封可收集来信', () => {
    for (const source of [catalog, DEVELOPMENT_LATEST_ART_CATALOG!]) {
      const progress = getFootprints([], source)
      expect(progress).toMatchObject({ visited: 0, collected: 0, total: 222 })
      expect(progress.places).toHaveLength(50)
      expect(progress.places[0]).toMatchObject({ visited: false, total: 4, cardIds: [] })
      expect(progress.places[1].total).toBe(6)
      expect(new Set(progress.places.map(place => atlasRegionOf(place.id))))
        .toEqual(new Set(ATLAS_REGIONS.map(region => region.id)))
    }
  })

  it('读档后 111 景各有一次惊喜，包括扩展系列的基础动作重游信', () => {
    const received = catalog.destinations.flatMap(place => (
      place.sceneVariants.flatMap(scene => drawPair(place, scene))
    ))
    const state = JSON.parse(JSON.stringify({ ...createInitialGameState(30), postcards: { received } }))
    const saved = restoreGameState(state, 30, catalog)
    const progress = getFootprints(saved.postcards.received, catalog)
    expect(progress).toMatchObject({ visited: 50, collected: 222, total: 222 })
    expect(progress.places.every(place => place.collected === place.total)).toBe(true)
    expect(progress.surpriseIds).toEqual(new Set(received.filter(c => c.revealAt === 20).map(c => c.id)))
  })

  it('按邮戳处理乱序补收，不修改相册；附言和重复重游不增加相遇次数', () => {
    const duplicate = {
      ...first, id: 'snack', revealAt: 11,
      recipe: { ...first.recipe, copy: { ...first.recipe.copy, text: first.recipe.copy.text + '小鱼饼真香。' } },
    }
    const later = { ...second, id: 'later', revealAt: 30 }
    const received = Object.freeze([later, duplicate, second, first])
    const progress = getFootprints(received, catalog)
    expect(progress).toMatchObject({ visited: 1, collected: 2 })
    expect(progress.places[0]).toMatchObject({
      visited: true, collected: 2, total: 4,
      cardIds: [later.id, second.id, duplicate.id, first.id],
      cardLabels: ['日景 · 重游', '日景 · 重游', '日景 · 初遇', '日景 · 初遇'],
    })
    expect(progress.surpriseIds).toEqual(new Set([second.id]))
  })

  it('同地不同景不拼成一对，单独留存的第二套也保留重游标签', () => {
    const [, dusk] = drawPair(palace, palace.sceneVariants[1])
    const progress = getFootprints([first, dusk], catalog)
    expect(progress.collected).toBe(2)
    expect(progress.places[0].cardLabels).toEqual(['暮色 · 重游', '日景 · 初遇'])
    expect(progress.surpriseIds.size).toBe(0)
  })

  it('旧存档、原画和归档场景仍能回看，且不会代替当前互动', () => {
    const scene = palace.sceneVariants[0]
    const old = {
      id: 'legacy', destinationId: palace.id, tripId: 'cat-1', revealAt: 1, isRead: true,
      sceneVariantId: scene.id, portraitId: 'minho', pose: scene.compositionSlot.pose, note: scene.note,
    }
    const original = {
      ...first, id: 'original', revealAt: 2,
      recipe: { ...first.recipe, copy: { id: `scene-note:${scene.id}`, text: scene.note! } },
    }
    const archived = {
      ...first, id: 'archived', revealAt: 3,
      recipe: { ...first.recipe, scene: { id: 'retired', revision: 'v0' } },
    }
    const { postcards } = restoreGameState({
      ...createInitialGameState(30), postcards: { received: [old, original, archived] },
    }, 30, catalog)
    const progress = getFootprints(postcards.received, catalog)
    expect(progress).toMatchObject({ visited: 1, collected: 0 })
    expect(progress.places[0].cardIds).toEqual(['archived', 'original', 'legacy'])
    expect(progress.places[0].cardLabels).toEqual(['旧照', '旧照', '旧照'])
    expect(getFootprints([...postcards.received, first], catalog).surpriseIds.size).toBe(0)
  })
})
