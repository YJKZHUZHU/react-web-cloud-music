/** @format */

import {FC, Suspense, lazy, useEffect, useState} from "react"
import {Flex} from "antd"
import {useLocation, useRouteProps, Outlet} from "@umijs/max"
import {useApp} from "@/hooks"
import {useSetIsPlay, useShowPlayer} from "@/store/player"
import classNames from "classnames"
import {useSetActiveMenu} from "@/store/app"
import QueuePane from "./QueuePane"
import PlayerEngine from "./PlayerEngine"
import AmbientCover from "./AmbientCover"
import Footer from "./Footer"
import {Header, Aside, TagsView} from "./components"
import {MenuKeyEnum, LOVE_MUSIC_LIST_ID, playlistMenuKey} from "@/constants/layout"

/**
 * 播放器大面板（歌词 / 相似歌单 / 评论）。
 * 它依赖 @better-scroll 三个子包，却只在用户点开时可见——静态引入会把这套代码
 * 塞进每个页面都要加载的 layout chunk，所以改成首次打开时才挂载。
 * 挂载后不再卸载，以保留关闭动画与已初始化的 BScroll 实例。
 */
const PlayerLayout = lazy(() => import("./PlayerLayout"))

const BasicLayout: FC = () => {
  useApp()
  const setIsPlay = useSetIsPlay()
  const {pathname} = useLocation()
  const routeProps = useRouteProps()
  const setActiveMenu = useSetActiveMenu()
  const showPlayer = useShowPlayer()
  const [playerMounted, setPlayerMounted] = useState(false)

  // 只在第一次打开时触发挂载
  useEffect(() => {
    if (showPlayer) setPlayerMounted(true)
  }, [showPlayer])

  const showFooter = !pathname.startsWith("/mv-detail") && !pathname.startsWith("/video-detail")

  useEffect(() => {
    if (!showFooter) {
      setIsPlay(false)
    }
  }, [showFooter])

  // useRouteProps 每次渲染都返回新对象，依赖它会让本 effect 每次渲染都执行。
  // 改依赖稳定的 parentKey + pathname：pathname 必须保留——/playList/:id 路由没有
  // parentKey，从「我喜欢的音乐」切到其它歌单时要靠 pathname 变化重置菜单高亮。
  // 三段式侧栏：/playList/:id 泛化为「喜欢歌单 → MY_LOVE_MUSIC，其余 → pl-<id>」，
  // 与 Aside 里歌单条目的动态 key 对应。
  useEffect(() => {
    const match = pathname.match(/^\/playList\/(\d+)/)
    if (match) {
      setActiveMenu(
        match[1] === LOVE_MUSIC_LIST_ID ? MenuKeyEnum.MY_LOVE_MUSIC : playlistMenuKey(match[1])
      )
    } else {
      setActiveMenu(routeProps.parentKey || "")
    }
  }, [routeProps.parentKey, pathname])

  return (
    // 左右结构：左列（logo/用户/菜单）通高，右列 = 顶部工具条 + 内容区；播放条 Footer fixed 通栏
    <Flex className={classNames("relative h-[100vh] min-w-[1280px] overflow-y-hidden")}>
      {/* 环境光晕底：供顶部 / 侧边栏 / 播放条毛玻璃模糊采样 */}
      <div className="app-amb" aria-hidden="true" />
      <Aside visible={showFooter} />
      {/* 右列容器必须保持透明：Header 的毛玻璃要直接采样底层 app-amb，
          实色底只铺在内容区自己身上，否则顶栏 backdrop-filter 糊的是纯色 = 看不出玻璃 */}
      <Flex vertical flex={1} className="min-w-0">
        <Header>
          <TagsView />
        </Header>
        <div
          id="_contentContainer"
          className={classNames(
            "bg-[var(--content-bg)] bg-[length:40px_40px] bg-no-repeat relative  overflow-scroll px-[30px] pt-[30px] flex flex-col flex-1 h-[calc(100vh-60px)] w-full",
            showFooter ? "pb-[110px]" : "pb-[30px]"
          )}>
          <Outlet />
        </div>
      </Flex>

      {/* 播放内核常驻：不随任何一块 UI 挂载/卸载，seek 由 store 指令驱动 */}
      <PlayerEngine />
      {/* 封面取色 → 全局环境光，不渲染 DOM */}
      <AmbientCover />
      <Footer
        className={classNames(
          "motion-panel",
          showFooter ? "transform-none" : "translate-y-[80px]"
        )}
      />
      {playerMounted && (
        <Suspense fallback={null}>
          <PlayerLayout />
        </Suspense>
      )}
      <QueuePane />
    </Flex>
  )
}

export default BasicLayout
