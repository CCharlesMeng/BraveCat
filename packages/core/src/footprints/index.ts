import type { AssetCatalog } from '../assets'
import type { GameState } from '../game'
import type { ReceivedPostcard } from '../postcards'

export * from './atlas'

export const REVISIT_MESSAGE = '咪又遇见了上次的老朋友。'

export interface FootprintPlace {
  id: string
  name: string
  visited: boolean
  collected: number
  total: number
  /** 包括重复和历史来信，按邮戳从新到旧排列。 */
  cardIds: string[]
  cardLabels: string[]
}

export interface Footprints {
  visited: number
  collected: number
  total: number
  places: FootprintPlace[]
  /** 每景首次集齐两种互动时收到的那张卡。 */
  surpriseIds: Set<string>
}

const sceneLabel = (id: string, index: number) => {
  if (id.endsWith('--day-signature')) return '日景'
  if (id.endsWith('--golden-hour')) return '暮色'
  if (id.endsWith('--companion-rare')) return '旅伴'
  return `第 ${index + 1} 景`
}

/** 从已收到的配方还原全家足迹，不把另一个进度副本写入存档。 */
export const getFootprints = (
  received: GameState['postcards']['received'],
  catalog: AssetCatalog,
): Footprints => {
  const byPlace = new Map<string, ReceivedPostcard[]>()
  for (const card of received) {
    const group = byPlace.get(card.destinationId)
    if (group) group.push(card)
    else byPlace.set(card.destinationId, [card])
  }

  const surpriseIds = new Set<string>()
  const places = catalog.destinations.map(({ id, name, sceneVariants }) => {
    // 经典地标有两套专用动作；扩展系列的第二封使用场景本身的动作和来信。
    // 复用选景时保存的 copy.id，附言、形象和美术版本变化都不额外计数。
    const scenes = new Map(sceneVariants.filter(scene => scene.interaction).map((scene, i) => {
      const base = `scene-note:${scene.id}`
      return [scene.id, {
        label: sceneLabel(scene.id, i),
        first: `${base}:${scene.interaction!.action}`,
        second: scene.revisit ? `${base}:${scene.revisit.action}` : base,
      }]
    }))
    const seen = new Set<string>()
    const cards = (byPlace.get(id) ?? []).sort((a, b) => a.revealAt - b.revealAt)
    const cardLabels = cards.map(({ id: cardId, recipe }) => {
      const scene = scenes.get(recipe.scene.id)
      const version = recipe.copy.id
      if (!scene || (version !== scene.first && version !== scene.second)) return '旧照'

      const first = version === scene.first
      if (!seen.has(version) && seen.has(first ? scene.second : scene.first)) {
        surpriseIds.add(cardId)
      }
      seen.add(version)
      return `${scene.label} · ${first ? '初遇' : '重游'}`
    })
    return {
      id, name, visited: cards.length > 0, collected: seen.size, total: scenes.size * 2,
      cardIds: cards.map(card => card.id).reverse(),
      cardLabels: cardLabels.reverse(),
    }
  })
  return {
    visited: places.filter(place => place.visited).length,
    collected: places.reduce((sum, place) => sum + place.collected, 0),
    total: places.reduce((sum, place) => sum + place.total, 0),
    places,
    surpriseIds,
  }
}
