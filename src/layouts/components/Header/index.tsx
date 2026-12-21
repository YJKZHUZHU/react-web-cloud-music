/** @format */

import {FC, PropsWithChildren, useEffect, useState} from "react"
import {history} from "@umijs/max"
import {UserContent, Search, AddSongList} from "./components"
import ThemeSettings from "@/components/ThemeSettings"
import classNames from "classnames"
import home from "@/assets/home.png"
import {useHistoryStore} from "@/store/history"
import {useShowPlayer, useSetShowPlayer} from "@/store/player"
import styles from "./index.scss"
import {Flex} from "antd"
import {DownOutlined, LeftOutlined, RightOutlined} from "@ant-design/icons"

const Header: FC<PropsWithChildren> = ({children}) => {
  // 只订阅「能否前进/后退」布尔值：整数组订阅会让每次路由切换都重渲染整个工具栏。
  // 同时去掉 useLocation 订阅（点击时用 history.location 取当前路径），
  // 路由切换不再触发 Header 重渲染，配合子组件 memo 让工具栏保持静止。
  const canGo = useHistoryStore((state) => state.historyList.length > 1)
  const showPlayer = useShowPlayer()
  const setShowPlayer = useSetShowPlayer()

  return (
    <header className={classNames("relative flex bg-[var(--surface)] glass-surface h-[60px]")}>
      <Flex justify="center" align="center" className=" w-[220px] pl-[24px]">
        <img
          alt=""
          onClick={() => history.push("/personal-recommendation")}
          className=" w-[120px]"
          src={home}
        />

        <Flex align="center" flex={1} justify="end" gap={8}>
          {showPlayer ? (
            <Flex
              onClick={() => setShowPlayer(false)}
              align="center"
              justify="center"
              className={classNames(
                "w-[30px] h-[30px] cursor-pointer hover:bg-[var(--hover-bg)] hover:rounded-[50%]"
              )}>
              <DownOutlined />
            </Flex>
          ) : (
            <>
              <Flex
                onClick={() => {
                  // if (historyList?.length <= 1) return
                  history.back()
                }}
                align="center"
                justify="center"
                className={classNames("w-[30px] h-[30px] cursor-pointer", {
                  // "text-[var(--text-mute)]": historyList?.length <= 1,
                  "hover:bg-[var(--hover-bg)]": canGo,
                  "hover:rounded-[50%]": canGo,
                  "cursor-pointer": canGo
                })}>
                <LeftOutlined />
              </Flex>

              <Flex
                onClick={() => {
                  console.log("history", history.listen)
                  // 点击时才取最新数组做 findIndex，不为它订阅整个 historyList
                  const index = useHistoryStore
                    .getState()
                    .historyList.findIndex((item) => item.pathname === history.location.pathname)
                  console.log("index--", index)
                  // if (historyList?.length <= 1 || (index !== -1 && index !== historyList.length - 1)) {
                  //   return
                  // }
                  // history.go(1)
                  history.forward()
                }}
                align="center"
                justify="center"
                className={classNames(
                  "w-[30px] h-[30px] cursor-pointer hover:bg-[var(--hover-bg)] hover:rounded-[50%]",
                  {
                    // "text-[var(--text-mute)]":
                    //   historyList?.length <= 1 ||
                    //   historyList.at(-1)?.pathname === location.pathname,
                    "hover:bg-[var(--hover-bg)]": canGo,
                    "hover:rounded-[50%]": canGo,
                    "cursor-pointer": canGo
                  }
                )}>
                <RightOutlined />
              </Flex>
            </>
          )}
        </Flex>
      </Flex>
      <Flex gap={12} align="center" flex={1} justify="end" className="  pr-[20px]">
        {children}

        <ThemeSettings/>
        <Search />
        <AddSongList />
      </Flex>
    </header>
  )
}

export default Header
