/** @format */

/**
 * 接下来播放（队列面板）。
 *
 * 原 PlayHistoryLayout 标题写「当前播放」，列的却是 playHistory（播放过的累积），
 * 而上下首走的是另一条兜底链——列表顺序和实际播放顺序对不上。
 * 现在数据源换成真正的 queue，并加「相似推荐」Tab，可一键追加进队列。
 */
import {CloseOutlined, PauseOutlined, PlusOutlined} from "@ant-design/icons"
import {Flex, message} from "antd"
import Utils from "@/help/index"
import classnames from "classnames"
import {
  ISongsItem,
  MusicData,
  useAppendToQueue,
  useClearQueue,
  useGetSongInfo,
  usePlayer,
  useQueue,
  useRemoveFromQueue,
  useSetShowPlayRecord,
  useShowPlayRecord,
  useShowPlayer,
  useSimiSongList
} from "@/store/player"
import {memo, useEffect, useState} from "react"
import {history} from "@umijs/max"
import {Image, Tag} from "@/components"
import VirtualList from "rc-virtual-list"
import {useVirtualListHeight} from "@/hooks"

const PANE_WIDTH = 340
const ROW_HEIGHT = 44

interface IQueueRowProps {
  item: ISongsItem
  getSongInfo: (id: number) => void
  onRemove: (id: number) => void
}

/**
 * 行抽成 memo：高亮用布尔 selector 订阅，切歌时只有旧/新两行翻转。
 * 固定高度与 VirtualList 的 itemHeight 对齐，保证虚拟滚动定位准确。
 */
const QueueRow = memo(({item, getSongInfo, onRemove}: IQueueRowProps) => {
  const isActive = usePlayer((state) => state.songId === item.id)

  return (
    <Flex
      align="center"
      gap={8}
      onDoubleClick={() => getSongInfo(item.id)}
      className="group px-[14px] cursor-default hover:bg-[var(--hover-bg)]"
      style={{height: ROW_HEIGHT}}>
      <span className="w-[14px] shrink-0 text-[12px] text-[var(--accent)]">
        {isActive && <PauseOutlined />}
      </span>
      <Flex vertical flex={1} className="min-w-0">
        <Flex align="center" gap={4}>
          <span
            className={classnames("line-clamp-1 text-[13px]", {
              "text-[var(--accent)] font-[600]": isActive,
              "text-[var(--text-strong)]": !isActive
            })}>
            {item.name}
          </span>
          {item?.sq && (
            <Tag color="#C52627" borderColor="#C52627">
              SQ
            </Tag>
          )}
        </Flex>
        <span className="text-[11px] text-[var(--text-sub)] line-clamp-1">
          {item.ar?.map((a) => a.name).join("/")}
        </span>
      </Flex>
      <span className="text-[11px] text-[var(--text-mute)] shrink-0">
        {Utils.formatSeconds(item.dt)}
      </span>
      <CloseOutlined
        onClick={(e) => {
          e.stopPropagation()
          onRemove(item.id)
        }}
        className="shrink-0 text-[11px] text-[var(--text-mute)] opacity-0 group-hover:opacity-100 hover:text-[var(--text-strong)]"
      />
    </Flex>
  )
})
QueueRow.displayName = "QueueRow"

/**
 * 相似歌曲转队列项。
 * 队列项只用于展示与取 id 播放（getSongInfo 会按 id 重新拉完整详情），
 * 所以这里只填 UI 用得到的字段，其余必填字段不伪造。
 */
const simiToQueueItem = (m: MusicData) =>
  ({
    id: m.id,
    name: m.name,
    ar: m.artists,
    al: m.album,
    dt: m.duration,
    mv: m.mvid ?? 0,
    sq: m.sqMusic ?? null,
    tns: m.transNames ?? []
  } as unknown as ISongsItem)

const SimiRow = memo(({item, onAppend}: {item: MusicData; onAppend: (m: MusicData) => void}) => (
  <Flex
    align="center"
    gap={10}
    className="group px-[14px] cursor-default hover:bg-[var(--hover-bg)]"
    style={{height: ROW_HEIGHT}}>
    <Image
      width={32}
      height={32}
      size={[32, 32]}
      multiple={2}
      src={item?.album?.picUrl}
      className="rounded-[4px] shrink-0"
    />
    <Flex vertical flex={1} className="min-w-0">
      <span className="text-[13px] text-[var(--text-strong)] line-clamp-1">{item.name}</span>
      <span className="text-[11px] text-[var(--text-sub)] line-clamp-1">
        {item.artists?.map((a) => a.name).join("/")}
      </span>
    </Flex>
    <PlusOutlined
      onClick={() => onAppend(item)}
      title="追加到接下来播放"
      className="shrink-0 text-[12px] text-[var(--accent)] opacity-0 group-hover:opacity-100"
    />
  </Flex>
))
SimiRow.displayName = "SimiRow"

type PaneTab = "queue" | "simi"

const QueuePane = () => {
  const showPlayRecord = useShowPlayRecord()
  const showPlayer = useShowPlayer()
  const queue = useQueue()
  const simiSongList = useSimiSongList()
  const setShowPlayRecord = useSetShowPlayRecord()
  const getSongInfo = useGetSongInfo()
  const removeFromQueue = useRemoveFromQueue()
  const clearQueue = useClearQueue()
  const appendToQueue = useAppendToQueue()
  const [tab, setTab] = useState<PaneTab>("queue")
  // 面板是 fixed 布局，不在 #_contentContainer 内：以列表容器自身实测高度为准
  const listHeight = useVirtualListHeight(0, "#_QueueList")

  // 面板打开时才挂监听；关闭时完全不挂
  useEffect(() => {
    if (!showPlayRecord) return
    const onClickOutside = (event: MouseEvent) => {
      const pane = document.getElementById("_QueuePane")
      const footer = document.getElementById("_footer")
      const target = event.target as Node | null
      if (!target) return
      if (pane?.contains(target) || footer?.contains(target)) return
      setShowPlayRecord(false)
    }
    document.addEventListener("click", onClickOutside)
    return () => document.removeEventListener("click", onClickOutside)
  }, [showPlayRecord, setShowPlayRecord])

  const onAppend = (m: MusicData) => {
    const added = appendToQueue([simiToQueueItem(m)])
    message[added ? "success" : "info"](added ? `已加入接下来播放：${m.name}` : "已在队列中")
  }

  const data = tab === "queue" ? queue : simiSongList

  return (
    <Flex
      id="_QueuePane"
      vertical
      className={classnames(
        "fixed bottom-[80px] left-[calc(100%)] bg-[var(--surface)] glass-surface z-[1001] overflow-hidden motion-panel",
        // 沉浸面板盖住顶栏时，队列也从窗口顶端起
        showPlayer ? "top-0" : "top-[60px]"
      )}
      // 宽度与位移用内联样式：Tailwind 不能由运行时变量生成任意值类名
      style={{
        width: PANE_WIDTH,
        transform: showPlayRecord ? `translateX(-${PANE_WIDTH}px)` : "translateX(0)"
      }}>
      <Flex vertical gap={10} className="px-[16px] pt-[16px]">
        <span className="text-[var(--text-strong)] text-[16px] font-[700]">
          {tab === "queue" ? "接下来播放" : "相似推荐"}
        </span>
        <Flex justify="space-between" align="center">
          <span className="text-[11px] text-[var(--text-mute)]">
            {tab === "queue" ? `共 ${queue.length} 首` : "点 ＋ 追加到队列"}
          </span>
          {tab === "queue" && queue.length > 0 && (
            <span
              className="text-[11px] text-[var(--accent)] cursor-pointer"
              onClick={clearQueue}>
              清空
            </span>
          )}
        </Flex>
        <Flex className="rounded-[6px] bg-[var(--surface-2)] p-[2px]">
          {(["queue", "simi"] as PaneTab[]).map((key) => (
            <span
              key={key}
              onClick={() => setTab(key)}
              className={classnames(
                "flex-1 text-center text-[12px] py-[4px] rounded-[4px] cursor-pointer",
                tab === key
                  ? "bg-[var(--surface)] text-[var(--text-strong)] font-[600]"
                  : "text-[var(--text-sub)]"
              )}>
              {key === "queue" ? "队列" : "相似推荐"}
            </span>
          ))}
        </Flex>
      </Flex>

      {/* 关闭时卸载行区域：外壳与动画保留，上千行 DOM/订阅不常驻 */}
      <Flex id="_QueueList" vertical flex={1} className="min-h-0 overflow-hidden mt-[8px]">
        {showPlayRecord &&
          (data.length === 0 ? (
            <Flex flex={1} vertical gap={16} align="center" justify="center">
              <span className="text-[12px] text-[var(--text-sub)]">
                {tab === "queue" ? "队列还是空的" : "暂无相似推荐"}
              </span>
              {tab === "queue" && (
                <span
                  onClick={() => {
                    setShowPlayRecord(false)
                    history.push("/personal-recommendation")
                  }}
                  className="text-[12px] text-[var(--text-strong)] underline cursor-pointer">
                  去发现音乐
                </span>
              )}
            </Flex>
          ) : (
            <VirtualList
              fullHeight
              itemHeight={ROW_HEIGHT}
              height={listHeight}
              data={data}
              styles={{verticalScrollBarThumb: {display: "none"}}}
              itemKey="id">
              {(item: ISongsItem | MusicData) =>
                tab === "queue" ? (
                  <QueueRow
                    key={item.id}
                    item={item as ISongsItem}
                    getSongInfo={getSongInfo}
                    onRemove={removeFromQueue}
                  />
                ) : (
                  <SimiRow key={item.id} item={item as MusicData} onAppend={onAppend} />
                )
              }
            </VirtualList>
          ))}
      </Flex>
    </Flex>
  )
}

export default QueuePane