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

export interface LyricWord {
  /** 该字/词开始时间，秒 */
  time: number
  /** 持续时长，秒 */
  duration: number
  text: string
}

export interface LyricLine {
  /** 时间点，单位秒，保留毫秒精度 */
  time: number
  /** 原文。空串表示纯间奏占位行，由 UI 决定渲染成 ♪ 还是留白 */
  text: string
  /** 译文，没有则为空串 */
  trans: string
  /** 逐字时间轴，来自 /lyric/new 的 yrc；没有则退回行内插值 */
  words?: LyricWord[]
}

/** /lyric/new 的 yrc 解析结果（行级） */
export interface YrcLine {
  time: number
  duration: number
  text: string
  words: LyricWord[]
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

/** 只判断某行是否带时间标签（非 /g，避免 lastIndex 状态干扰 .test） */
const HAS_TIME_TAG = /\[\d{1,3}:\d{1,2}/

/** 歌词元信息解析调试开关：需要排查时置 true，平时关掉 */
const DEBUG_LYRIC_META = false

/**
 * 抽取歌词头部元信息（作词 / 作曲 / 编曲 / 制作人 / OP / SP 等）。
 *
 * NetEase 的 `/lyric/new` 里，`lrc.lyric` 与 `yrc.lyric` 都可能把这些信息以
 * `{"t":0,"c":[{"tx":"作词: "},{"tx":"陈天佑","li":…}]}` 的 **JSON 行**放在**唱词之前**
 * （注意：不是纯文本元信息行——lrc 里也长这样）。因此对两个字段用同一套按行分类：
 * - `{` 开头 → 是元信息对象，解析后取各段 `c[].tx` 拼接（段键兜底 tx→lx→w）；
 *   但带 `ws`（逐字时间轴）的是**唱词对象**，不是元信息，跳过；
 * - `[` 开头 → 是真正的唱词行（lrc 的 `[mm:ss]` / yrc 的 `[ms,dur]`），
 *   元信息都在唱词之前，遇到即**停止本来源**，避免把整首歌词误当元信息;
 * - 其它非空文本 → 直接当无标签元信息行（兼容个别接口写法）。
 * lrc / yrc 两路结果按「去空白整行」去重合并。
 */
export function parseLyricMeta(lrc: string, yrc?: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const push = (raw: string) => {
    const text = (raw || "").trim()
    if (!text) return
    const key = text.replace(/\s+/g, "")
    if (seen.has(key)) return
    seen.add(key)
    out.push(text)
  }
  // c 段拼接成一行文本
  const joinSeg = (c: unknown): string => {
    if (!Array.isArray(c)) return ""
    return c
      .map((seg) => {
        if (!seg || typeof seg !== "object") return ""
        const s = seg as Record<string, unknown>
        for (const k of ["tx", "lx", "w"]) {
          if (typeof s[k] === "string") return s[k] as string
        }
        return ""
      })
      .join("")
  }
  // 元信息对象：有 c 数组，且不含逐字时间轴 ws（带 ws 的是唱词对象）
  const isCreditObj = (obj: unknown): obj is {c: unknown[]} => {
    if (!obj || typeof obj !== "object") return false
    const c = (obj as {c?: unknown}).c
    if (!Array.isArray(c)) return false
    return c.every((seg) => !(seg && typeof seg === "object" && "ws" in (seg as object)))
  }
  const collect = (src?: string) => {
    if (!src) return
    for (const raw of src.split(/\r?\n/)) {
      const line = raw.trim()
      if (!line) continue
      const ch = line[0]
      if (ch === "[") break // 唱词开始，本来源的元信息已收集完
      if (ch === "{") {
        try {
          const obj = JSON.parse(line)
          if (isCreditObj(obj)) push(joinSeg(obj.c))
        } catch {
          /* 非法 JSON 行忽略 */
        }
      } else if (!HAS_TIME_TAG.test(line)) {
        push(safeDecode(line)) // 无标签纯文本元信息
      }
    }
  }

  collect(lrc)
  collect(yrc)

  if (DEBUG_LYRIC_META) {
    // eslint-disable-next-line no-console
    console.log("[lyricMeta]", out, "| lrc.len:", lrc?.length ?? 0, "yrc.len:", yrc?.length ?? 0)
  }
  return out
}

/** 每字估算演唱时长（秒）。没有逐字时间轴时用它把行时长摊到字上 */
export const PER_CHAR_SEC = 0.3
/** 一行至少唱这么久，避免短句一闪而过 */
export const MIN_LINE_SEC = 1.2

/**
 * 当前行已点亮的字数（逐字 karaoke 效果）。
 *
 * 没有 yrc 时的兜底：按行内进度插值摊到每个字。
 * 行时长取「到下一行的间隔」与「字数 × 每字估算」的较小值：
 * 间奏很长时不会把填充分散到整个间奏里，唱完就填满。
 */
export function litCharCount(
  played: number,
  time: number,
  end: number,
  charCount: number
): number {
  if (charCount <= 0) return 0
  const span = Math.min(
    Math.max(end - time, 0.1),
    Math.max(MIN_LINE_SEC, charCount * PER_CHAR_SEC)
  )
  const p = Math.min(1, Math.max(0, (played - time) / span))
  return Math.round(p * charCount)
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
 * 解析原文，并就地挂上译文与逐字时间轴。
 *
 * 三份数据都来自同一次 /lyric/new 响应，所以在这里一趟处理完，
 * 不再由调用方分两步解析再合并。
 *
 * @param lrc    接口 `lrc.lyric`
 * @param tlyric 接口 `tlyric.lyric`，可缺省
 * @param yrc    接口 `yrc.lyric`（逐字），可缺省
 */
export function parseLyric(lrc: string, tlyric?: string, yrc?: string): LyricLine[] {
  const main = parseLrc(lrc)
  if (!main.length) return []

  // 同一时间点重复出现时保留第一条有词的，避免空占位覆盖正文
  const byTime = new Map<number, {time: number; text: string}>()
  for (const item of main) {
    const key = Math.round(item.time * 1000)
    const prev = byTime.get(key)
    if (!prev || (!prev.text && item.text)) byTime.set(key, item)
  }
  let lines: LyricLine[] = [...byTime.values()]
    .sort((a, b) => a.time - b.time)
    .map((l) => ({time: l.time, text: l.text, trans: ""}))

  // NetEase 的 lrc 常夹带只有时间戳的空行（间奏占位），会在每句之间插一行，
  // 大字号 + 逐字效果下就是纯噪音，这里直接丢掉。
  // 整首都只有空行时保留原样，否则纯音乐会整片空白、看着像歌词没加载出来。
  const meaningful = lines.filter((l) => l.text)
  if (meaningful.length) lines = meaningful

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

  return attachWordTimings(lines, parseYrc(yrc ?? ""))
}

/* ==========================================================================
   逐字歌词（/lyric/new 的 yrc 字段）
   格式：[行起始ms,行时长ms](字起始ms,字时长ms,未知)文字(字起始ms,字时长ms,未知)文字…
   行首还可能出现 JSON 元数据（作曲/编曲/制作人），那不是唱词，跳过。
   ========================================================================== */

const YRC_LINE = /^\[(\d+),(\d+)\]/
const YRC_WORD = /\((\d+),(\d+),(\d+)\)/g

/** 时间对齐容差：lrc 多为厘秒精度，与 yrc 的毫秒可能有零点几秒内的舍入差 */
const YRC_MATCH_TOLERANCE = 0.08

const stripSpace = (s: string) => s.replace(/\s+/g, "")

export function parseYrc(raw: string): YrcLine[] {
  if (!raw) return []
  const out: YrcLine[] = []

  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.startsWith("{")) continue // JSON 元数据行
    const head = YRC_LINE.exec(line)
    if (!head) continue

    const rest = line.slice(head[0].length)
    const marks: {start: number; end: number; time: number; duration: number}[] = []
    YRC_WORD.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = YRC_WORD.exec(rest))) {
      marks.push({
        start: m.index,
        end: m.index + m[0].length,
        time: Number(m[1]) / 1000,
        duration: Number(m[2]) / 1000
      })
    }
    if (!marks.length) continue

    const words: LyricWord[] = []
    for (let i = 0; i < marks.length; i++) {
      // 每个时间标记后面、下一个标记之前的文本，就是这个标记对应的字/词
      const textEnd = i + 1 < marks.length ? marks[i + 1].start : rest.length
      const text = rest.slice(marks[i].end, textEnd)
      if (!text) continue
      words.push({time: marks[i].time, duration: marks[i].duration, text})
    }
    if (!words.length) continue

    out.push({
      time: Number(head[1]) / 1000,
      duration: Number(head[2]) / 1000,
      text: words.map((w) => w.text).join(""),
      words
    })
  }

  return out.sort((a, b) => a.time - b.time)
}

/**
 * 把逐字时间轴挂到已解析的歌词行上（parseLyric 内部使用）。
 *
 * 只在「时间对得上」且「去掉空白后文字完全一致」时才挂——
 * 文字对不上说明两份数据不是同一版，硬挂会让当前行唱的字和显示的字错位，
 * 宁可退回行内插值。
 */
function attachWordTimings(lines: LyricLine[], yrc: YrcLine[]): LyricLine[] {
  if (!yrc.length || !lines.length) return lines

  return lines.map((line) => {
    let best: YrcLine | null = null
    let bestDist = Infinity
    for (const y of yrc) {
      const d = Math.abs(y.time - line.time)
      if (d < bestDist) {
        bestDist = d
        best = y
      }
    }
    if (!best || bestDist > YRC_MATCH_TOLERANCE) return line
    if (stripSpace(best.text) !== stripSpace(line.text)) return line
    return {...line, words: best.words}
  })
}