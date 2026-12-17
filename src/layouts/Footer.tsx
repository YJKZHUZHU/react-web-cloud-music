/** @format */

import {useRef, memo, useMemo, useState} from "react"
import {Slider, Tooltip, message, Flex} from "antd"
import {
  FullscreenOutlined,
  FullscreenExitOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
  CaretRightOutlined,
  PauseOutlined
} from "@ant-design/icons"
import {useLocation} from "@umijs/max"
import classnames from "classnames"
import {usePlayRecord} from "@/hooks"
import {Artists, Image, Like, ThemeIcon} from "@/components"
import Utils from "@/help"
import ReactPlayer from "react-player"
import playList from "@/assets/footer/play-list.png"
import playListActive from "@/assets/footer/play-list_active.png"
import volumIcon from "@/assets/footer/volum.png"
import soundOffIcon from "@/assets/footer/sound-off.png"
import {
  IPlayerObj,
  PlayerModeEnum,
  useGetSongInfo,
  useIsPlay,
  useIsSoundOff,
  usePlayRecordTip,
  usePlayerMode,
  usePlayerRate,
  usePlayedSeconds,
  useSetIsPlay,
  useSetPlayRate,
  useSetPlayRecordTip,
  useSetPlayerMode,
  useSetPlayerObj,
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
import style from "./index.scss"

enum PLAY_TYPE_ENUM {
  prev,
  next
}

interface Props {
  className?: string
}

/**
 * 当前播放时间。
 * 单独成组件是为了把「每 300ms 一次进度更新」的重渲染范围缩到这一个 <span>，
 * 原先它在 Footer 内部渲染期直接读 playRef.current.getCurrentTime()——
 * 既不可靠（首帧 ref 为 null 得到 NaN），又依赖整个 Footer 跟着进度重渲染才有变化。
 */
const CurrentTime = memo(() => {
  const playedSeconds = usePlayedSeconds()
  return <span>{Utils.formatSeconds(playedSeconds * 1000)}</span>
})
CurrentTime.displayName = "CurrentTime"

interface ProgressBarProps {
  playRef: React.RefObject<ReactPlayer>
  disabled: boolean
  max?: number
}

/**
 * 进度条。
 * 1) 只订阅 playedSeconds 原始值，不订阅 playerObj 整个对象，避免拖拽/进度互相打架；
 * 2) 拖动期间用本地 dragValue 接管显示值，松手（onChangeComplete）才 seekTo——
 *    原先在 onChange 里逐像素 seekTo 会触发 seek/缓冲风暴，且受控 value 与
 *    300ms 一次的进度回写互相覆盖导致进度跳动。
 */
const ProgressBar = memo(({playRef, disabled, max}: ProgressBarProps) => {
  const playedSeconds = usePlayedSeconds()
  const [dragValue, setDragValue] = useState<number | null>(null)

  return (
    <Slider
      disabled={disabled}
      value={dragValue ?? playedSeconds}
      step={0.001}
      min={0}
      max={max}
      onChange={(value) => setDragValue(value)}
      onChangeComplete={(value) => {
        playRef.current?.seekTo(value)
        setDragValue(null)
      }}
      tooltip={{
        formatter: null
      }}
    />
  )
})
ProgressBar.displayName = "ProgressBar"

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
 * 音量条。与 ProgressBar 同款：拖动期用本地 dragValue 接管显示值，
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
  const location = useLocation()
  const playRef = useRef<ReactPlayer>(null)
  const list = usePlayRecord()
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
  const playerRate = usePlayerRate()
  const setIsPlay = useSetIsPlay()
  const getSongInfo = useGetSongInfo()
  const setPlayerObj = useSetPlayerObj()
  const setShowPlayRecord = useSetShowPlayRecord()
  const setPlayRecordTip = useSetPlayRecordTip()
  const setShowPlayer = useSetShowPlayer()
  const setPlayRate = useSetPlayRate()
  const setPlayerMode = useSetPlayerMode()
  const prevVolum = useRef(0)
  const showCurrentLyric = useShowCurrentLyric()
  const setShowCurrentLyric = useSetShowCurrentLyric()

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

  // 播放结束的操作
  const onEnded = () => {
    const {getSecondsLoaded, getCurrentTime} = playRef.current!
    if (parseInt(String(getSecondsLoaded()), 10) === parseInt(String(getCurrentTime()), 10)) {
      // 单曲循环
      if (playerMode === PlayerModeEnum.cycle) {
        return getSongInfo(songId)
      }
      // 顺序或者随机播放，触发下一首点击事件
      onPlay(PLAY_TYPE_ENUM.next)
    }
  }
  const onProgress = (state: IPlayerObj) => {
    setPlayerObj(state)
  }

  const onPlay = (type: PLAY_TYPE_ENUM) => {
    if (!songUrl) {
      return message.info("没有能播放的歌曲")
    }
    // type: 0上一首 type:1 下一首
    let newSongId: string | number = ""
    const index = Utils.findIndex(list, songId as number, playerMode)
    if (index === -1) {
      newSongId = list[0]["id"]
    } else {
      if (+playerMode === PlayerModeEnum.order) {
        // 顺序播放以及循环播放
        if (type === PLAY_TYPE_ENUM.prev) {
          newSongId = index === 0 ? list[list.length - 1]["id"] : list[index - 1]["id"]
        } else if (type === PLAY_TYPE_ENUM.next) {
          newSongId = index === list.length - 1 ? list[0]["id"] : list[index + 1]["id"]
        }
        // 统一走分支外那一次 getSongInfo：原先这里重复调用，同 id 连发两条请求链
      } else if (+playerMode === PlayerModeEnum.random) {
        // 随机播放
        newSongId = list[index]["id"]
      }
    }
    getSongInfo(Number(newSongId))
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
        <div className="flex flex-col flex-1 gap-[15px] justify-center">
          <Flex align="center" gap={5}>
            <span className="text-[var(--text-strong)] line-clamp-1">{songObj.name}</span>
            <i className="text-[12px]">-</i>
            <Artists max={2} data={songObj.singerArr!} className=" text-[12px]" />
          </Flex>
          <Flex align="center" gap={5} className=" text-[12px] self-baseline">
            <CurrentTime />
            <i>/</i>
            <span> {Utils.formatSeconds(songObj.songTime! * 1000)}</span>
          </Flex>
        </div>
      </div>
    )
  }

  return (
    <footer className={classnames(style._footer, "glass-surface", className)} id="_footer">
      {renderMusicInfo(!!Object.keys(songObj).length)}

      <div className="flex-1 flex gap-[16px]">
        <div className="flex flex-col w-[650px]">
          <div className="flex items-center gap-[60px] self-center">
            <Like id={songId} />
            <StepBackwardOutlined
              className="text-[30px]"
              onClick={() => onPlay(PLAY_TYPE_ENUM.prev)}
            />

            {isPlay ? (
              <PauseOutlined className="text-[30px]" onClick={onPlayBtn} />
            ) : (
              <CaretRightOutlined className="text-[30px]" onClick={onPlayBtn} />
            )}
            <StepForwardOutlined
              className="text-[30px]"
              onClick={() => onPlay(PLAY_TYPE_ENUM.next)}
            />
          </div>
          <ProgressBar playRef={playRef} disabled={!songUrl} max={songObj?.songTime} />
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

      <ReactPlayer
        playsinline
        url={songUrl}
        playing={isPlay}
        style={{display: "none"}}
        volume={volum / 100}
        playbackRate={playerRate}
        onProgress={onProgress}
        onEnded={onEnded}
        loop={playerMode === PlayerModeEnum.cycle}
        progressInterval={300}
        ref={playRef}
      />
    </footer>
  )
})

export default Footer
