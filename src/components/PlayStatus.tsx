/** @format */

import {usePlayer} from "@/store/player"
import {FC, ReactNode} from "react"
import playing from "@/assets/playing.png"
import classNames from "classnames"
import ThemeIcon from "@/components/ThemeIcon"

interface Props {
  id: string | number
  className?: string
  children?: ReactNode
}
const PlayStatus: FC<Props> = (props) => {
  const {id, className, children} = props
  // 布尔 selector：切歌时只有「旧当前行 / 新当前行」两个组件重渲染，
  // 而不是整张表每行都跟着 songId 重渲染
  const active = usePlayer((state) => String(state.songId) === String(id))
  return active ? (
    <ThemeIcon className={classNames("h-[16px] w-[16px]", className)} color="var(--accent)" src={playing} alt="" />
  ) : (
    <>{children}</>
  )
}

export default PlayStatus
