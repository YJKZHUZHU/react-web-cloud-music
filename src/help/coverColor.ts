/** @format */

/**
 * 封面取色的 IO 部分：加载缩略图、画 canvas、取像素。纯算法在 @/help/colorPick。
 *
 * 关键点：
 * 1) 必须用独立的 Image 且 crossOrigin="anonymous"。直接拿页面里 <Image> 渲染的
 *    DOM 节点画 canvas 会污染画布，getImageData 抛 SecurityError。
 * 2) 网易云 CDN 不保证给 CORS 头，取不到就返回 null，由调用方回退到主题色，
 *    绝不能因为取色失败影响播放或界面。
 * 3) 只取 48x48 缩略图再降到 24x24 采样，不拉原图。
 */
import {compressImg} from "@/help/img"
import {pickCoverColors} from "@/help/colorPick"

/** 同一张封面只算一次：面板反复开合、组件重挂载都不重复解码 */
const cache = new Map<string, [string, string] | null>()

const LOAD_TIMEOUT = 4000
const SAMPLE = 24

const loadImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.decoding = "async"
    const done = (ok: boolean) => {
      clearTimeout(timer)
      img.onload = null
      img.onerror = null
      resolve(ok ? img : null)
    }
    const timer = setTimeout(() => done(false), LOAD_TIMEOUT)
    img.onload = () => done(true)
    img.onerror = () => done(false)
    img.src = src
  })

/**
 * 取封面的两个代表色。失败（CORS / 加载超时 / 解码异常）返回 null。
 * 结果按 url 缓存，含失败结果，避免反复重试同一张取不到的图。
 */
export async function extractCoverColors(url: string): Promise<[string, string] | null> {
  if (!url) return null
  const cached = cache.get(url)
  if (cached !== undefined) return cached

  let result: [string, string] | null = null
  try {
    const img = await loadImage(compressImg(url, [48, 48], 1))
    if (img) {
      const canvas = document.createElement("canvas")
      canvas.width = SAMPLE
      canvas.height = SAMPLE
      const ctx = canvas.getContext("2d", {willReadFrequently: true})
      if (ctx) {
        ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE)
        // 画布被跨源图污染时这里抛 SecurityError，落到 catch 返回 null
        const {data} = ctx.getImageData(0, 0, SAMPLE, SAMPLE)
        result = pickCoverColors(data)
      }
    }
  } catch {
    result = null
  }

  cache.set(url, result)
  return result
}