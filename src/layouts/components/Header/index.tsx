/** @format */

import {FC, PropsWithChildren} from "react"
import {Search, UserContent} from "./components"
import ThemeSettings from "@/components/ThemeSettings"
import classNames from "classnames"
import styles from "./index.scss"
import {Flex} from "antd"

const Header: FC<PropsWithChildren> = ({children}) => {
  return (
    <header className={classNames("relative flex bg-[var(--top-bg)] glass-surface glass-top h-[60px]")}>
      {/* 收起入口统一放到播放面板内（PlayerLayout 的「⌄ 收起」）。
          原先这里在 showPlayer 变 true 的同帧就渲染 ▼，而面板是 lazy + 下一帧才挂载，
          首帧 Header 的 ▼ 会先闪现再被面板盖住——故移除，消除闪烁。 */}
      <Flex gap={12} align="center" flex={1} justify="end" className="  pl-[16px] pr-[20px]">
        {children}
        <ThemeSettings/>
        <Search />
        {/* 新建歌单入口已移至侧栏「创建的歌单」组头，顶栏不再重复放置 */}
        <UserContent />
      </Flex>
    </header>
  )
}

export default Header
