import { describe, expect, it, vi } from 'vitest'
import {
  calculatePortraitPlacement,
  findPixelBounds,
  postcardFileName,
  renderPostcardCanvas,
  shareOrDownloadPostcard,
  type PostcardShareDependencies,
} from './composer'

const createPixels = (
  width: number,
  height: number,
  opaque: readonly [number, number][],
) => {
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (const [x, y] of opaque) {
    pixels[(y * width + x) * 4 + 3] = 255
  }
  return pixels
}

const createShareDependencies = (
  navigator: PostcardShareDependencies['navigator'],
) => {
  const download = vi.fn()
  const dependencies: PostcardShareDependencies = {
    navigator,
    createFile: (bits, fileName, options) => (
      { bits, name: fileName, type: options.type } as unknown as File
    ),
    download,
  }
  return { dependencies, download }
}

describe('Postcard compositor', () => {
  it('从透明图层找出真实像素边界和底部支撑宽度', () => {
    const pixels = createPixels(6, 6, [
      [2, 1],
      [3, 1],
      [1, 2],
      [4, 2],
      [2, 4],
      [3, 4],
    ])

    expect(findPixelBounds(pixels, 6, 6)).toEqual({
      x: 1,
      y: 1,
      width: 4,
      height: 4,
      supportLeft: 2,
      supportRight: 3,
    })
  })

  it('按真实像素底边落地，不让透明画布留白抬高小猫', () => {
    const placement = calculatePortraitPlacement(
      { width: 1_024, height: 1_024 },
      {
        x: 64,
        y: 164,
        width: 896,
        height: 796,
        supportLeft: 360,
        supportRight: 664,
      },
      {
        src: '/portrait.png',
        anchorX: 0.25,
        anchorY: 0.8,
        heightScale: 0.3,
        flip: false,
      },
    )

    expect(placement.anchorX).toBe(300)
    expect(placement.anchorY).toBe(720)
    expect(placement.y + (164 + 796) * (270 / 796)).toBeCloseTo(720)
    expect(placement.supportWidth).toBeCloseTo(305 * (270 / 796))
  })

  describe('旅行明信片光影与信纸位置', () => {
    const renderCard = async (
      src: string,
      limitation?: 'read' | 'offscreen',
      message?: { noteAtTop?: boolean, noteOnLeft?: boolean },
    ) => {
      const gradient = () => ({ addColorStop: vi.fn() })
      const layer = {
        drawImage: vi.fn(), fillRect: vi.fn(), globalCompositeOperation: 'source-over',
        getImageData: () => ({ data: createPixels(10, 10, [[4, 0], [1, 8], [8, 9]]) }),
        createLinearGradient: gradient,
      }
      const scratch = { getContext: () => layer } as unknown as HTMLCanvasElement
      const scene = {
        save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(),
        roundRect: vi.fn(), stroke: vi.fn(), fillText: vi.fn(), arc: vi.fn(), rotate: vi.fn(),
        drawImage: vi.fn((source: CanvasImageSource) => {
          if (limitation === 'offscreen' && source === scratch) throw new Error('image required')
        }),
        translate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), ellipse: vi.fn(), fill: vi.fn(),
        canvas: { width: 180 }, createLinearGradient: vi.fn(gradient),
        createRadialGradient: vi.fn(gradient),
        getImageData: vi.fn(() => {
          if (limitation === 'read') throw new Error('read denied')
          return { data: new Uint8ClampedArray([200, 150, 100, 255]) }
        }),
      }
      const canvas = { getContext: () => scene } as unknown as HTMLCanvasElement
      const portrait = { src: 'cat', width: 10, height: 10 } as HTMLImageElement
      await renderPostcardCanvas(canvas, {
        scene: { src }, note: '', postmarkDate: '',
        ...message,
        portrait: { src: 'cat', anchorX: 0.25, anchorY: 0.8, heightScale: 0.2, flip: true },
      }, '', {
        createCanvas: () => scratch,
        loadImage: async path => path === 'cat' ? portrait : { ...portrait, src: path },
      }, undefined, message ? 'postcard' : 'wall')
      return { canvas, scene, layer, scratch, portrait }
    }

    it.each([
      [{}, 602, 676],
      [{ noteAtTop: true }, 38, 34],
      [{ noteOnLeft: true }, 38, 676],
      [{ noteAtTop: true, noteOnLeft: false }, 602, 34],
    ] as const)('信纸默认自动选边，可单独指定左右位置 %o', async (message, x, y) => {
      const { scene } = await renderCard('/postcards/landmarks/fuji-v3.webp', undefined, message)
      expect(scene.roundRect).toHaveBeenCalledWith(x, y, 560, 190, 16)
    })

    it('墙图按缩放后的落脚点采色，仅着色猫层，投影跟随镜像和前后脚高度', async () => {
      const { canvas, scene, layer, scratch } = await renderCard(
        'https://cdn.example/postcards/rights-review/garden-v3.webp?rev=1',
      )
      expect([canvas.width, canvas.height]).toEqual([180, 135])
      expect(scene.getImageData).toHaveBeenCalledWith(38, 106, 14, 4)
      expect(layer.globalCompositeOperation).toBe('source-atop')
      expect(layer.fillRect).toHaveBeenCalledOnce()
      expect(scene.createLinearGradient).not.toHaveBeenCalled()
      expect(scene.scale).toHaveBeenCalledWith(-18, 18)
      expect(scene.translate).toHaveBeenCalledWith(-4, -1)
      expect(scene.translate).toHaveBeenCalledWith(3, 0)
      expect(scene.drawImage.mock.calls.at(-1)?.[0]).toBe(scratch)
    })

    it.each(['read', 'offscreen'] as const)(
      '画布能力受限时保留原猫图和脚底投影 %s', async limitation => {
        const { scene, portrait } = await renderCard('/postcards/landmarks/fuji-v3.webp', limitation)
        expect(scene.createRadialGradient).toHaveBeenCalledOnce()
        expect(scene.drawImage.mock.calls.at(-1)?.[0]).toBe(portrait)
      },
    )

    it.each(['/postcards/landmarks/fuji.webp', '/scenes/garden-v3.webp'])(
      '旧卡和其他目录沿用原合成方式 %s', async src => {
        const { scene, portrait } = await renderCard(src)
        expect(scene.getImageData).not.toHaveBeenCalled()
        expect(scene.ellipse).toHaveBeenCalledOnce()
        expect(scene.drawImage.mock.calls.at(-1)?.[0]).toBe(portrait)
      },
    )
  })

  it('生成适合下载且不含文件系统保留字符的文件名', () => {
    expect(postcardFileName(
      '巴黎 / 铁塔',
      '2026-07-20 12:34',
    )).toBe('咪游记-巴黎-铁塔-2026-07-20.png')
  })

  it('设备支持文件分享时打开原生分享面板', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const { dependencies, download } = createShareDependencies({
      canShare: () => true,
      share,
    })

    await expect(shareOrDownloadPostcard(
      new Blob(['png'], { type: 'image/png' }),
      'postcard.png',
      dependencies,
    )).resolves.toBe('shared')
    expect(share).toHaveBeenCalledOnce()
    expect(download).not.toHaveBeenCalled()
  })

  it('不支持文件分享或分享失败时回退为 PNG 下载', async () => {
    const share = vi.fn().mockRejectedValue(new Error('share failed'))
    const { dependencies, download } = createShareDependencies({
      canShare: () => true,
      share,
    })
    const blob = new Blob(['png'], { type: 'image/png' })

    await expect(shareOrDownloadPostcard(
      blob,
      'postcard.png',
      dependencies,
    )).resolves.toBe('downloaded')
    expect(download).toHaveBeenCalledWith(blob, 'postcard.png')
  })
})
