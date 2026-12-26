import type {
  DestinationId,
  ItemId,
  PortraitId,
  SceneVariantId,
  SouvenirId,
} from '../ids'
import {
  BASELINE_PORTRAIT_POSES,
  isPortraitPose,
  PORTRAIT_POSES,
  PORTRAIT_POSE_VOCABULARY,
} from './portraitPoseVocabulary.js'

export {
  BASELINE_PORTRAIT_POSES,
  isPortraitPose,
  PORTRAIT_POSES,
  PORTRAIT_POSE_VOCABULARY,
} from './portraitPoseVocabulary.js'

export type PortraitPose = (typeof PORTRAIT_POSES)[number]
type PortraitPoseDefinition = (typeof PORTRAIT_POSE_VOCABULARY)[number]
export type BaselinePortraitPose = Extract<
  PortraitPoseDefinition,
  { baseline: true }
>['id']

export interface CompositionSlot {
  x: number
  y: number
  scale: number
  pose: PortraitPose
  flip: boolean
  /** 前景保留给互动对象，来信移到猫上方。 */
  noteAtTop?: boolean
  /** 指定信纸靠左或靠右，省略时按猫的位置自动选边。 */
  noteOnLeft?: boolean
}

export interface SceneVariant {
  id: SceneVariantId
  destinationId: DestinationId
  imageSrc: string
  compositionSlot: CompositionSlot
  hasCompanion: boolean
  /** 有专属来信时，与这幅场景一起锁定，避免串用其他场景的文案。 */
  note?: string
  /** 重游或原画来信抽到食物标签时可追加的短句。 */
  foodPostscript?: string
  /** 首次优先选用的互动，默认沿用原背景及信纸布局。 */
  interaction?: PostcardInteraction
  /** 有第二套互动时与首套轮换，缺少对应动作素材时仍用原画。 */
  revisit?: PostcardInteraction
}

export interface PostcardInteraction extends Omit<CompositionSlot, 'pose'> {
  action: string
  note: string
  imageSrc?: string
}

export interface Destination {
  id: DestinationId
  name: string
  /** 作品名仅作相册中的灵感提示，不写入明信片画面。 */
  work?: string
  sceneVariants: readonly SceneVariant[]
}

export interface Portrait {
  id: PortraitId
  name: string
  poses: Readonly<Record<BaselinePortraitPose, string>>
    & Readonly<Partial<Record<PortraitPose, string>>>
  /** 只有该形象有对应原画时才启用，不代用别的猫。 */
  postcardActions?: Readonly<Partial<Record<string, string>>>
}

export type ItemKind = 'snack' | 'wish' | 'toy'

export type ItemEffect =
  | {
    kind: 'travel-duration'
    multiplier: number
  }
  | {
    kind: 'second-postcard-chance'
    bonus: number
  }
  | {
    kind: 'companion-chance'
    bonus: number
  }
  | {
    kind: 'pose-weight'
    pose: PortraitPose
    multiplier: number
  }
  | {
    kind: 'copy-tag-weight'
    tag: string
    multiplier: number
  }

export interface ItemDefinition {
  id: ItemId
  name: string
  kind: ItemKind
  price: number
  imageSrc: string
  effectHint: string
  effects?: readonly ItemEffect[]
}

export interface SouvenirDefinition {
  id: SouvenirId
  destinationId: DestinationId
  name: string
  visualToken: string
  imageSrc?: string
}

export interface CopyLibrary {
  postcardNotes: readonly string[]
  postcardNoteTags?: readonly (readonly string[])[]
  travelNotes: readonly string[]
}

/**
 * 运行时只读取这份类型化清单；新增场景与形象不应要求修改业务代码。
 */
export interface AssetCatalog {
  sceneSetRevision: string
  sceneRevisions: Readonly<Record<SceneVariantId, string>>
  portraitSetRevisions: Readonly<Record<PortraitId, string>>
  destinations: readonly Destination[]
  portraits: readonly Portrait[]
  items: readonly ItemDefinition[]
  souvenirs: readonly SouvenirDefinition[]
  copy: CopyLibrary
}

export const defineAssetCatalog = <TCatalog extends AssetCatalog>(
  catalog: TCatalog,
): TCatalog => {
  if (!catalog.sceneSetRevision.trim()) {
    throw new RangeError('场景目录 revision 不能为空')
  }
  if (catalog.copy.postcardNotes.length === 0) {
    throw new RangeError('明信片文案库不能为空')
  }
  if (catalog.copy.travelNotes.length === 0) {
    throw new RangeError('出发字条文案库不能为空')
  }
  if (
    catalog.copy.postcardNoteTags
    && catalog.copy.postcardNoteTags.length !== catalog.copy.postcardNotes.length
  ) {
    throw new RangeError('明信片文案标签必须与文案逐条对应')
  }

  for (const item of catalog.items) {
    for (const effect of item.effects ?? []) {
      if (
        (
          effect.kind === 'travel-duration'
          || effect.kind === 'pose-weight'
          || effect.kind === 'copy-tag-weight'
        )
        && (!Number.isFinite(effect.multiplier) || effect.multiplier < 1)
      ) {
        throw new RangeError(`物品 ${item.id} 的权重倍率必须不小于 1`)
      }
      if (
        effect.kind === 'second-postcard-chance'
        && (
          !Number.isFinite(effect.bonus)
          || effect.bonus < 0
          || effect.bonus > 0.2
        )
      ) {
        throw new RangeError(
          `物品 ${item.id} 的第二张明信片概率增量必须在 0–20% 之间`,
        )
      }
      if (
        effect.kind === 'companion-chance'
        && (
          !Number.isFinite(effect.bonus)
          || effect.bonus < 0
          || effect.bonus > 0.1
        )
      ) {
        throw new RangeError(
          `物品 ${item.id} 的旅伴概率增量必须在 0–10% 之间`,
        )
      }
      if (effect.kind === 'copy-tag-weight' && !effect.tag.trim()) {
        throw new RangeError(`物品 ${item.id} 的文案标签不能为空`)
      }
    }
  }

  for (const portrait of catalog.portraits) {
    if (!catalog.portraitSetRevisions[portrait.id]?.trim()) {
      throw new RangeError(`形象 ${portrait.id} 缺少 set revision`)
    }
    for (const pose of BASELINE_PORTRAIT_POSES) {
      if (!portrait.poses[pose]?.trim()) {
        throw new RangeError(`形象 ${portrait.id} 缺少 ${pose} 姿势文件`)
      }
    }
    for (const [pose, imageSrc] of Object.entries(portrait.poses)) {
      if (!isPortraitPose(pose)) {
        throw new RangeError(`形象 ${portrait.id} 包含未知姿势 ${pose}`)
      }
      if (!imageSrc?.trim()) {
        throw new RangeError(`形象 ${portrait.id} 缺少 ${pose} 姿势文件`)
      }
    }
  }

  const destinationIds = new Set(
    catalog.destinations.map(({ id }) => id),
  )
  for (const souvenir of catalog.souvenirs) {
    if (!destinationIds.has(souvenir.destinationId)) {
      throw new RangeError(
        `纪念品 ${souvenir.id} 引用了未知目的地 ${souvenir.destinationId}`,
      )
    }
    if (!souvenir.visualToken.trim()) {
      throw new RangeError(`纪念品 ${souvenir.id} 缺少图形标记`)
    }
  }

  for (const destination of catalog.destinations) {
    if (destination.sceneVariants.length < 2) {
      throw new RangeError(
        `目的地 ${destination.id} 至少需要 2 个场景变体`,
      )
    }

    for (const scene of destination.sceneVariants) {
      if (!catalog.sceneRevisions[scene.id]?.trim()) {
        throw new RangeError(`场景 ${scene.id} 缺少 revision`)
      }
      if (!isPortraitPose(scene.compositionSlot.pose)) {
        throw new RangeError(
          `场景 ${scene.id} 引用了未知姿势 ${scene.compositionSlot.pose}`,
        )
      }
      for (const portrait of catalog.portraits) {
        if (!portrait.poses[scene.compositionSlot.pose]?.trim()) {
          throw new RangeError(
            `形象 ${portrait.id} 缺少场景 ${scene.id} 所需的 `
              + `${scene.compositionSlot.pose} 姿势文件`,
          )
        }
      }
    }
  }

  return catalog
}
