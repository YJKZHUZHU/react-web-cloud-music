/** @format */

/**
 * LRC 歌词解析（原文 + 译文）。
 *
 * 为什么不用原来的 `Utils.formatterLyric`：
 * 1) 它产出 `Map<number, string[]>`，值是 `split(/\[(.+?)\]/)` 的原始切片，
 *    形如 `["00:12.34", "歌词"]`。遇到多时间戳行 `[00:12.34][00:45.00]歌词`
 *    会切出 3 段，下游 `useActiveLyric` 里 `target.length === 2` 的判断落空，
 *    直接回退到上一行 —— 整首先后错行。
 * 2) 只吃 `lrc.lyric`，接口返回的 `tlyric`（译文）被整个丢掉。
 * 3) 对每行无条件 `decodeURIComponent`，歌词里出现裸 `%`（如「100%」）会抛
 *    URIError，整首歌词解析失败。
 * 4) Map 无序语义靠插入顺序，且持久化要自定义 replacer/reviver 来回转数组。
 *
 * 这里改为**按时间升序的有序数组**，高亮用下标而不是文本相等
 * （文本相等会让副歌重复句同时高亮，且 scrollToElement 永远跳到第一个匹配）。
 */

export interface LyricLine {
  /** 时间点，单位秒，保留毫秒精度 */
  time: number
  /** 原文。空串表示纯间奏占位行，由 UI 决定渲染成 ♪ 还是留白 */
  text: string
  /** 译文，没有则为空串 */
  trans: string
}

/** `[mm:ss]` / `[mm:ss.xx]` / `[mm:ss.xxx]` / `[mm:ss:xx]`，分钟允许 1-3 位 */
const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g

/** 译文与原文的时间对齐容差（秒）。网易云 tlyric 基本逐行对齐，留一点余量吸收精度差 */
const TRANS_TOLERANCE = 0.35

/** 歌词里可能出现的裸 % 会让 decodeURIComponent 抛 URIError，解码失败就用原文 */
const safeDecode = (s: string): string => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/** 只解析时间标签，不含译文合并。导出以便单测与复用 */
export function parseLrc(raw: string): {time: number; text: string}[] {
  if (!raw) return []
  const out: {time: number; text: string}[] = []

  for (const line of raw.split(/\r?\n/)) {
    if (!line) continue
    TIME_TAG.lastIndex = 0
    const times: number[] = []
    let m: RegExpExecArray | null
    while ((m = TIME_TAG.exec(line))) {
      const minute = Number(m[1])
      const second = Number(m[2])
      const fracRaw = m[3] ?? ""
      // 小数位按位数定标：.5 → 0.5s，.50 → 0.50s，.500 → 0.500s
      const frac = fracRaw ? Number(fracRaw) / Math.pow(10, fracRaw.length) : 0
      if (second >= 60) continue // 非法时间标签，丢弃而不是算出错误时间
      times.push(minute * 60 + second + frac)
    }
    if (!times.length) continue // [ti:] [ar:] [by:] [offset:] 之类元信息行

    const text = safeDecode(line.replace(TIME_TAG, "")).trim()
    // 同一行挂多个时间戳 = 同一句在多处重复，展开成多条，各自独立高亮
    for (const time of times) out.push({time, text})
  }

  return out
}

/** 按下标二分找最后一个 time <= target 的项，找不到返回 -1 */
export function findActiveIndex(lines: LyricLine[], seconds: number): number {
  let lo = 0
  let hi = lines.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].time <= seconds) {
      ans = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return ans
}

/**
 * 解析原文并合并译文。
 * @param lrc  接口 `lrc.lyric`
 * @param tlyric 接口 `tlyric.lyric`，可缺省
 */
export function parseLyric(lrc: string, tlyric?: string): LyricLine[] {
  const main = parseLrc(lrc)
  if (!main.length) return []

  // 同一时间点重复出现时保留第一条有词的，避免空占位覆盖正文
  const byTime = new Map<number, {time: number; text: string}>()
  for (const item of main) {
    const key = Math.round(item.time * 1000)
    const prev = byTime.get(key)
    if (!prev || (!prev.text && item.text)) byTime.set(key, item)
  }
  const lines: LyricLine[] = [...byTime.values()]
    .sort((a, b) => a.time - b.time)
    .map((l) => ({time: l.time, text: l.text, trans: ""}))

  const trans = parseLrc(tlyric ?? "")
    .filter((l) => l.text)
    .sort((a, b) => a.time - b.time)

  if (trans.length) {
    // 双指针就近匹配：两条序列都已升序，整体 O(n+m)
    let j = 0
    for (const line of lines) {
      while (j + 1 < trans.length && Math.abs(trans[j + 1].time - line.time) <= Math.abs(trans[j].time - line.time)) {
        j++
      }
      if (Math.abs(trans[j].time - line.time) <= TRANS_TOLERANCE) {
        line.trans = trans[j].text
      }
    }
  }

  return lines
}