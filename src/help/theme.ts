/** @format */
/**
 * 主题引擎：把「主题设置」状态（模式 / 主题色 / 毛玻璃 / 圆角）落到 DOM。
 * - 深浅模式：body 上挂 body-wrap-black / body-wrap-shallow（沿用 variables.scss 既有 token），
 *   同时 html[data-theme] 驱动 tokens.scss 里的全局覆盖层。
 * - 主题色：CSS 变量 --accent / --accent2（自定义色自动派生副色），antd colorPrimary 由 antdThemeOf 提供。
 * - 毛玻璃：html[data-glass] + --glass-blur，玻璃面元素统一挂 .glass-surface。
 */
import {theme as antdTheme} from "antd"
import type {ThemeConfig} from "antd/es/config-provider"

export type ThemeMode = "system" | "dark" | "light"
export type SkinKey = "brand" | "red" | "amber" | "blue" | "matcha" | "custom"
export type RadiusKey = "s" | "m" | "l"
/** 播放面板封面形态：方形（Apple Music）/ 黑胶（网易云） */
export type CoverStyleKey = "square" | "vinyl"

export interface IThemeState {
  /** 外观模式：跟随系统 / 深色 / 浅色 */
  mode: ThemeMode
  /** 个人主题色（brand 为应用原有主色；custom 为自定义取色） */
  skin: SkinKey
  /** 自定义主题色（skin=custom 时生效） */
  customColor: string
  /** 毛玻璃质感开关 */
  glass: boolean
  /** 毛玻璃模糊强度（px，0-60） */
  glassBlur: number
  /** 圆角风格：紧凑 / 标准 / 圆润 */
  radius: RadiusKey
  /** 播放面板封面形态 */
  coverStyle: CoverStyleKey
}

export const DEFAULT_THEME: IThemeState = {
  mode: "light",
  skin: "brand",
  customColor: "#169987",
  glass: false,
  glassBlur: 34,
  radius: "m",
  coverStyle: "vinyl"
}

export const COVER_LABEL: Record<CoverStyleKey, string> = {
  square: "方形",
  vinyl: "黑胶"
}

/**
 * 参与全局着色（DOM CSS 变量 / antd token）的那部分主题状态。
 * 封面形态只影响播放面板自身渲染，不进全局，所以从这两个函数的入参里排除——
 * 这样 ThemeProvider 不必订阅 coverStyle，切换封面形态不会重渲染整个应用。
 */
export type ThemeSkinState = Omit<IThemeState, "coverStyle">

/** [主色, 副色] —— 云红 / 琥珀 / 暮蓝 / 抹茶 取自原型四套主题，brand 为本应用原有主色 */
export const SKINS: Record<Exclude<SkinKey, "custom">, [string, string]> = {
  brand: ["#169987", "#3FC7B4"],
  red: ["#EC4141", "#FF7A45"],
  amber: ["#F5A623", "#FFD166"],
  blue: ["#4F7CFF", "#8AB4FF"],
  matcha: ["#22B573", "#7BD88F"]
}

export const SKIN_LABEL: Record<SkinKey, string> = {
  brand: "青柠",
  red: "云红",
  amber: "琥珀",
  blue: "暮蓝",
  matcha: "抹茶",
  custom: "自定义"
}

export const MODE_LABEL: Record<ThemeMode, string> = {
  system: "跟随系统",
  dark: "深色",
  light: "浅色"
}

/** 圆角三档：CSS 变量（供自绘组件）与 antd borderRadius token 各自映射 */
export const RADIUS_CSS: Record<RadiusKey, [string, string, string]> = {
  s: ["4px", "6px", "8px"],
  m: ["6px", "10px", "14px"],
  l: ["10px", "16px", "22px"]
}
export const RADIUS_ANTD: Record<RadiusKey, number> = {s: 4, m: 6, l: 10}

/** 把 #rrggbb 向白色方向提亮 f（0-1），用于自定义色的渐变副色 */
export function lightenHex(hex: string, f: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const ch = (v: number) => Math.round(v + (255 - v) * f)
  const r = ch((n >> 16) & 255)
  const g = ch((n >> 8) & 255)
  const b = ch(n & 255)
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`
}

export function skinColors(s: Pick<IThemeState, "skin" | "customColor">): [string, string] {
  if (s.skin === "custom") {
    const c = /^#[0-9a-f]{6}$/i.test(s.customColor) ? s.customColor : SKINS.brand[0]
    return [c, lightenHex(c, 0.45)]
  }
  return SKINS[s.skin] || SKINS.brand
}

/** system 模式下以系统外观为准，并跟随系统变化（监听在 ThemeProvider 里做） */
export function isDarkMode(mode: ThemeMode): boolean {
  if (mode === "dark") return true
  if (mode === "light") return false
  return !!(typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches)
}

let animTimer: number | null = null
/** 切换过渡（约 380ms 颜色渐变），完成后移除过渡类，避免影响其余交互手感 */
function animOnce() {
  document.body.classList.add("theme-anim")
  if (animTimer !== null) window.clearTimeout(animTimer)
  animTimer = window.setTimeout(() => {
    document.body.classList.remove("theme-anim")
    animTimer = null
  }, 470)
}

export function applyThemeToDom(s: ThemeSkinState, opts: {quiet?: boolean} = {}) {
  const dark = isDarkMode(s.mode)
  const [a1, a2] = skinColors(s)
  const html = document.documentElement
  if (!opts.quiet) animOnce()
  html.setAttribute("data-theme", dark ? "dark" : "light")
  html.setAttribute("data-glass", s.glass ? "on" : "off")
  // 沿用原 setTheme 的 body-wrap 体系（variables.scss 依赖它）
  document.body.classList.remove("body-wrap-black", "body-wrap-shallow")
  document.body.classList.add(dark ? "body-wrap-black" : "body-wrap-shallow")
  html.style.setProperty("--accent", a1)
  html.style.setProperty("--accent2", a2)
  html.style.setProperty("--accent-grad", `linear-gradient(135deg, ${a1}, ${a2})`)
  html.style.setProperty("--glass-blur", `${Math.min(60, Math.max(0, Math.round(s.glassBlur)))}px`)
  const r = RADIUS_CSS[s.radius] || RADIUS_CSS.m
  html.style.setProperty("--r-s", r[0])
  html.style.setProperty("--r-m", r[1])
  html.style.setProperty("--r-l", r[2])
}

/** 供根级 ConfigProvider 使用：深浅算法 + 主题色 + 圆角 */
export function antdThemeOf(s: ThemeSkinState): ThemeConfig {
  const [a1] = skinColors(s)
  return {
    algorithm: isDarkMode(s.mode) ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: a1,
      colorInfo: a1,
      borderRadius: RADIUS_ANTD[s.radius] || RADIUS_ANTD.m
    },
    components: {
      // 侧边栏 Menu 底色透明，让 aside 的毛玻璃 / 环境光透出来
      Menu: {itemBg: "transparent", subMenuItemBg: "transparent"}
    }
  }
}
