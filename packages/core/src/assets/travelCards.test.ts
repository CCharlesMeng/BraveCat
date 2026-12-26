import { assert, describe, expect, it } from 'vitest'
import { planItinerary } from '../itinerary'
import { createPlanTrip } from '../planTrip'
import { isPostcardRecipe, restoreSelectedPostcard, selectTripContent } from '../selection'
import { PORTRAIT_POSES, type AssetCatalog, type Portrait } from './index'
import landmarks from './postcards/landmarks/cards.js'
import references from './postcards/rights-review/cards.js'
import {
  DEVELOPMENT_LATEST_ART_CATALOG,
  PRODUCTION_STARTER_CATALOG,
  STARTER_DESTINATIONS,
} from './starterCatalog'
import { TRAVEL_CARDS } from './travelCards'

const planTrip = createPlanTrip({ planItinerary, selectContent: selectTripContent })

describe('旅行明信片扩展', () => {
  it('四种题材共 50 幅独立画面和来信，所有作品相关图片集中在同一目录', () => {
    expect(TRAVEL_CARDS).toHaveLength(25)
    expect(new Set(TRAVEL_CARDS.map(card => card.category))).toEqual(
      new Set(['landmark', 'literature', 'film', 'anime']),
    )
    const images = new Set<string>()
    const notes = new Set<string>()
    for (const card of TRAVEL_CARDS) {
      expect(card.scenes).toHaveLength(2)
      expect(new Set(card.scenes.map(s => s.compositionSlot.pose)).size).toBe(2)
      expect(Boolean(card.work?.trim())).toBe(card.category !== 'landmark')
      const directory = card.category === 'landmark' ? 'landmarks' : 'rights-review'
      for (const scene of card.scenes) {
        expect(scene.imageSrc).toBe(`/postcards/${directory}/${scene.id}.webp`)
        expect(scene.note.trim()).not.toBe('')
        images.add(scene.imageSrc)
        notes.add(scene.note.trim())
      }
    }
    expect(images.size).toBe(50)
    expect(notes.size).toBe(50)
  })

  it('覆盖十种基础姿势，每景都有当地人或动物互动，仅动物场景参与旅伴抽取', () => {
    const scenes = TRAVEL_CARDS.flatMap(card => card.scenes)
    expect(new Set(scenes.map(scene => scene.compositionSlot.pose))).toEqual(new Set(PORTRAIT_POSES))
    const encounters = new Map([...landmarks, ...references].flatMap(card =>
      card.scenes.map(scene => [scene.id, scene.encounter] as const),
    ))
    expect(new Set(encounters.values())).toEqual(new Set(['animal', 'local']))
    for (const scene of scenes) {
      expect(scene.hasCompanion).toBe(encounters.get(scene.id) === 'animal')
    }
  })

  it('50 景各有第二套动作，共 100 封独立来信，Minho 的互动图都能用到', () => {
    const scenes = TRAVEL_CARDS.flatMap(card => card.scenes)
    const variants = scenes.flatMap(scene => scene.interaction ? [scene.interaction] : [])
    expect(scenes.filter(scene => !scene.interaction).map(scene => scene.id)).toEqual([])
    expect(variants).toHaveLength(50)
    const notes = new Set([...scenes, ...variants].map(item => item.note.trim()))
    expect(notes.has('')).toBe(false)
    expect(notes.size).toBe(100)
    const actions = new Set(variants.map(item => item.action))
    expect(actions.size).toBeGreaterThanOrEqual(10)
    for (const catalog of [PRODUCTION_STARTER_CATALOG, DEVELOPMENT_LATEST_ART_CATALOG!]) {
      const files = catalog.portraits[0].postcardActions
      expect(new Set(Object.keys(files))).toEqual(actions)
      expect(new Set(Object.values(files)).size).toBe(actions.size)
    }
    for (const scene of scenes) {
      const { action, x, y, scale } = scene.interaction!
      expect(action, scene.id).not.toBe(scene.compositionSlot.pose)
      expect(x > 0 && x < 1 && scale > 0 && y > scale && y < 1, scene.id).toBe(true)
    }
  })

  it('专属形象使用本猫的十种姿势，旧配方在形象或场景换版后仍能原样恢复', () => {
    const catalog = PRODUCTION_STARTER_CATALOG
    const portrait: Portrait = {
      id: 'custom', name: '专属形象',
      poses: Object.fromEntries(PORTRAIT_POSES.map(pose => [pose, `/custom/${pose}.png`])) as Portrait['poses'],
    }
    const customCatalog = {
      ...catalog,
      portraits: [...catalog.portraits, portrait],
      portraitSetRevisions: { ...catalog.portraitSetRevisions, custom: 'custom-r1' },
    }
    const updatedCatalog = { ...catalog, destinations: [], sceneRevisions: {} }
    for (const card of TRAVEL_CARDS) {
      const { content } = planTrip({
        departsAt: 1_000, destinations: STARTER_DESTINATIONS, wishDestinationId: card.id,
        packedItemIds: [], travelerCatId: 'cat', portraitId: portrait.id, catalog: customCatalog,
      }, () => 0)
      for (const postcard of content.postcards) {
        const { recipe } = postcard
        expect(recipe.layers[1].src).toBe(`/custom/${recipe.pose}.png`)
        const scene = card.scenes.find(scene => scene.id === recipe.scene.id)!
        expect(recipe.copy.text).toBe(scene.note)
        const { x, y, scale, flip } = scene.compositionSlot
        expect(recipe.composition).toMatchObject({ id: `${scene.id}--default`, x, y, scale, flip })
        const serialized = JSON.parse(JSON.stringify(postcard))
        expect(restoreSelectedPostcard(serialized, 'cat', updatedCatalog)).toEqual(postcard)
      }
    }
  })

  it.each([
    ['开发', DEVELOPMENT_LATEST_ART_CATALOG!],
    ['生产', PRODUCTION_STARTER_CATALOG],
  ] as const)('%s目录的每张新卡都能通过心愿旅行寄回，再次前往时同一趟不重复', (_, catalog: AssetCatalog) => {
    const scenes = catalog.destinations.flatMap(destination => destination.sceneVariants)
    expect(new Set(scenes.map(scene => scene.id)).size).toBe(scenes.length)
    expect(new Set(catalog.destinations.map(destination => destination.id)).size).toBe(50)
    for (const card of TRAVEL_CARDS) {
      expect(STARTER_DESTINATIONS).toContainEqual({ id: card.id, region: card.region })
      expect(catalog.destinations.find(({ id }) => id === card.id)?.work).toBe(card.work)
      const request = {
        departsAt: 1_000, destinations: STARTER_DESTINATIONS, wishDestinationId: card.id,
        packedItemIds: [], travelerCatId: 'minho', portraitId: 'minho', catalog,
      }
      // 固定为命中心愿、寄两张，并让每次抽取都先尝试同一幅画。
      const { itinerary, content } = planTrip(request, () => 0)
      expect(itinerary.routeKind).toBe('wish')
      const recipes = content.postcards.map(({ recipe }) => recipe)
      expect(recipes).toHaveLength(2)
      // 同类两景按权重抽，混合两景先抽旅伴类型。取两端验证首张均可达。
      const reverse = selectTripContent({ ...request, itinerary }, () => 0.999)
      expect(reverse.postcards.map(({ recipe }) => recipe.scene.id))
        .toEqual([recipes[1].scene.id, recipes[0].scene.id])
      for (const scene of card.scenes) {
        const recipe = recipes.find(candidate => candidate.scene.id === scene.id)
        expect(isPostcardRecipe(recipe)).toBe(true)
        expect(recipe?.layers[0].src).toBe(scene.imageSrc)
        expect(recipe?.pose).toBe(scene.compositionSlot.pose)
        assert.isDefined(scene.interaction, scene.id)
        const { action, note, x, y, scale, flip } = scene.interaction
        expect(recipe?.composition).toMatchObject({ id: `${scene.id}--${action}`, x, y, scale, flip })
        expect(recipe?.layers[1].src).toBe(`/postcard-poses/minho/${action}-v1.webp`)
        expect(recipe?.composition.noteAtTop).toBe(
          'noteAtTop' in scene.compositionSlot ? scene.compositionSlot.noteAtTop : undefined,
        )
        expect(recipe?.composition.noteOnLeft).toBe(
          'noteOnLeft' in scene.compositionSlot ? scene.compositionSlot.noteOnLeft : undefined,
        )
        expect(recipe?.copy).toEqual({
          id: `scene-note:${scene.id}:${action}`,
          text: note,
        })
        expect(restoreSelectedPostcard(JSON.parse(JSON.stringify({ recipe })), 'minho', {
          ...catalog, portraits: [], destinations: [],
        })).toEqual({ recipe })
      }
      const revisit = planTrip({ ...request, recentPostcardRecipes: recipes }, () => 0)
      expect(revisit.content.postcards.map(({ recipe }) => recipe.scene.id).sort())
        .toEqual(card.scenes.map(scene => scene.id).sort())
      const repeated = revisit.content.postcards.map(({ recipe }) => recipe)
      for (const recipe of repeated) {
        const scene = card.scenes.find(scene => scene.id === recipe.scene.id)!
        const first = recipes.find(candidate => candidate.scene.id === scene.id)!
        expect(recipe.layers[0]).toEqual(first.layers[0])
        expect(recipe.layers[1].src).not.toBe(first.layers[1].src)
        expect(recipe.copy.text).not.toBe(first.copy.text)
        expect(recipe.layers[1].src).toBe(catalog.portraits[0].poses[scene.compositionSlot.pose])
        expect(recipe.copy).toEqual({ id: `scene-note:${scene.id}`, text: scene.note })
        const { x, y, scale, flip } = scene.compositionSlot
        expect(recipe.composition).toMatchObject({ id: `${scene.id}--default`, x, y, scale, flip })
      }
      const third = planTrip({ ...request, recentPostcardRecipes: [...recipes, ...repeated] }, () => 0)
      expect(third.content.postcards).toEqual(content.postcards)
    }
  })
})
