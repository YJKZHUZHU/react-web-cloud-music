/** @format */
/**
 * 主题化位图图标：用 CSS mask 把 PNG 的 alpha 形状抠出，颜色填充 CSS 变量，
 * 从而随深浅模式与主题色动态变化（原生 <img> 的固定色做不到）。
 * 仅适用于「单色 + 透明底」的 UI 图标；多色插画 / logo / 封面请继续用 <img>。
 */
import {CSSProperties, FC, MouseEventHandler} from "react"

interface Props {
  src: string
  className?: string
  /** 填充色，默认次级文字色；传 var(--accent) 可跟随主色 */
  color?: string
  style?: CSSProperties
  alt?: string
  onClick?: MouseEventHandler<HTMLSpanElement>
}

const ThemeIcon: FC<Props> = ({src, className, color = "var(--text-2)", style, alt, onClick}) => (
  <span
    role="img"
    aria-label={alt}
    aria-hidden={alt ? undefined : true}
    className={className}
    onClick={onClick}
    style={{
      display: "inline-block",
      backgroundColor: color,
      WebkitMaskImage: `url(${src})`,
      maskImage: `url(${src})`,
      WebkitMaskRepeat: "no-repeat",
      maskRepeat: "no-repeat",
      WebkitMaskSize: "contain",
      maskSize: "contain",
      WebkitMaskPosition: "center",
      maskPosition: "center",
      ...style
    }}
  />
)

export default ThemeIcon
