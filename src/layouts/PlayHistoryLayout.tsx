/** @format */

import {
  FileAddOutlined,
  PauseOutlined,
  PlayCircleOutlined,
  RightSquareOutlined
} from "@ant-design/icons"
import {Divider, Flex, message} from "antd"
import Utils from "@/help/index"
import classnames from "classnames"
import {
  ISongsItem,
  useGetSongInfo,
  usePlayHistory,
  usePlayer,
  useSetPlayHistory,
  useSetShowPlayRecord,
  useShowPlayRecord
} from "@/store/player"
import classNames from "classnames"
import {memo, useEffect} from "react"
import {history} from "@umijs/max"
import {Artists, Tag} from "@/components"
import VirtualList from "rc-virtual-list"
import {useVirtualListHeight} from "@/hooks"

interface IHistoryRowProps {
  item: ISongsItem
  index: number
  getSongInfo: (id: number) => void
}

/**
 * 行抽成 memo 组件：高亮用布尔 selector（songId === item.id）订阅，
 * 切歌时只有旧/新两行高亮翻转，其余行 props 不变直接跳过重渲染。
 * 固定 h-[40px] 与 VirtualList 的 itemHeight 对齐，保证虚拟滚动定位准确。
 */
const HistoryRow = memo(({item, index, getSongInfo}: IHistoryRowProps) => {
  const isActive = usePlayer((state) => state.songId === item.id)

  return (
    <Flex
      onDoubleClick={() => getSongInfo(item.id)}
      gap={12}
      align="center"
      justify="space-between"
      className={classNames(
        "px-[24px] h-[40px] cursor-default relative",
        {
          "bg-[var(--surface-2)]": index % 2 !== 0
        },
        "hover:bg-[var(--hover-bg)]"
      )}
    >
      {isActive && (
        <PauseOutlined className="text-[#C52727] text-[12px] absolute left-[10px] top-[12px]" />
      )}
      <Flex align="center" gap={4} className="w-[350px]">
        <span
          className={classNames(
            " line-clamp-1 text-[var(--text-strong)] hover:text-[var(--text-strong)]",
            {
              "text-[#C52727]": isActive,
              "hover:text-[#C52727]": isActive
            }
          )}
        >
          {item.name}
        </span>
        {item.tns && item.tns.length !== 0 && (
          <span className="text-[var(--text-mute)]">({item.tns.join()})</span>
        )}
        {item?.sq && (
          <Tag color="#C52627" borderColor="#C52627">
            SQ
          </Tag>
        )}
        {item.mv !== 0 && (
          <PlayCircleOutlined
            onClick={() => history.push(`/mv-detail/${item.mv}`)}
            className="text-[#C52626]"
          />
        )}
      </Flex>

      <Artists className="flex-1" max={2} data={item.ar} />

      <span className="w-[50px] text-left text-[var(--text-mute)] hover:text-[var(--text-strong)]">
        {Utils.formatSeconds(item.dt)}
      </span>
    </Flex>
  )
})

const PlayHistoryLayout = () => {
  const showPlayRecord = useShowPlayRecord()
  const playHistory = usePlayHistory()
  const setShowPlayRecord = useSetShowPlayRecord()
  const setPlayHistory = useSetPlayHistory()
  const getSongInfo = useGetSongInfo()
  // 面板是 fixed 布局，不在 #_contentContainer 内：以列表容器自身实测高度为准。
  // 容器常驻（关闭时只是空壳），hook 挂载时即可测得，窗口 resize 由 hook 处理。
  const listHeight = useVirtualListHeight(0, "#_PlayHistoryList")

  // 面板打开时才挂监听；关闭时完全不挂，避免全站每次点击都走一遍 DOM 判断并写 store。
  useEffect(() => {
    if (!showPlayRecord) return

    const onClickOutside = (event: MouseEvent) => {
      const targetElement = document.getElementById("_PlayHistoryLayout")
      const ignoreElement = document.getElementById("_footer")
      const target = event.target as Node | null
      if (!target) return
      // 点击面板内部或底栏（底栏上有开/关按钮）不算外部点击
      if (targetElement?.contains(target) || ignoreElement?.contains(target)) return
      setShowPlayRecord(false)
    }

    document.addEventListener("click", onClickOutside)
    // 必须用同一个函数引用注册和移除；原实现 `return document.removeEventListener(...)`
    // 是立即调用了一个新函数，监听器永不移除。
    return () => document.removeEventListener("click", onClickOutside)
  }, [showPlayRecord, setShowPlayRecord])

  return (
    <Flex
      id="_PlayHistoryLayout"
      vertical
      gap={16}
      className={classnames(
        " w-[640px] fixed top-[60px] bottom-[80px] left-[calc(100%)]  bg-[var(--surface)] glass-surface z-[1001] overflow-x-hidden overflow-y-scroll transition-transform ",
        !showPlayRecord ? "transform-none" : "translate-x-[-640px]"
      )}
    >
      <Flex vertical gap={18} className="px-[24px]">
        <span className="text-[var(--text-strong)] text-[20px] font-[600]">当前播放</span>
        <Flex justify="space-between">
          <span className="text-[var(--text-mute)]">共{playHistory.length}首</span>
          <Flex gap={12}>
            <Flex
              onClick={() => {
                message.info("正在努力开发中")
              }}
              gap={2}
              align="center"
              className="text-[var(--text-2)] cursor-pointer"
            >
              <FileAddOutlined />
              <span>收藏全部</span>
            </Flex>
            <span
              className="text-[var(--accent)] cursor-pointer hover:text-[var(--accent)]"
              onClick={() => setPlayHistory([])}
            >
              清空列表
            </span>
          </Flex>
        </Flex>
        <Divider className=" !my-0 " />
      </Flex>

      {/* 关闭时卸载行区域：外壳与 translate-x 动画保留，但上千行 DOM/订阅不再常驻；
          打开后走 rc-virtual-list 只渲染可视行（写法同 search-detail/Single） */}
      <Flex id="_PlayHistoryList" vertical flex={1} className="min-h-0 overflow-hidden">
        {showPlayRecord &&
          (playHistory.length === 0 ? (
            <Flex flex={1} vertical gap={24} align="center" justify="center">
              <span className="text-[var(--text-sub)]">你还没有添加任何歌曲！</span>
              <Flex gap={2} align="center" className="text-[var(--text-sub)]">
                <span>去首页</span>
                <span
                  onClick={() => {
                    setShowPlayRecord(false)
                    history.push("/personal-recommendation")
                  }}
                  className="text-[var(--text-strong)] underline cursor-pointer"
                >
                  发现音乐
                </span>
              </Flex>
            </Flex>
          ) : (
            <VirtualList
              fullHeight
              itemHeight={40}
              height={listHeight}
              data={playHistory}
              styles={{verticalScrollBarThumb: {display: "none"}}}
              itemKey="id"
            >
              {(item: ISongsItem, index) => (
                <HistoryRow key={item.id} item={item} index={index} getSongInfo={getSongInfo} />
              )}
            </VirtualList>
          ))}
      </Flex>
    </Flex>
  )
}
export default PlayHistoryLayout
