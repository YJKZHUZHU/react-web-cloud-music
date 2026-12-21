/** @format */

/**
 * 封面取色的纯算法部分：只吃像素，不碰 DOM、不依赖任何模块，便于单测。
 * 加载图片 / 画 canvas / 处理 CORS 在 @/help/coverColor。
 */

const toHex = (r: number, g: number, b: number) =>
  "#" + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1)

/** 返回 [饱和度, 色相(度)] */
const satHue = (r: number, g: number, b: number): [number, number] => {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return [0, 0]
  const l = (max + min) / 2
  const s = d / (l > 127.5 ? 510 - max - min : max + min)
  let h: number
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60
  else if (max === g) h = ((b - r) / d + 2) * 60
  else h = ((r - g) / d + 4) * 60
  return [s, h]
}

const hueGap = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/**
 * 从 RGBA 像素里挑两个代表色。
 * - 4bit/通道量化合并相近色，桶内保留原始均值，避免量化把颜色压暗
 * - 近黑 / 近白不参与：做光晕只会把界面糊成灰
 * - 排序权重 = 面积 × 饱和度，既要占比大也要够鲜艳
 * - 第二色优先拉开色相（>30°），拉不开就退而取次高分，保证两团光晕有层次
 * 全部像素都被过滤掉时返回 null。
 */
export function pickCoverColors(data: Uint8ClampedArray | number[]): [string, string] | null {
  const buckets = new Map<number, {n: number; r: number; g: number; b: number}>()
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    if (max < 40 || min > 225) continue
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const cur = buckets.get(key)
    if (cur) {
      cur.n++
      cur.r += r
      cur.g += g
      cur.b += b
    } else {
      buckets.set(key, {n: 1, r, g, b})
    }
  }

  const ranked = [...buckets.values()]
    .map((v) => {
      const r = v.r / v.n
      const g = v.g / v.n
      const b = v.b / v.n
      const [s, h] = satHue(r, g, b)
      return {r, g, b, h, score: v.n * (0.25 + s)}
    })
    .sort((a, b) => b.score - a.score)

  if (!ranked.length) return null
  const first = ranked[0]
  const second = ranked.find((c) => hueGap(c.h, first.h) > 30) ?? ranked[1] ?? first
  return [toHex(first.r, first.g, first.b), toHex(second.r, second.g, second.b)]
}

export const rgba = (hex: string, alpha: number): string => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}