/** @format */

import {useEffect, useRef, useState, useCallback, useMemo, memo} from "react"
import {history} from "@umijs/max"
import classnames from "classnames"
import {Flex, Spin} from "antd"
import {Artists, Image} from "@/components"
import {CaretRightOutlined} from "@ant-design/icons"
import {Comment} from "@/components"
import Utils from "@/help"
import node from "@/assets/player/node.png"
import bar from "@/assets/player/bar.png"
import {
  Playlist,
  useActiveLyricIndex,
  useGetSongInfo,
  useIsPlay,
  useLyric,
  useSetShowPlayer,
  useShowPlayer,
  useSimiPlayList,
  useSimiSongList,
  useSongId,
  useSongObj,
  useLoading,
  usePlayedSeconds,
  useSeekTo,
  useSetLyricBrowseTime,
  usePlayer
} from "@/store/player"
import {useThemeCoverStyle} from "@/store/theme"
import {LyricLine, LyricWord, litCharCount} from "@/help/lyric"
import {CommentTypeEnum} from "@/types/comment"

/**
 * ripple.js（76.8KB）原先挂在 .umirc 的 `scripts` 上，每个页面（含登录页）都要下载解析，
 * 但只有这里用得到。改为随本组件动态注入——本组件本身已是懒挂载，两者叠加后
 * 只有真正打开过播放面板的用户才会付出这份开销。
 */
let rippleLoader: Promise<void> | null = null

const loadRipple = () => {
  if (typeof window !== "undefined" && window.Ripple) return Promise.resolve()
  if (!rippleLoader) {
    rippleLoader = new Promise<void>((resolve, reject) => {
      const el = document.createElement("script")
      el.src = "/ripple.js"
      el.async = true
      el.onload = () => resolve()
      el.onerror = () => {
        // 加载失败要清空缓存，否则后续永远拿不到 Ripple
        rippleLoader = null
        reject(new Error("ripple.js 加载失败"))
      }
      document.body.appendChild(el)
    })
  }
  return rippleLoader
}

interface Props {
  className?: string
}

interface KaraokeTextProps {
  text: string
  /** 本行起始时间（秒） */
  time: number
  /** 下一行起始时间，用于推算本行可唱时长 */
  end: number
  /** 逐字时间轴（/lyric/new 的 yrc）。没有就退回行内插值 */
  words?: LyricWord[]
  className?: string
}

/**
 * 当前行的逐字点亮。
 *
 * 只有当前行用这个组件：它自己订阅播放进度，选择器返回**已点亮的段数（整数）**，
 * 所以只有跨字时才重渲染这一个 span，整张歌词表仍只在换行时重渲染。
 *
 * 有 yrc 逐字时间轴时按真实字时间点亮；没有则按行内进度插值摊到每个字。
 */
const KaraokeText = memo(({text, time, end, words, className}: KaraokeTextProps) => {
  // Array.from 按码点切分，代理对（emoji）不会被劈成两半
  const chars = useMemo(() => Array.from(text), [text])
  const segments = words?.length ? words.map((w) => w.text) : chars

  const lit = usePlayer((state) => {
    const played = state.playerObj?.playedSeconds ?? 0
    if (words?.length) {
      let n = 0
      for (const w of words) {
        if (played >= w.time) n++
        else break
      }
      return n
    }
    return litCharCount(played, time, end, chars.length)
  })

  return (
    <span className={className}>
      {segments.map((seg, i) => (
        <span
          key={i}
          className={classnames(
            "transition-opacity duration-200",
            i < lit ? "opacity-100" : "opacity-50"
          )}>
          {seg}
        </span>
      ))}
    </span>
  )
})
KaraokeText.displayName = "KaraokeText"

interface LyricListProps {
  lyric: LyricLine[]
  activeIndex: number
  onSeek: (time: number) => void
}

/**
 * 歌词列表。
 *
 * 排版对齐 Apple Music：左对齐、当前行特大加粗、其余按与当前行的距离分级淡出，
 * 远行再叠一点模糊，视线自然落在当前行上。
 *
 * PlayerLayout 订阅了 songObj / loading / isPlay 等字段，任一变化都会重渲染整棵子树；
 * 而歌词通常上百行。抽成 memo 子组件后，只有「换歌」或「当前行下标变了」才重渲染这块。
 * 高亮判据是下标而不是文本——副歌重复句文本相同，用文本会同时点亮多行。
 */
const LyricList = memo(({lyric, activeIndex, onSeek}: LyricListProps) => {
  return (
    <Flex vertical gap={20} align="start" className="pt-[120px] pb-[280px] px-[8px]">
      {lyric.map((line, index) => {
        const active = index === activeIndex
        const near = !active && Math.abs(index - activeIndex) <= 2
        const textClass = classnames(
          "block leading-[1.3] tracking-[-0.6px] text-[var(--text-strong)] motion-lyric",
          "group-hover:opacity-100 group-hover:blur-0",
          // 字号随窗口宽度自适应：1280 宽约 38/27，1600 宽到上限 44/30
          active
            ? "text-[clamp(32px,3vw,44px)] font-[800]"
            : "text-[clamp(22px,2.1vw,30px)] font-[700]",
          !active && (near ? "opacity-60" : "opacity-[0.32] blur-[0.4px]")
        )
        return (
          <Flex
            vertical
            align="start"
            gap={6}
            key={`${index}_${line.time}`}
            data-line={index}
            className="group w-full cursor-pointer motion-lyric"
            onClick={() => onSeek(line.time)}>
            {active ? (
              <KaraokeText
                text={line.text || "♪"}
                time={line.time}
                end={lyric[index + 1]?.time ?? line.time + 5}
                words={line.words}
                className={textClass}
              />
            ) : (
              <span className={textClass}>{line.text || "♪"}</span>
            )}
            {line.trans && (
              <span
                className={classnames(
                  "block leading-[1.35] text-[clamp(14px,1.35vw,19px)] motion-lyric group-hover:opacity-90",
                  active ? "text-[var(--text-strong)] opacity-80" : "text-[var(--text-sub)]",
                  !active && (near ? "opacity-50" : "opacity-[0.26]")
                )}>
                {line.trans}
              </span>
            )}
          </Flex>
        )
      })}
    </Flex>
  )
})
LyricList.displayName = "LyricList"

/** 手动滚动后暂停自动跟随的时长，到点无操作再归位 */
const FOLLOW_RESUME_MS = 4000

/**
 * 歌词区容器。
 *
 * 改用原生滚动而不是 BScroll：BScroll 是 transform 滚动，拿不到 scrollTop，
 * 「手动滚动暂停跟随」与「点击行跳转」都要绕；原生滚动直接 scrollTo 居中即可，
 * 顺带去掉 @better-scroll 三个子包。
 *
 * 订阅收在本 memo 容器内：换行只重渲染歌词区，不带动相似歌单 / 评论整棵子树。
 */
const LyricSection = memo(() => {
  const lyric = useLyric()
  const activeIndex = useActiveLyricIndex()
  const seekTo = useSeekTo()
  const setBrowseTime = useSetLyricBrowseTime()
  const boxRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<number | null>(null)
  const [follow, setFollow] = useState(true)

  // 自动跟随：把当前行滚到容器竖直中央
  useEffect(() => {
    if (!follow || activeIndex < 0) return
    const box = boxRef.current
    const el = box?.querySelector<HTMLElement>(`[data-line="${activeIndex}"]`)
    if (!box || !el) return
    box.scrollTo({
      top: el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2,
      behavior: "smooth"
    })
  }, [activeIndex, follow, lyric])

  const resume = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setFollow(true)
    setBrowseTime(null)
  }, [setBrowseTime])

  // 用户主动滚动 = 在看别的句子，让位给他，但不打断播放。
  // 同时把「视窗中央那一句」的时间点报给底栏，画出第二根浏览游标。
  const suspend = useCallback(() => {
    setFollow(false)
    const box = boxRef.current
    if (box && lyric.length) {
      const mid = box.scrollTop + box.clientHeight / 2
      let best = 0
      let bestDist = Infinity
      box.querySelectorAll<HTMLElement>("[data-line]").forEach((el) => {
        const d = Math.abs(el.offsetTop + el.clientHeight / 2 - mid)
        if (d < bestDist) {
          bestDist = d
          best = Number(el.dataset.line)
        }
      })
      setBrowseTime(lyric[best]?.time ?? null)
    }
    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(resume, FOLLOW_RESUME_MS)
  }, [lyric, resume, setBrowseTime])

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current)
      setBrowseTime(null)
    },
    [setBrowseTime]
  )

  const onSeek = useCallback(
    (time: number) => {
      seekTo(time)
      resume()
    },
    [seekTo, resume]
  )

  return (
    <div className="relative h-full min-h-0">
      <div
        ref={boxRef}
        id="_lyricScroll"
        className="playerWrapper overflow-y-auto overflow-x-hidden relative h-full"
        onWheel={suspend}
        onTouchMove={suspend}
        onPointerDown={(e) => {
          // 点在歌词行上是跳转，不算浏览
          if (!(e.target as HTMLElement).closest("[data-line]")) suspend()
        }}>
        <LyricList lyric={lyric} activeIndex={activeIndex} onSeek={onSeek} />
      </div>
      {!follow && (
        <button
          type="button"
          onClick={resume}
          className="absolute left-[50%] bottom-[8px] translate-x-[-50%] z-[2] px-[14px] h-[28px] rounded-[14px] text-[12px] font-[600] cursor-pointer bg-[var(--text-strong)] text-[var(--surface)]">
          ↺ 回到当前行
        </button>
      )}
    </div>
  )
})
LyricSection.displayName = "LyricSection"

/** 唱针行程两端，沿用原素材的摆动区间：-40° 抬起 / 外圈，-12° 内圈 */
const ARM_START = -40
const ARM_END = -12

/**
 * 唱针即进度。
 * 原实现只按 isPlay 在 -12° / -40° 之间二值摆动；这里把角度映射到播放进度，
 * 并支持拖动唱针 seek。单独订阅进度，避免带动整个面板每 300ms 重渲染。
 *
 * 拖拽用「角度增量」而非绝对角度：素材基准朝向未知，
 * 记录按下时的指针角与当前角，移动量直接叠加，换素材也不用重推公式。
 */
const Tonearm = memo(() => {
  const playedSeconds = usePlayedSeconds()
  const songObj = useSongObj()
  const seekTo = useSeekTo()
  const armRef = useRef<HTMLImageElement>(null)
  const dragRef = useRef<{px: number; py: number; startPointer: number; startAngle: number} | null>(
    null
  )
  const [dragAngle, setDragAngle] = useState<number | null>(null)

  const duration = songObj.songTime ?? 0
  const ratio = duration > 0 ? Math.min(1, Math.max(0, playedSeconds / duration)) : 0
  const angle = dragAngle ?? ARM_START + ratio * (ARM_END - ARM_START)

  // 唱臂图定位在父容器 left:53% / top:3px，transform-origin 为左上角
  const pivot = () => {
    const parent = armRef.current?.offsetParent as HTMLElement | null
    if (!parent) return null
    const r = parent.getBoundingClientRect()
    return {x: r.left + r.width * 0.53, y: r.top + 3}
  }

  const pointerAngle = (e: React.PointerEvent, p: {x: number; y: number}) =>
    (Math.atan2(e.clientY - p.y, e.clientX - p.x) * 180) / Math.PI

  const onPointerDown = (e: React.PointerEvent) => {
    const p = pivot()
    if (!p || duration <= 0) return
    dragRef.current = {px: p.x, py: p.y, startPointer: pointerAngle(e, p), startAngle: angle}
    setDragAngle(angle)
    try {
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    } catch {
      // 合成事件 / 非活跃 pointerId 会抛，吞掉不影响拖拽
    }
    e.preventDefault()
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const delta = pointerAngle(e, {x: d.px, y: d.py}) - d.startPointer
    setDragAngle(Math.min(ARM_END, Math.max(ARM_START, d.startAngle + delta)))
  }

  const onPointerUp = () => {
    const d = dragRef.current
    dragRef.current = null
    if (!d) return
    const a = dragAngle ?? d.startAngle
    seekTo(((a - ARM_START) / (ARM_END - ARM_START)) * duration)
    setDragAngle(null)
  }

  return (
    <>
      <img alt="" className="absolute w-[32px] top-[-16px] left-[50%] z-[100]" src={node} />
      <img
        ref={armRef}
        alt=""
        title="拖动唱针可跳转播放位置"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={classnames(
          "absolute top-[3px] w-[100px] origin-[0_0] z-[99] left-[53%] cursor-grab touch-none",
          dragAngle === null && "motion-arm"
        )}
        style={{transform: `rotate(${angle}deg)`}}
        src={bar}
      />
    </>
  )
})
Tonearm.displayName = "Tonearm"

type DrawerTab = "comment" | "song" | "playlist"

const DRAWER_TABS: {key: DrawerTab; label: string}[] = [
  {key: "comment", label: "评论"},
  {key: "song", label: "相似歌曲"},
  {key: "playlist", label: "包含这首歌的歌单"}
]

/**
 * 底部抽屉：评论 / 相似歌曲 / 包含歌单。
 *
 * 原先这三块和歌词平铺在同一屏，右侧两条 400px 固定列把歌词挤成窄条，
 * 整面板还要纵向滚动，和歌词区内层滚动打架。收进抽屉后歌词独占右半屏，
 * 社交与推荐要看才展开。数据订阅收在本组件内，展开/切页不带动整个面板。
 */
const PanelDrawer = memo(() => {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<DrawerTab>("comment")
  const id = useSongId()
  const showPlayer = useShowPlayer()
  const loading = useLoading()
  const simiSongList = useSimiSongList()
  const simiPlayList = useSimiPlayList()
  const getSongInfo = useGetSongInfo()
  const setShowPlayer = useSetShowPlayer()

  const onPlayListItemLink = (item: Playlist) => {
    setShowPlayer(false)
    history.push(`/playList/${item.id}`)
  }

  return (
    <>
      <div
        className={classnames(
          "absolute left-0 right-0 bottom-0 z-[4] glass-surface border-t border-[var(--border-weak)] overflow-hidden motion-drawer",
          open ? "h-[46%]" : "h-0"
        )}>
        {open && (
          <Flex vertical className="h-full">
            <Flex
              align="center"
              gap={18}
              className="px-[24px] h-[44px] shrink-0 border-b border-[var(--border-weak)]">
              {DRAWER_TABS.map((t) => (
                <span
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={classnames(
                    "cursor-pointer text-[13px]",
                    tab === t.key
                      ? "text-[var(--text-strong)] font-[600]"
                      : "text-[var(--text-sub)]"
                  )}>
                  {t.label}
                </span>
              ))}
              <span
                onClick={() => setOpen(false)}
                className="ml-auto cursor-pointer text-[12px] text-[var(--text-sub)]">
                收起 ⌄
              </span>
            </Flex>
            <div className="flex-1 min-h-0 overflow-y-auto px-[24px] py-[16px]">
              {tab === "comment" && (
                <Comment id={id} immediate={showPlayer && open} type={CommentTypeEnum.music} />
              )}
              {tab === "song" && (
                <Spin spinning={loading} description="Loading..." delay={500} className="min-h-[100px]">
                  <Flex vertical gap={16}>
                    {simiSongList.map((item) => (
                      <Flex
                        onClick={() => getSongInfo(item.id)}
                        gap={12}
                        key={item.id}
                        className="cursor-pointer">
                        <Image width={50} height={50} size={[50, 50]} multiple={2} src={item?.album.picUrl} />
                        <Flex flex={1} vertical gap={8} justify="center">
                          <Flex align="center" gap={2}>
                            <span className="text-[var(--text-strong)] line-clamp-1">{item.name}</span>
                            {item.alias && Array.isArray(item.alias) && item.alias.length !== 0 && (
                              <span className="text-[var(--text-sub)] line-clamp-1">
                                ({item.alias.join()})
                              </span>
                            )}
                          </Flex>
                          <span className="text-[var(--text-2)] text-[14px] line-clamp-1">
                            {item.artists.map((a) => a.name).join("/")}
                          </span>
                        </Flex>
                      </Flex>
                    ))}
                  </Flex>
                </Spin>
              )}
              {tab === "playlist" && (
                <Spin spinning={loading} description="Loading..." delay={500} className="min-h-[100px]">
                  <Flex vertical gap={16}>
                    {simiPlayList.map((item) => (
                      <Flex
                        onClick={() => onPlayListItemLink(item)}
                        gap={12}
                        key={item.id}
                        className="cursor-pointer">
                        <Image width={50} height={50} size={[50, 50]} multiple={2} src={item?.coverImgUrl} />
                        <Flex vertical gap={8} justify="center">
                          <span className="text-[var(--text-strong)] line-clamp-1">{item.name}</span>
                          <Flex gap={2} align="center" className="text-[var(--text-sub)] text-[14px]">
                            <CaretRightOutlined />
                            <span>{Utils.tranNumber(item.playCount)}</span>
                          </Flex>
                        </Flex>
                      </Flex>
                    ))}
                  </Flex>
                </Spin>
              )}
            </div>
          </Flex>
        )}
      </div>
      {!open && (
        <span
          onClick={() => setOpen(true)}
          className="absolute left-[50%] bottom-0 translate-x-[-50%] z-[3] cursor-pointer px-[16px] h-[28px] leading-[28px] rounded-t-[10px] text-[12px] text-[var(--text-sub)] glass-surface border border-b-0 border-[var(--border-weak)]">
          ▴ 评论 · 相似歌曲 · 歌单
        </span>
      )}
    </>
  )
})
PanelDrawer.displayName = "PanelDrawer"

const PlayerLayout = (props: Props) => {
  const {className} = props
  const showPlayer = useShowPlayer()
  const isPlay = useIsPlay()
  const songObj = useSongObj()

  const setShowPlayer = useSetShowPlayer()
  const coverStyle = useThemeCoverStyle()

  const rippleRef = useRef<RippleReturn | null>(null)

  // ripple 脚本异步到位，用 ref 存最新的封面与播放态，创建完成后补一次，避免首帧丢封面/不动效
  const bgRef = useRef<string>("")
  const isPlayRef = useRef(false)

  const applyRippleCover = () => {
    if (!rippleRef.current || !bgRef.current) return
    rippleRef.current.setCover(`${bgRef.current}?param=400y400`)
    rippleRef.current.cancelAnimate()
  }

  const initRipple = () => {
    loadRipple()
      .then(() => {
        // 脚本异步到位期间用户可能已切到方形，#ripple 已卸载：
        // 此时创建实例会绑到不存在的节点上，并留下一个挡住后续重建的脏 ref
        if (rippleRef.current || !document.getElementById("ripple")) return
        rippleRef.current = new window.Ripple(
          "#ripple",
          Object.assign({cover: "/", rippleColor: "#ffffff"})
        )
        applyRippleCover()
        if (isPlayRef.current) rippleRef.current.animate()
      })
      .catch((error) => console.log("error", error))
  }

  /**
   * 水波纹只存在于黑胶形态：#ripple 节点随形态挂载/卸载。
   * 离开黑胶必须停动效并丢弃实例——否则切回来时 initRipple 因 ref 非空直接 return，
   * 旧实例仍绑在已被移除的节点上，封面再也不显示。
   */
  useEffect(() => {
    if (coverStyle === "vinyl") {
      initRipple()
      return
    }
    rippleRef.current?.cancelAnimate()
    rippleRef.current = null
  }, [coverStyle])

  useEffect(() => {
    bgRef.current = songObj.backgroundImg ?? ""
    applyRippleCover()
  }, [songObj.backgroundImg])

  useEffect(() => {
    isPlayRef.current = isPlay
    if (rippleRef.current) {
      isPlay ? rippleRef.current.animate() : rippleRef.current.cancelAnimate()
    }
  }, [isPlay])

  return (
    <Flex
      gap={24}
      vertical
      className={classnames(
        "fixed top-0 bottom-[80px] left-0 right-0 bg-[var(--surface-2)] glass-surface z-[1000] overflow-hidden motion-panel ",
        showPlayer ? "transform-none opacity-100" : "translate-y-[120%] opacity-0",
        className
      )}>
      {/* 封面动态色：跟着当前歌曲换主题，铺在歌词与封面背后 */}
      <div className="player-amb" aria-hidden="true" />

      {/* 顶栏被盖住后 Header 上的收起按钮点不到，入口收进面板自身 */}
      <span
        onClick={() => setShowPlayer(false)}
        className="absolute left-[16px] top-[14px] z-[5] cursor-pointer flex items-center gap-[6px] h-[30px] px-[12px] rounded-[16px] text-[12px] font-[600] bg-[var(--surface)] border border-[var(--border-weak)] text-[var(--text-strong)]">
        ⌄ 收起
      </span>

      <div className="grid grid-cols-[minmax(330px,40%)_1fr] flex-1 min-h-0 relative z-[1]">
        <Flex
          vertical
          align="center"
          justify="center"
          gap={20}
          className="px-[24px] pt-[56px] pb-[24px] min-h-0">
          <div className="flex justify-center relative">
            {coverStyle === "vinyl" ? (
              <>
                <Tonearm />
                <div className="w-[320px] h-[320px] bg-[var(--surface-2)] rounded-[50%] flex items-center justify-center flex-row cover-in">
                  <div
                    className={classnames(
                      "w-[300px] h-[300px] bg-[var(--surface-2)] bg-gradient-to-br from-[#333540] from-10% via-[#070708] via-50%  to-[#333540] to-90%  flex justify-center items-center rounded-[50%] m-[10px]"
                    )}>
                    <div id="ripple" className={classnames("!w-[300px] !h-[300px]")} />
                  </div>
                </div>
              </>
            ) : (
              <Image
                key={songObj.backgroundImg}
                width={320}
                height={320}
                size={[320, 320]}
                multiple={2}
                src={songObj.backgroundImg}
                className="rounded-[var(--r-l)] shadow-[0_24px_60px_rgba(0,0,0,0.30)] cover-in"
              />
            )}
          </div>
          <Flex vertical align="center" gap={8} key={songObj.name} className="fade-in">
            <span className="text-[21px] font-[700] text-[var(--text-brand)]">{songObj.name}</span>
            <Artists data={songObj.singerArr!} />
          </Flex>
        </Flex>
        <div className="min-h-0 pt-[56px] pb-[24px] pl-[24px] pr-[32px]">
          <LyricSection />
        </div>
      </div>

      <PanelDrawer />
    </Flex>
  )
}

export default PlayerLayout
