import landmarks from './postcards/landmarks/cards.js'
import references from './postcards/rights-review/cards.js'
import { isPortraitPose } from './portraitPoseVocabulary.js'

// 图、来信和作品索引共用一份目录。保存到配方的路径始终相对站点根目录。
type Card = (typeof landmarks | typeof references)[number] & { work?: string }

const readCards = (cards: Card[], folder: 'landmarks' | 'rights-review') =>
  cards.map(({ id, name, region, category, scenes, work }) => {
    if ((category === 'landmark') !== (folder === 'landmarks')) {
      throw new Error(`明信片分类与目录不匹配：${id}`)
    }
    return {
      id, name, region, category, work,
      scenes: scenes.map((scene) => {
        const { id, note, compositionSlot } = scene
        const { pose } = compositionSlot
        if (!isPortraitPose(pose)) throw new Error(`未知的明信片姿势：${pose}`)
        return {
          id, note,
          interaction: scene.interaction,
          hasCompanion: scene.encounter === 'animal',
          imageSrc: `/postcards/${folder}/${id}.webp`,
          compositionSlot: { ...compositionSlot, pose },
        }
      }),
    }
  })

export const TRAVEL_CARDS = [
  ...readCards(landmarks, 'landmarks'),
  ...readCards(references, 'rights-review'),
]
