/** @format */
/**
 * 主题根容器：包裹整个应用（umi rootContainer）。
 * 1. 订阅主题 store，把状态同步到 DOM（body-wrap-* / html[data-theme|data-glass] / CSS 变量）；
 * 2. 「跟随系统」时监听系统外观变化，实时同步；
 * 3. 为 antd 提供动态 ConfigProvider（深浅算法 + 主题色 + 圆角）。
 */
import {FC, ReactNode, useEffect} from "react"
import {ConfigProvider} from "antd"
import {useThemeStore} from "@/store/theme"
import {antdThemeOf, applyThemeToDom} from "@/help/theme"

interface Props {
  children?: ReactNode
}

export const ThemeProvider: FC<Props> = ({children}) => {
  const mode = useThemeStore((s) => s.mode)
  const skin = useThemeStore((s) => s.skin)
  const customColor = useThemeStore((s) => s.customColor)
  const glass = useThemeStore((s) => s.glass)
  const glassBlur = useThemeStore((s) => s.glassBlur)
  const radius = useThemeStore((s) => s.radius)

  const state = {mode, skin, customColor, glass, glassBlur, radius}

  useEffect(() => {
    applyThemeToDom(state)
    if (mode !== "system") return
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)")
    if (!mq) return
    const onChange = () => applyThemeToDom(state)
    mq.addEventListener ? mq.addEventListener("change", onChange) : mq.addListener(onChange)
    return () => {
      mq.removeEventListener
        ? mq.removeEventListener("change", onChange)
        : mq.removeListener(onChange)
    }
  }, [mode, skin, customColor, glass, glassBlur, radius])

  return <ConfigProvider theme={antdThemeOf(state)}>{children}</ConfigProvider>
}

export default ThemeProvider
