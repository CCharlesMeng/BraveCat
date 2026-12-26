import type { StoryAct } from '../stories'
import { resolveAssetUrl } from '../ports/assetResolver'
import type { PostcardComposition } from './index'

export interface StoryPostcardComposition {
  kind: 'story-frame'
  src: string
  note: string
  postmarkDate: string
}
export const resolveStoryComposition = (act: StoryAct): StoryPostcardComposition => ({
  kind: 'story-frame', src: resolveAssetUrl(act.recipe.src), note: act.recipe.copy,
  postmarkDate: new Date(act.revealAt).toISOString().slice(0, 16).replace('T', ' '),
})

export const POSTCARD_WIDTH = 1_200
export const POSTCARD_HEIGHT = 900
export const POSTCARD_RECIPE_VERSION = 1

export interface PixelBounds {
  x: number
  y: number
  width: number
  height: number
  supportLeft: number
  supportRight: number
}

export interface PortraitPlacement {
  x: number
  y: number
  width: number
  height: number
  anchorX: number
  anchorY: number
  supportWidth: number
}

/**
 * PostcardCanvas 平台端口：明信片合成所需的 canvas 与图片加载能力。
 * 浏览器实现在 apps/web 的 platform/ports 中注入。
 */
export interface PostcardRenderDependencies {
  createCanvas: () => HTMLCanvasElement
  loadImage: (src: string) => Promise<HTMLImageElement>
}

/**
 * SharePort 平台端口：系统分享与 Blob 下载（未来含存相册）。
 * 浏览器实现在 apps/web 的 platform/ports 中注入。
 */
export interface PostcardShareDependencies {
  navigator: Pick<Navigator, 'canShare' | 'share'>
  createFile: (
    bits: BlobPart[],
    fileName: string,
    options: FilePropertyBag,
  ) => File
  download: (blob: Blob, fileName: string) => void
}

export type PostcardShareResult = 'shared' | 'downloaded' | 'cancelled'

const imageWidth = (image: HTMLImageElement) => (
  image.naturalWidth || image.width
)

const imageHeight = (image: HTMLImageElement) => (
  image.naturalHeight || image.height
)

export const findPixelBounds = (
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 8,
): PixelBounds => {
  let left = width
  let top = height
  let right = -1
  let bottom = -1

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[(y * width + x) * 4 + 3] <= alphaThreshold) continue
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
  }

  if (right < left || bottom < top) {
    return {
      x: 0,
      y: 0,
      width,
      height,
      supportLeft: Math.round(width * 0.35),
      supportRight: Math.round(width * 0.65),
    }
  }

  const supportStartY = Math.max(top, bottom - Math.max(
    1,
    Math.round((bottom - top + 1) * 0.08),
  ))
  let supportLeft = right
  let supportRight = left

  for (let y = supportStartY; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      if (pixels[(y * width + x) * 4 + 3] <= alphaThreshold) continue
      supportLeft = Math.min(supportLeft, x)
      supportRight = Math.max(supportRight, x)
    }
  }

  return {
    x: left,
    y: top,
    width: right - left + 1,
    height: bottom - top + 1,
    supportLeft,
    supportRight,
  }
}

export const calculatePortraitPlacement = (
  image: { width: number, height: number },
  bounds: PixelBounds,
  portrait: PostcardComposition['portrait'],
): PortraitPlacement => {
  const contentHeight = portrait.heightScale * POSTCARD_HEIGHT
  const scale = contentHeight / bounds.height
  const anchorX = portrait.anchorX * POSTCARD_WIDTH
  const anchorY = portrait.anchorY * POSTCARD_HEIGHT

  return {
    x: anchorX - (bounds.x + bounds.width / 2) * scale,
    y: anchorY - (bounds.y + bounds.height) * scale,
    width: image.width * scale,
    height: image.height * scale,
    anchorX,
    anchorY,
    supportWidth: Math.max(
      1,
      (bounds.supportRight - bounds.supportLeft + 1) * scale,
    ),
  }
}

const readPortrait = (
  image: HTMLImageElement,
  createCanvas: () => HTMLCanvasElement,
) => {
  const width = imageWidth(image)
  const height = imageHeight(image)
  const canvas = createCanvas()
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('当前设备无法读取小猫图层')
  context.drawImage(image, 0, 0, width, height)
  const pixels = context.getImageData(0, 0, width, height).data
  return { canvas, context, pixels, bounds: findPixelBounds(pixels, width, height) }
}

const drawScene = (
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
) => {
  const width = imageWidth(image)
  const height = imageHeight(image)
  const sourceAspect = width / height
  const targetAspect = POSTCARD_WIDTH / POSTCARD_HEIGHT
  let sourceX = 0
  let sourceY = 0
  let sourceWidth = width
  let sourceHeight = height

  if (sourceAspect > targetAspect) {
    sourceWidth = height * targetAspect
    sourceX = (width - sourceWidth) / 2
  } else if (sourceAspect < targetAspect) {
    sourceHeight = width / targetAspect
    sourceY = (height - sourceHeight) / 2
  }

  context.drawImage(
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    POSTCARD_WIDTH,
    POSTCARD_HEIGHT,
  )
}

const drawContactShadow = (
  context: CanvasRenderingContext2D,
  placement: PortraitPlacement,
) => {
  const width = Math.max(20, placement.supportWidth * 1.18)
  const height = Math.max(5, Math.min(18, width * 0.1))
  context.save()
  context.filter = `blur(${8 * context.canvas.width / POSTCARD_WIDTH}px)`
  context.fillStyle = 'rgba(61, 52, 39, 0.24)'
  context.beginPath()
  context.ellipse(
    placement.anchorX,
    placement.anchorY + 2,
    width / 2,
    height / 2,
    0,
    0,
    Math.PI * 2,
  )
  context.fill()
  context.restore()
}

// Stand, walk and stretch all have different contact points. Sample the bottom
// silhouette in short strips, ignoring isolated translucent fur and the belly.
const drawFootShadows = (
  context: CanvasRenderingContext2D,
  layer: ReturnType<typeof readPortrait>,
  placement: PortraitPlacement,
  flip: boolean,
) => {
  if (typeof context.createRadialGradient !== 'function') {
    return drawContactShadow(context, placement)
  }
  const { bounds, canvas, pixels } = layer
  const scale = placement.width / canvas.width
  const bottom = bounds.y + bounds.height
  const band = Math.ceil(bounds.height * 0.2)
  const step = Math.ceil(bounds.width / 40)

  context.save()
  context.translate(placement.anchorX, placement.anchorY)
  context.scale(flip ? -scale : scale, scale)
  // Use gradients rather than canvas blur, which is unavailable on some phones.
  const shadow = context.createRadialGradient(0, 0, 0, 0, 0, 1)
  shadow.addColorStop(0, 'rgba(51, 41, 32, 0.22)')
  shadow.addColorStop(0.48, 'rgba(51, 41, 32, 0.10)')
  shadow.addColorStop(1, 'rgba(51, 41, 32, 0)')
  context.fillStyle = shadow
  const center = bounds.x + bounds.width / 2
  const shade = (x: number, y: number, rx: number, ry: number) => {
    context.save()
    context.translate(x - center, y - bottom)
    context.scale(rx, ry)
    context.fillRect(-1, -1, 2, 2)
    context.restore()
  }
  let left = bounds.x + bounds.width
  let right = bounds.x
  for (let x = bounds.x + Math.floor(step / 2); x < bounds.x + bounds.width; x += step) {
    let y = bottom
    while (y > bottom - band && pixels[((y - 1) * canvas.width + x) * 4 + 3] <= 128) {
      y--
    }
    if (y <= bottom - band) continue
    left = Math.min(left, x)
    right = x
    shade(x, y, step * 1.9, band * 0.19)
  }
  if (left < right) {
    shade((left + right) / 2, bottom - band * 0.22, (right - left) * 0.74, band * 0.65)
  }
  context.restore()
}

// A small patch of the ground supplies bounce light. Keep it within the
// existing alpha mask and strongest on the paws. Never tint the scenery.
const reflectGround = (
  scene: CanvasRenderingContext2D,
  layer: ReturnType<typeof readPortrait>,
  placement: PortraitPlacement,
  scale: number,
) => {
  const { context, bounds } = layer
  if (!('globalCompositeOperation' in context)) return
  const radius = Math.max(1, Math.round(placement.supportWidth * scale * 0.32))
  const depth = Math.max(1, Math.round(radius * 0.35))
  let sample: Uint8ClampedArray
  try {
    context.globalCompositeOperation = 'source-atop'
    if (context.globalCompositeOperation !== 'source-atop') return
    sample = scene.getImageData(
      Math.round(placement.anchorX * scale) - radius,
      Math.round(placement.anchorY * scale) - depth,
      radius * 2, depth * 2,
    ).data
  } catch {
    // Older canvases may lack compositing or refuse reads of remote scenes.
    return
  }
  const rgb = [0, 0, 0]
  for (let i = 0; i < sample.length; i += 4) {
    rgb[0] += sample[i]
    rgb[1] += sample[i + 1]
    rgb[2] += sample[i + 2]
  }
  const color = rgb.map(value => Math.round(value * 0.68 / (sample.length / 4))).join(',')
  const light = context.createLinearGradient(0, bounds.y, 0, bounds.y + bounds.height)
  light.addColorStop(0, `rgba(${color}, 0.04)`)
  light.addColorStop(0.65, `rgba(${color}, 0.09)`)
  light.addColorStop(1, `rgba(${color}, 0.21)`)
  context.fillStyle = light
  context.fillRect(bounds.x, bounds.y, bounds.width, bounds.height)
  return layer.canvas
}

const drawPortrait = (
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  placement: PortraitPlacement,
  flip: boolean,
  reflected?: HTMLCanvasElement,
) => {
  context.save()
  if (flip) {
    context.translate(placement.anchorX * 2, 0)
    context.scale(-1, 1)
  }
  const { x, y, width, height } = placement
  try {
    if (reflected && 'imageSmoothingQuality' in context) context.imageSmoothingQuality = 'high'
    context.drawImage(reflected ?? image, x, y, width, height)
  } catch (error) {
    // Some mini program canvases only accept images from their own factory.
    if (!reflected) throw error
    context.drawImage(image, x, y, width, height)
  } finally {
    context.restore()
  }
}

const wrapText = (
  context: CanvasRenderingContext2D,
  value: string,
  maxWidth: number,
  maxLines: number,
) => {
  const characters = [...value]
  const lines: string[] = []
  let line = ''

  for (const character of characters) {
    const next = `${line}${character}`
    if (line && context.measureText(next).width > maxWidth) {
      lines.push(line)
      line = character
      if (lines.length === maxLines - 1) break
    } else {
      line = next
    }
  }

  const consumed = lines.join('').length
  const remaining = characters.slice(consumed).join('')
  if (remaining) {
    let finalLine = remaining
    while (
      finalLine.length > 1
      && context.measureText(finalLine).width > maxWidth
    ) {
      finalLine = finalLine.slice(0, -1)
    }
    if (finalLine.length < remaining.length) {
      finalLine = `${finalLine.slice(0, -1)}…`
    }
    lines.push(finalLine)
  }

  return lines.slice(0, maxLines)
}

const drawMessage = (
  context: CanvasRenderingContext2D,
  composition: PostcardComposition | StoryPostcardComposition,
  destinationName: string,
) => {
  const panelWidth = 560
  const panelHeight = 190
  const atTop = 'noteAtTop' in composition && composition.noteAtTop
  const onLeft = 'portrait' in composition
    ? composition.noteOnLeft ?? (atTop
      ? composition.portrait.anchorX < 0.5
      : composition.portrait.anchorX >= 0.5)
    : true
  const panelX = onLeft ? 38 : POSTCARD_WIDTH - panelWidth - 38
  const panelY = atTop ? 34 : POSTCARD_HEIGHT - panelHeight - 34

  context.save()
  context.fillStyle = 'rgba(248, 239, 216, 0.92)'
  context.strokeStyle = 'rgba(91, 83, 64, 0.28)'
  context.lineWidth = 2
  context.beginPath()
  context.roundRect(panelX, panelY, panelWidth, panelHeight, 16)
  context.fill()
  context.stroke()

  context.fillStyle = 'rgba(97, 89, 69, 0.045)'
  for (let y = panelY + 9; y < panelY + panelHeight; y += 13) {
    for (let x = panelX + 9; x < panelX + panelWidth; x += 13) {
      context.fillRect(x, y, 1.4, 1.4)
    }
  }

  context.fillStyle = '#4d4b42'
  context.font = '25px "STKaiti", "KaiTi", serif'
  const lines = wrapText(context, composition.note, 390, 3)
  lines.forEach((line, index) => {
    context.fillText(line, panelX + 28, panelY + 40 + index * 33)
  })

  context.fillStyle = '#77766b'
  context.font = '19px system-ui, sans-serif'
  context.fillText(destinationName, panelX + 29, panelY + 168)

  const postmarkX = panelX + panelWidth - 76
  const postmarkY = panelY + 96
  context.translate(postmarkX, postmarkY)
  context.rotate(-8 * Math.PI / 180)
  context.strokeStyle = 'rgba(145, 82, 66, 0.68)'
  context.fillStyle = 'rgba(130, 74, 61, 0.82)'
  context.lineWidth = 4
  context.beginPath()
  context.arc(0, 0, 48, 0, Math.PI * 2)
  context.stroke()
  context.font = '17px system-ui, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(
    composition.postmarkDate.slice(5).replace('-', '.'),
    0,
    0,
  )
  context.restore()
}

export const renderPostcardCanvas = async (
  canvas: HTMLCanvasElement,
  composition: PostcardComposition | StoryPostcardComposition,
  destinationName: string,
  dependencies: PostcardRenderDependencies,
  signal?: AbortSignal,
  format: 'postcard' | 'wall' = 'postcard',
) => {
  if ('kind' in composition && composition.kind === 'story-frame') {
    const frame = await dependencies.loadImage(composition.src)
    if (signal?.aborted) return
    canvas.width = POSTCARD_WIDTH
    canvas.height = POSTCARD_HEIGHT
    const context = canvas.getContext('2d')
    if (!context) throw new Error('当前设备无法展开故事明信片')
    context.fillStyle = '#f8efd8'
    context.fillRect(0, 0, POSTCARD_WIDTH, POSTCARD_HEIGHT)
    context.drawImage(frame, 0, 0, POSTCARD_WIDTH, 660)
    drawMessage(context, composition, destinationName)
    return
  }
  if (!('portrait' in composition)) return
  const [scene, portrait] = await Promise.all([
    dependencies.loadImage(composition.scene.src),
    dependencies.loadImage(composition.portrait.src),
  ])
  if (signal?.aborted) return
  const layer = readPortrait(portrait, dependencies.createCanvas)
  const placement = calculatePortraitPlacement({
    width: imageWidth(portrait),
    height: imageHeight(portrait),
  }, layer.bounds, composition.portrait)

  // Keep the same scene crop and portrait support, without six full-size canvases at home.
  const scale = format === 'wall' ? 0.15 : 1
  canvas.width = POSTCARD_WIDTH * scale
  canvas.height = POSTCARD_HEIGHT * scale
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前设备无法合成明信片')
  context.scale(scale, scale)

  context.fillStyle = '#f8efd8'
  context.fillRect(0, 0, POSTCARD_WIDTH, POSTCARD_HEIGHT)
  drawScene(context, scene)

  // Only v3 recipes use the new lighting. Collected cards retain their finish.
  const scenePath = composition.scene.src.split(/[?#]/, 1)[0]
  if (/\/postcards\/[^/]+\/[^/]+-v3\.webp$/.test(scenePath)) {
    const reflected = reflectGround(context, layer, placement, scale)
    drawFootShadows(context, layer, placement, composition.portrait.flip)
    drawPortrait(context, portrait, placement, composition.portrait.flip, reflected)
  } else {
    const edgeBand = context.createLinearGradient(
      placement.anchorX - placement.width * 0.55,
      0,
      placement.anchorX + placement.width * 0.55,
      0,
    )
    edgeBand.addColorStop(0, 'rgba(248, 239, 216, 0)')
    edgeBand.addColorStop(0.5, 'rgba(248, 239, 216, 0.07)')
    edgeBand.addColorStop(1, 'rgba(248, 239, 216, 0)')
    context.fillStyle = edgeBand
    context.fillRect(0, 0, POSTCARD_WIDTH, POSTCARD_HEIGHT)

    drawContactShadow(context, placement)
    drawPortrait(context, portrait, placement, composition.portrait.flip)
  }
  if (format === 'postcard') drawMessage(context, composition, destinationName)
}

const canvasToBlob = (
  canvas: HTMLCanvasElement,
  type = 'image/png',
) => new Promise<Blob>((resolve, reject) => {
  canvas.toBlob((blob) => {
    if (blob) resolve(blob)
    else reject(new Error('当前设备无法导出明信片图片'))
  }, type)
})

export const createPostcardPng = async (
  composition: PostcardComposition | StoryPostcardComposition,
  destinationName: string,
  dependencies: PostcardRenderDependencies,
) => {
  const canvas = dependencies.createCanvas()
  await renderPostcardCanvas(
    canvas,
    composition,
    destinationName,
    dependencies,
  )
  return canvasToBlob(canvas)
}

export const postcardFileName = (
  destinationName: string,
  postmarkDate: string,
) => {
  const destination = destinationName
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    || '远方'
  return `咪游记-${destination}-${postmarkDate.slice(0, 10)}.png`
}

export const shareOrDownloadPostcard = async (
  blob: Blob,
  fileName: string,
  dependencies: PostcardShareDependencies,
): Promise<PostcardShareResult> => {
  const file = dependencies.createFile(
    [blob],
    fileName,
    { type: 'image/png' },
  )
  const shareData: ShareData = {
    files: [file],
    title: '咪游记明信片',
  }

  if (
    typeof dependencies.navigator.share === 'function'
    && dependencies.navigator.canShare?.(shareData)
  ) {
    try {
      await dependencies.navigator.share(shareData)
      return 'shared'
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return 'cancelled'
      }
    }
  }

  dependencies.download(blob, fileName)
  return 'downloaded'
}
