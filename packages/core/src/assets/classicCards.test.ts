import { describe, expect, it } from 'vitest'
import { resolvePackEffects } from '../packEffects'
import { restoreSelectedPostcard, selectTripContent, type SelectionRequest } from '../selection'
import type { AssetCatalog, Portrait, SceneVariant } from './index'
import cards from './postcards/classics/cards.js'
import { DEVELOPMENT_LATEST_ART_CATALOG, PRODUCTION_STARTER_CATALOG } from './starterCatalog'

const requestFor = (catalog: AssetCatalog, scene: SceneVariant): SelectionRequest => {
  const destinationId = scene.destinationId
  const destination = catalog.destinations.find(({ id }) => id === destinationId)!
  return {
    catalog: { ...catalog, destinations: [{ ...destination, sceneVariants: [scene] }] },
    travelerCatId: 'cat',
    portraitId: 'minho',
    itinerary: {
      destinationId, departsAt: 1000, returnsAt: 3000, routeKind: 'wish', isDetour: false,
      postcardSlots: [{ destinationId, revealAt: 2000 }],
    },
  }
}

const draw = (request: SelectionRequest, roll = 0) => (
  selectTripContent(request, () => roll).postcards[0].recipe
)

describe('老地标明信片', () => {
  it('61 景各有两封互动来信和一封原画来信，开发目录额外的 15 景不参与替换', () => {
    const notes = cards.flatMap(({ note, interaction, revisit }) => [
      note.trim(), interaction.note.trim(), revisit.note.trim(),
    ])
    expect(cards).toHaveLength(61)
    expect(notes).not.toContain('')
    expect(new Set(notes).size).toBe(183)
    expect(notes.filter(note => [...note].length > 45)).toEqual([])
    expect(new Set(cards.map(card => card.interaction.action)).size).toBe(20)
    for (const destination of PRODUCTION_STARTER_CATALOG.destinations.slice(0, 25)) {
      const actions = destination.sceneVariants.flatMap(scene => [
        scene.interaction!.action, scene.revisit!.action,
      ])
      expect(new Set(actions).size, destination.id).toBe(actions.length)
    }
    const allIds = new Set(cards.map(({ id }) => id))
    const preview = DEVELOPMENT_LATEST_ART_CATALOG!.destinations.slice(0, 25)
      .flatMap(destination => destination.sceneVariants)
    const extras = preview.filter(({ id }) => !allIds.has(id))
    expect(extras).toHaveLength(15)
    expect(extras.every(scene => !scene.note && !scene.interaction && !scene.revisit)).toBe(true)
  })

  it.each([
    ['生产', PRODUCTION_STARTER_CATALOG],
    ['开发', DEVELOPMENT_LATEST_ART_CATALOG!],
  ] as const)('%s目录的 61 景在同一互动背景上轮换动作、信纸与来信，专属猫和旧存档保留原图', (_, catalog: AssetCatalog) => {
    const scenes = catalog.destinations.slice(0, 25).flatMap(destination => destination.sceneVariants)
    const minho = catalog.portraits[0]
    const custom: Portrait = {
      id: 'custom', name: '专属猫',
      poses: Object.fromEntries(Object.keys(minho.poses).map(pose => [pose, `/custom/${pose}.png`])) as Portrait['poses'],
    }
    for (const card of cards) {
      const { id, note, interaction, revisit } = card
      const scene = scenes.find(scene => scene.id === id)!
      const request = requestFor(catalog, scene)
      const first = draw(request)
      const second = draw({ ...request, recentPostcardRecipes: [first] })
      expect(revisit.action, id).not.toBe(interaction.action)
      for (const [recipe, expected] of [[first, interaction], [second, revisit]] as const) {
        const { action, x, y, scale, flip, noteAtTop, noteOnLeft } = expected
        expect(x > 0 && x < 1 && scale > 0 && y > scale && y < 1, id).toBe(true)
        expect(recipe.layers[0].src).toBe(`/postcards/classics/${id}-v3.webp`)
        expect(recipe.layers[1].src).toBe(minho.postcardActions![action])
        expect(recipe.composition).toEqual({ id: `${id}--${action}`, x, y, scale, flip, noteAtTop, noteOnLeft })
        expect(recipe.copy).toEqual({ id: `scene-note:${id}:${action}`, text: expected.note })
      }
      expect(draw({ ...request, recentPostcardRecipes: [first, second] })).toEqual(first)
      const earlierCopyByScene = new Map([[id, first.copy.id]])
      expect(draw({ ...request, earlierCopyByScene })).toEqual(second)
      expect(draw({ ...request, earlierCopyByScene, recentPostcardRecipes: [second] })).toEqual(first)

      const original = draw({
        ...requestFor(catalog, { ...scene, revisit: undefined }),
        recentPostcardRecipes: [first],
      })
      const { pose, ...slot } = scene.compositionSlot
      expect(original.layers[0].src).toBe(scene.imageSrc)
      expect(original.layers[1].src).toBe(minho.poses[pose])
      expect(original.composition).toEqual({ id: `${id}--default`, ...slot })
      const side = 'noteOnLeft' in card ? card.noteOnLeft : undefined
      expect(original.composition.noteAtTop).toBe(side === undefined ? undefined : true)
      expect(original.composition.noteOnLeft).toBe(side)
      expect(original.copy.text).toBe(note)
      expect(draw({ ...request, recentPostcardRecipes: [first, original] })).toEqual(first)

      const fallback = draw({
        ...request, portraitId: custom.id,
        catalog: { ...request.catalog, portraits: [custom], portraitSetRevisions: { custom: 'v1' } },
      })
      expect(fallback).toEqual({
        ...original,
        portrait: { id: custom.id, setRevision: 'v1' },
        layers: [original.layers[0], { ...original.layers[1], src: custom.poses[pose] }],
      })
      const legacy = restoreSelectedPostcard({
        sceneVariantId: id, portraitId: 'minho', pose, note: '老照片。',
      }, 'cat', catalog)
      expect(legacy?.recipe.layers).toEqual(original.layers)
      expect(legacy?.recipe.copy.text).toBe('老照片。')
      for (const recipe of [first, second, original]) {
        const serialized = JSON.parse(JSON.stringify({ recipe }))
        expect(restoreSelectedPostcard(serialized, 'cat', { ...catalog, destinations: [] })).toEqual({ recipe })
      }
    }
  })

  it('小铃铛仍可让同一抽取值从普通地标切换到旅伴场景', () => {
    const catalog = PRODUCTION_STARTER_CATALOG
    const kyoto = catalog.destinations.find(({ id }) => id === 'japan-kyoto-fushimi-inari-taisha')!
    const request = { ...requestFor(catalog, kyoto.sceneVariants[0]), catalog }
    const companion = kyoto.sceneVariants.find(scene => scene.hasCompanion)!
    expect(draw(request, 0.15).scene.id).not.toBe(companion.id)
    const packEffects = resolvePackEffects(catalog.items, ['small-bell'])
    expect(draw({ ...request, packEffects }, 0.15).scene.id).toBe(companion.id)
  })

  it('重游动作缺失时回退原画，信纸和小鱼饼附言跟随当次选择', () => {
    const catalog = PRODUCTION_STARTER_CATALOG
    const base = catalog.destinations[0].sceneVariants[0]
    const scene = {
      ...base, note: '信写好了。',
      compositionSlot: { ...base.compositionSlot, noteAtTop: true, noteOnLeft: true },
      interaction: { ...base.interaction!, noteAtTop: false, noteOnLeft: false },
      revisit: { ...base.revisit!, note: '第二次来啦。' },
    }
    const snack = resolvePackEffects(catalog.items, ['fish-biscuit'])
    const request = requestFor(catalog, scene)
    const first = draw({ ...request, packEffects: snack }, 0.99)
    expect(first.composition).toMatchObject({ noteAtTop: false, noteOnLeft: false })
    expect(first.copy.text).toBe(scene.interaction.note)
    const revisit = { ...request, recentPostcardRecipes: [first] }
    const second = draw(revisit, 0.99)
    expect(draw({ ...revisit, packEffects: snack }, 0.76)).toEqual(second)
    const withSnack = draw({ ...revisit, packEffects: snack }, 0.77)
    expect(withSnack).toEqual({
      ...second, copy: { ...second.copy, text: scene.revisit.note + scene.foodPostscript },
    })
    expect(draw({ ...request, recentPostcardRecipes: [first, withSnack] })).toEqual(first)

    const fallback = {
      ...revisit,
      catalog: {
        ...request.catalog,
        portraits: [{ ...catalog.portraits[0], postcardActions: { [scene.interaction.action]: 'first.webp' } }],
      },
    }
    const original = draw(fallback, 0.99)
    expect(original.composition).toMatchObject({ noteAtTop: true, noteOnLeft: true })
    expect(original.copy.text).toBe(scene.note)
    expect(original.layers[0].src).toBe(scene.imageSrc)
    expect(draw({ ...fallback, packEffects: snack }, 0.76)).toEqual(original)
    expect(draw({ ...fallback, packEffects: snack }, 0.77)).toEqual({
      ...original, copy: { ...original.copy, text: scene.note + scene.foodPostscript },
    })
    const note = '喵'.repeat(45)
    expect(draw({
      ...requestFor(catalog, { ...scene, revisit: { ...scene.revisit, note } }),
      recentPostcardRecipes: [first], packEffects: snack,
    }, 0.99).copy.text).toBe(note)
  })
})
