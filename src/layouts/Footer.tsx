/** @format */

import {useEffect, useRef, memo, useMemo, useState} from "react"
import {Slider, Tooltip, message, Flex, Modal} from "antd"
import {
  FullscreenOutlined,
  FullscreenExitOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
  CaretRightOutlined,
  HeartOutlined,
  MessageOutlined,
  PauseOutlined
} from "@ant-design/icons"
import classnames from "classnames"
import {useQueue, usePlayerControls} from "@/hooks"
import {Artists, Comment, Image, Like, SongTags, ThemeIcon} from "@/components"
import {usePlaylistDetail} from "@/store/playlistDetail"
import Utils from "@/help"
import playList from "@/assets/footer/play-list.png"
import playListActive from "@/assets/footer/play-list_active.png"
import volumIcon from "@/assets/footer/volum.png"
import soundOffIcon from "@/assets/footer/sound-off.png"
import {
  useGetSongInfo,
  useIsPlay,
  useIsSoundOff,
  usePlayRecordTip,
  usePlayerMode,
  usePlayedSeconds,
  useSeekTo,
  useLyricBrowseTime,
  useSetIsPlay,
  useSetPlayerMode,
  useSetShowPlayRecord,
  useSetShowPlayer,
  useSetVolum,
  useShowCurrentLyric,
  useShowPlayRecord,
  useShowPlayer,
  useSongId,
  useSongObj,
  useSongUrl,
  useVolum,
  useSetShowCurrentLyric,
  useActiveLyric
} from "@/store/player"
import {MAP_PALYER_MODE, MAP_PALYER_MODE_NEXT, MAP_PALYER_MODE_TIP} from "@/constants/layout"
import {commentNew} from "@/api/comment"
import {getMusicDetail} from "@/api/plyer"
import {CommentTypeEnum} from "@/types/comment"
import style from "./index.scss"

interface Props {
  className?: string
}

/**
 * 计数格式化：<1000 原样；1000~9999 显示 999+；≥1万 显示「Nw+」（按万向下取整，
 * 1万→1w+、2万→2w+、3.5万→3w+，不设上限）。仅本文件用，不改公共 Utils。
 */
const formatCount = (n: number): string => {
  const num = Math.max(0, Math.floor(Number(n) || 0))
  if (num >= 1e4) return `${Math.floor(num / 1e4)}w+`
  if (num >= 1000) return "999+"
  return String(num)
}

interface ScrubberProps {
  disabled: boolean
  max?: number
}

/**
 * 底栏进度条，交互对齐原型：
 * 横跨整条底栏上沿的细线，hover / 拖拽时加粗并浮出滑块，拖拽时跟随指针显示目标时间。
 *
 * 与原型的一处刻意差异：原型在 pointermove 里逐次 seek，真实音频那样会触发
 * seek/缓冲风暴（本仓库此前已踩过并改成松手才 seek）。这里保留原型的**视觉**手感
 * ——填充与时间气泡实时跟手——但只在松手时下 seek 指令。
 *
 * 只订阅 playedSeconds 原始值，不订阅 playerObj 整个对象；拖拽期用本地 dragRatio
 * 接管显示，避免与 300ms 一次的进度回写互相覆盖导致跳动。
 */
const Scrubber = memo(({disabled, max}: ScrubberProps) => {
  const playedSeconds = usePlayedSeconds()
  const seekTo = useSeekTo()
  const browseTime = useLyricBrowseTime()
  const barRef = useRef<HTMLDivElement>(null)
  const [dragRatio, setDragRatio] = useState<number | null>(null)
  // 未拖拽时指针在进度条上的位置：hover 也浮出时间气泡
  const [hoverRatio, setHoverRatio] = useState<number | null>(null)

  const duration = max ?? 0
  const dragging = dragRatio !== null
  const live = duration > 0 ? Math.min(1, Math.max(0, playedSeconds / duration)) : 0
  const ratio = dragRatio ?? live
  // 气泡跟随的位置：拖拽中用拖点，否则用 hover 点
  const bubbleRatio = dragging ? dragRatio : hoverRatio

  const ratioAt = (clientX: number) => {
    const rect = barRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return 0
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
  }

  const active = !disabled && duration > 0

  const onPointerDown = (e: React.PointerEvent) => {
    if (!active) return
    setDragRatio(ratioAt(e.clientX))
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // 合成事件 / 非活跃 pointerId 会抛，吞掉不影响拖拽
    }
    e.preventDefault()
  }

  const onPointerEnter = (e: React.PointerEvent) => {
    if (!active) return
    setHoverRatio(ratioAt(e.clientX))
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!active) return
    const r = ratioAt(e.clientX)
    if (dragging) setDragRatio(r)
    else setHoverRatio(r)
  }

  const onPointerLeave = () => {
    // 拖拽中指针被 capture，不因移出隐藏；非拖拽时移出即收起气泡
    if (!dragging) setHoverRatio(null)
  }

  const onPointerUp = (e?: React.PointerEvent) => {
    if (!dragging) return
    const r = dragRatio as number
    seekTo(r * duration)
    setDragRatio(null)
    // 松手后仍停在进度条上则保留气泡（位置为松手点），否则收起
    setHoverRatio(e ? ratioAt(e.clientX) : null)
  }

  return (
    <div
      ref={barRef}
      role="slider"
      aria-label="播放进度"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(ratio * duration)}
      aria-disabled={!active}
      onPointerEnter={onPointerEnter}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={classnames(
        "group absolute left-0 right-0 top-0 z-[2] h-[8px] flex items-start touch-none",
        active ? "cursor-pointer" : "cursor-default"
      )}>
      <div
        className={classnames(
          "w-full transition-all duration-150 bg-[var(--text-mute)] opacity-40",
          dragging ? "h-[6px]" : "h-[3px] group-hover:h-[6px]"
        )}>
        <div
          className={classnames(
            "h-full bg-[var(--accent)] relative",
            // 拖拽时要跟手，不能带过渡；播放中用等时长线性过渡把 300ms 台阶抹平
            !dragging && "motion-progress"
          )}
          style={{width: `${ratio * 100}%`}}>
          <span
            className={classnames(
              "absolute right-[-4px] top-[50%] translate-y-[-50%] w-[9px] h-[9px] rounded-full bg-[var(--accent)] transition-transform duration-150",
              dragging ? "scale-100" : "scale-0 group-hover:scale-100"
            )}
          />
        </div>
      </div>

      {/* 歌词浏览游标：在看别处，但播放没停 */}
      {browseTime !== null && duration > 0 && (
        <span
          className="absolute top-0 h-[6px] w-[2px] bg-[var(--text-strong)] opacity-70 pointer-events-none"
          style={{left: `${Math.min(1, browseTime / duration) * 100}%`}}
        />
      )}

      {active && bubbleRatio !== null && (
        <span
          className="absolute top-[-24px] translate-x-[-50%] px-[6px] py-[2px] rounded-[5px] text-[10px] whitespace-nowrap pointer-events-none bg-[var(--text-strong)] text-[var(--surface)]"
          style={{left: `${(bubbleRatio as number) * 100}%`}}>
          {`${Utils.formatSeconds((bubbleRatio as number) * duration * 1000)} / ${Utils.formatSeconds(duration * 1000)}`}
        </span>
      )}
    </div>
  )
})
Scrubber.displayName = "Scrubber"

/**
 * 当前歌词行。
 * useActiveLyric 每 2-5s 换一行，收进本组件内部订阅后，换行只重渲染这一个 <span>，
 * 不再带动整条 Footer（ReactPlayer/Slider/Tooltip）重渲染。
 * 仅在 showCurrentLyric 为 true 时挂载，隐藏时连订阅都不存在。
 */
const ActiveLyricText = memo(() => {
  const activeLyric = useActiveLyric()
  return (
    <span className=" flex-1 self-center text-[var(--text-strong)] line-clamp-1">
      {activeLyric}
    </span>
  )
})
ActiveLyricText.displayName = "ActiveLyricText"

/**
 * 音量条。与 Scrubber 同款思路：拖动期用本地 dragValue 接管显示值，
 * 松手（onChangeComplete）才写 store——原先 onChange 逐像素 setVolum，
 * 每个像素都带动整条 Footer 重渲染并触发一次节流落盘。
 */
const VolumeSlider = memo(() => {
  const volum = useVolum()
  const setVolum = useSetVolum()
  const [dragValue, setDragValue] = useState<number | null>(null)

  return (
    <Slider
      tooltip={{open: false}}
      className="!h-[100px]"
      vertical
      value={dragValue ?? volum}
      onChange={(value) => setDragValue(value)}
      onChangeComplete={(value) => {
        setVolum(value)
        setDragValue(null)
      }}
    />
  )
})
VolumeSlider.displayName = "VolumeSlider"

const Footer = memo((props: Props) => {
  const {className} = props
  const list = useQueue()
  const {playPrev, playNext} = usePlayerControls()
  const volum = useVolum()
  const setVolum = useSetVolum()
  const isSoundOff = useIsSoundOff()
  const songUrl = useSongUrl()
  const songId = useSongId()
  const isPlay = useIsPlay()
  const showPlayRecord = useShowPlayRecord()
  const playRecordTip = usePlayRecordTip()
  const songObj = useSongObj()
  const showPlayer = useShowPlayer()
  const playerMode = usePlayerMode()
  const setIsPlay = useSetIsPlay()
  const getSongInfo = useGetSongInfo()
  const setShowPlayRecord = useSetShowPlayRecord()
  const setShowPlayer = useSetShowPlayer()
  const setPlayerMode = useSetPlayerMode()
  const prevVolum = useRef(0)
  const showCurrentLyric = useShowCurrentLyric()
  const setShowCurrentLyric = useSetShowCurrentLyric()

  // 底部的喜欢数 / 评论数：随当前歌曲异步取，各自失败回退 0
  const [songCounts, setSongCounts] = useState<{like: number; comment: number}>({like: 0, comment: 0})
  useEffect(() => {
    if (!songId) {
      setSongCounts({like: 0, comment: 0})
      return
    }
    let alive = true
    const id = Number(songId)
    // 喜欢数：/music/detail 的 likedCount；评论数：/comment/new 的 totalCount（与弹窗「最新评论」一致）。互不阻塞
    getMusicDetail({id})
      .then((res) => alive && setSongCounts((s) => ({...s, like: res?.data?.data?.likedCount ?? 0})))
      .catch(() => {})
    commentNew({id, type: CommentTypeEnum.music, pageNo: 1, pageSize: 1})
      .then((res) => alive && setSongCounts((s) => ({...s, comment: res?.data?.totalCount ?? 0})))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [songId])

  // 点底部心形收藏时，喜欢数即时 ±1：仅「同一首歌 + liked 翻转」才计，换歌以服务端值为准
  const likedNow = usePlaylistDetail((s) => (songId ? s.likeSet.has(Number(songId)) : false))
  const likedRef = useRef<{id: number | null; liked: boolean}>({id: null, liked: false})
  useEffect(() => {
    const cur = {id: songId ? Number(songId) : null, liked: likedNow}
    const prev = likedRef.current
    if (prev.id === cur.id && prev.liked !== cur.liked) {
      setSongCounts((c) => ({...c, like: Math.max(0, c.like + (cur.liked ? 1 : -1))}))
    }
    likedRef.current = cur
  }, [likedNow, songId])

  // 评论数点击弹窗
  const [commentOpen, setCommentOpen] = useState(false)

  const modeTip = useMemo(() => {
    return MAP_PALYER_MODE_TIP.get(playerMode)!
  }, [playerMode])

  const playListIcon = useMemo(() => {
    return showPlayRecord ? playListActive : playList
  }, [showPlayRecord])

  const onMute = () => {
    if (!isSoundOff) {
      prevVolum.current = volum
      setVolum(0)
      return
    }
    setVolum(prevVolum.current)
  }

  const onPlayBtn = () => {
    setIsPlay(!isPlay)
    if (!songId) {
      if (list.length !== 0) {
        getSongInfo(list[0]["id"])
        return
      }
      message.info("暂无可播放的歌曲")
    }
  }

  const renderMusicInfo = (visible: boolean) => {
    if (!visible) return <div className=" w-[320px]"></div>
    return (
      <div className={classnames(style.musicInfo, "flex items-center w-[320px] gap-[15px]")}>
        <div
          className={classnames(
            style.pictureInfo,
            "relative w-[60px] h-[60px] cursor-pointer overflow-hidden bg-[#333333] rounded-[8px]"
          )}
          onClick={() => {
            setShowPlayer(!showPlayer)
          }}
        >
          <div
            className={classnames(
              style.mask,
              "absolute left-0 right-0 bottom-0 top-0 bg-[rgba(0, 0, 0, 0.2)] rounded-[8px] z-[2]"
            )}
          />
          <Image
            width={60}
            height={60}
            className="rounded-[8px]"
            src={songObj.backgroundImg}
            size={[60, 60]}
            multiple={2}
          />
          {showPlayer ? <FullscreenOutlined className={style.full} /> : <FullscreenExitOutlined />}
        </div>
        <div className="flex flex-col flex-1 gap-[4px] justify-center min-w-0">
          <Flex align="center" gap={6} className="min-w-0 w-full">
            <span className="text-[var(--text-strong)] truncate min-w-0">{songObj.name}</span>
            <SongTags fee={songObj.fee} mv={songObj.mv} showMv={false} />
          </Flex>
          <Artists
            max={2}
            data={songObj.singerArr!}
            className="w-full min-w-0 text-[12px]"
            color="var(--text-sub)"
            hoverColor="var(--text-strong)"
          />
        </div>
        {/* 喜欢数 / 评论数：放在歌曲信息右侧、竖直居中（对齐整行） */}
        <div className="flex items-center gap-[12px] text-[12px] text-[var(--text-sub)] shrink-0">
          <span className="flex items-center gap-[4px]" title="喜欢数">
            <HeartOutlined />
            {formatCount(songCounts.like)}
          </span>
          <span
            role="button"
            tabIndex={songId ? 0 : -1}
            onClick={() => songId && setCommentOpen(true)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && songId) setCommentOpen(true)
            }}
            className={classnames(
              "flex items-center gap-[4px]",
              songId && "cursor-pointer hover:text-[var(--text-strong)]"
            )}
            title="查看评论">
            <MessageOutlined />
            {formatCount(songCounts.comment)}
          </span>
        </div>
      </div>
    )
  }

  return (
    <footer className={classnames(style._footer, "glass-surface", className)} id="_footer">
      <Scrubber disabled={!songUrl} max={songObj?.songTime} />
      {renderMusicInfo(!!Object.keys(songObj).length)}

      <div className="flex-1 flex gap-[16px]">
        <div className="flex flex-col justify-center w-[650px]">
          <div className="flex items-center gap-[60px] self-center">
            <Like id={songId} />
            <StepBackwardOutlined className="text-[30px]" onClick={playPrev} />

            {isPlay ? (
              <PauseOutlined className="text-[30px]" onClick={onPlayBtn} />
            ) : (
              <CaretRightOutlined className="text-[30px]" onClick={onPlayBtn} />
            )}
            <StepForwardOutlined className="text-[30px]" onClick={playNext} />
          </div>
        </div>
        {showCurrentLyric && <ActiveLyricText />}

        <div className="flex-1 flex items-center gap-[16px] justify-end">
          <Tooltip
            styles={{container: {color: "var(--text-strong)"}}}
            color="var(--surface)"
            placement="top"
            title={modeTip}
            arrow={false}
          >
            <ThemeIcon
              onClick={() => setPlayerMode(MAP_PALYER_MODE_NEXT.get(playerMode)!)}
              className="w-[20px] h-[20px] cursor-pointer"
              alt={modeTip}
              src={MAP_PALYER_MODE.get(playerMode)!}
            />
          </Tooltip>

          <Tooltip title={playRecordTip} open={!!playRecordTip}>
            <ThemeIcon
              onClick={() => setShowPlayRecord(!showPlayRecord)}
              className="w-[20px] h-[20px] cursor-pointer"
              color={showPlayRecord ? "var(--accent)" : "var(--text-2)"}
              alt="当前播放"
              src={playListIcon}
            />
          </Tooltip>
          <span
            onClick={() => setShowCurrentLyric(!showCurrentLyric)}
            className={classnames(
              showCurrentLyric ? "text-[#C52727]" : "text-[var(--text-strong)]",
              "cursor-pointer"
            )}
          >
            词
          </span>
          <Tooltip
            styles={{
              container: {
                color: "var(--text-strong)",
                paddingLeft: 0,
                paddingRight: 0
              }
            }}
            color="var(--surface)"
            placement="top"
            title={<VolumeSlider />}
          >
            <ThemeIcon
              onClick={onMute}
              className="w-[20px] h-[20px] cursor-pointer"
              alt="音量"
              src={isSoundOff ? soundOffIcon : volumIcon}
            />
          </Tooltip>
        </div>
      </div>

      {/* 评论数点击弹出的歌曲评论 */}
      <Modal
        open={commentOpen}
        onCancel={() => setCommentOpen(false)}
        footer={null}
        centered
        width={520}
        destroyOnHidden
        title={songObj.name ? `评论 · ${songObj.name}` : "评论"}
        styles={{body: {maxHeight: "62vh", overflowY: "auto", paddingRight: 4}}}>
        {commentOpen && songId && (
          <Comment id={songId} type={CommentTypeEnum.music} immediate />
        )}
      </Modal>
    </footer>
  )
})

export default Footer
