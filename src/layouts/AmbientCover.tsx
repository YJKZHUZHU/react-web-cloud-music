/** @format */

/**
 * 封面环境光。
 *
 * tokens.scss 的 .app-amb 已经在读 --amb1 / --amb2，layouts 也已挂载那一层，
 * 但两个变量原本只由 --accent 派生。这里把封面取色灌进去，切歌时整个应用的
 * 玻璃面（顶栏 / 侧边栏 / 播放条 / 队列）跟着封面呼吸，而不只是播放面板。
 *
 * 独立成一个不渲染任何 DOM 的组件：只订阅封面 url 与外观模式，
 * 取色结果直接写 CSS 变量，不触发任何兄弟组件重渲染。
 * 取不到色（CORS / 超时）就移除内联变量，回退到 tokens.scss 的主题派生值。
 */
import {memo, useEffect} from "react"
import {extractCoverColors} from "@/help/coverColor"
import {rgba} from "@/help/colorPick"
import {isDarkMode} from "@/help/theme"
import {usePlayer} from "@/store/player"
import {useThemeMode} from "@/store/theme"

const AmbientCover = memo(() => {
  const backgroundImg = usePlayer((s) => s.songObj.backgroundImg)
  const mode = useThemeMode()

  useEffect(() => {
    const html = document.documentElement
    const clear = () => {
      html.style.removeProperty("--amb1")
      html.style.removeProperty("--amb2")
    }
    if (!backgroundImg) {
      clear()
      return
    }
    let cancelled = false
    extractCoverColors(backgroundImg).then((colors) => {
      // 切歌快时前一张的结果可能后到，过期直接丢弃
      if (cancelled) return
      if (!colors) {
        clear()
        return
      }
      const dark = isDarkMode(mode)
      html.style.setProperty("--amb1", rgba(colors[0], dark ? 0.46 : 0.32))
      html.style.setProperty("--amb2", rgba(colors[1], dark ? 0.34 : 0.26))
    })
    return () => {
      cancelled = true
    }
  }, [backgroundImg, mode])

  return null
})
AmbientCover.displayName = "AmbientCover"

export default AmbientCover