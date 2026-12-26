import type { Destination } from './index'
import cards from './postcards/classics/cards.js'

type ClassicCard = (typeof cards)[number] & { noteOnLeft?: boolean }
const cardsByScene = new Map<string, ClassicCard>(cards.map(card => [card.id, card]))

// 生产和开发画集共用同一批场景 ID，各自的原画、姿势及旅伴标记保持不变。
export const withClassicCards = (destinations: readonly Destination[]): Destination[] => (
  destinations.map(destination => ({
    ...destination,
    sceneVariants: destination.sceneVariants.map(scene => {
      const card = cardsByScene.get(scene.id)
      if (!card) return scene
      // 部分原画下方已有旅伴，指定信纸上移后靠哪一侧。互动版有独立布局。
      return {
        ...scene,
        compositionSlot: card.noteOnLeft === undefined ? scene.compositionSlot : {
          ...scene.compositionSlot,
          noteAtTop: true,
          noteOnLeft: card.noteOnLeft,
        },
        note: card.note,
        foodPostscript: '小鱼饼真香。',
        interaction: card.interaction,
        revisit: { ...card.revisit, imageSrc: card.interaction.imageSrc },
      }
    }),
  }))
)
