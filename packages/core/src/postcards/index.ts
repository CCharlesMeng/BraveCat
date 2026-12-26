import type { AssetCatalog } from '../assets'
import type { Itinerary } from '../itinerary'
import { resolveAssetUrl } from '../ports/assetResolver'
import type {
  DestinationId,
  PostcardId,
  TripId,
} from '../ids'
import type {
  SelectedPostcard,
  TripContent,
} from '../selection'

export {
  POSTCARD_HEIGHT,
  POSTCARD_RECIPE_VERSION,
  POSTCARD_WIDTH,
  calculatePortraitPlacement,
  createPostcardPng,
  findPixelBounds,
  postcardFileName,
  renderPostcardCanvas,
  resolveStoryComposition,
  shareOrDownloadPostcard,
} from './composer'
export type {
  StoryPostcardComposition,
  PixelBounds,
  PortraitPlacement,
  PostcardRenderDependencies,
  PostcardShareDependencies,
  PostcardShareResult,
} from './composer'

export interface ReceivedPostcard extends SelectedPostcard {
  id: PostcardId
  tripId: TripId
  destinationId: DestinationId
  revealAt: number
  isRead: boolean
}

export interface PostcardState {
  received: readonly ReceivedPostcard[]
}

export interface PostcardComposition {
  work?: string
  noteAtTop?: boolean
  noteOnLeft?: boolean
  scene: {
    src: string
  }
  portrait: {
    src: string
    anchorX: number
    anchorY: number
    heightScale: number
    flip: boolean
  }
  note: string
  postmarkDate: string
}

export type PostcardAction =
  | {
      type: 'timePassed'
      now: number
      tripId: TripId
      itinerary: Itinerary
      content: TripContent
    }
  | {
      type: 'postcardViewed'
      postcardId: PostcardId
    }

export const createInitialPostcardState = (): PostcardState => ({
  received: [],
})

export const resolvePostcardComposition = (
  catalog: AssetCatalog,
  postcard: ReceivedPostcard,
): PostcardComposition => {
  const { recipe } = postcard
  const [sceneLayer, portraitLayer] = recipe.layers
  const work = catalog.destinations.find(({ id }) => id === postcard.destinationId)?.work

  return {
    ...(work ? { work } : {}),
    ...(recipe.composition.noteAtTop ? { noteAtTop: true } : {}),
    ...(recipe.composition.noteOnLeft !== undefined
      ? { noteOnLeft: recipe.composition.noteOnLeft }
      : {}),
    scene: {
      // 存档配方里记录根相对路径；产出可加载 URL 时经 AssetResolver 解析。
      src: resolveAssetUrl(sceneLayer.src),
    },
    portrait: {
      src: resolveAssetUrl(portraitLayer.src),
      anchorX: recipe.composition.x,
      anchorY: recipe.composition.y,
      heightScale: recipe.composition.scale,
      flip: recipe.composition.flip,
    },
    note: recipe.copy.text,
    postmarkDate: new Date(postcard.revealAt)
      .toISOString()
      .slice(0, 16)
      .replace('T', ' '),
  }
}

export const reducePostcards = (
  state: PostcardState,
  action: PostcardAction,
): PostcardState => {
  if (action.type === 'postcardViewed') {
    const postcard = state.received.find(({ id }) => id === action.postcardId)
    if (!postcard || postcard.isRead) return state

    return {
      received: state.received.map((entry) => (
        entry.id === action.postcardId
          ? { ...entry, isRead: true }
          : entry
      )),
    }
  }

  const additions: ReceivedPostcard[] = []

  for (const [index, slot] of action.itinerary.postcardSlots.entries()) {
    if (slot.revealAt > action.now) continue

    const id = `${action.tripId}--postcard-${index + 1}`
    if (state.received.some((postcard) => postcard.id === id)) continue

    const selected = action.content.postcards[index]
    if (!selected) {
      throw new RangeError('旅行内容与明信片时间线不一致')
    }

    additions.push({
      id,
      tripId: action.tripId,
      destinationId: slot.destinationId,
      revealAt: slot.revealAt,
      ...selected,
      isRead: false,
    })
  }

  if (additions.length === 0) return state

  return {
    received: [...state.received, ...additions],
  }
}
